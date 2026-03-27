import { Request, Response, NextFunction, RequestHandler, ErrorRequestHandler } from 'express';
import { logger, generateRequestId, logApi } from '../utils/logger';

/**
 * Request ID middleware - adds unique ID to each request
 */
export const requestIdMiddleware: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  req.requestId = generateRequestId();
  req.requestStartTime = Date.now();

  // Add request ID to response headers
  res.setHeader('X-Request-ID', req.requestId);

  next();
};

/**
 * Request logging middleware - structured logging for all requests
 */
export const requestLogger: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const startTime = req.requestStartTime || Date.now();
  const requestId = req.requestId || 'unknown';

  // Log incoming request
  logApi.request({
    requestId,
    method: req.method,
    url: req.originalUrl,
    ip: req.ip || req.socket.remoteAddress,
    userAgent: req.headers['user-agent'],
  });

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const { statusCode } = res;

    if (statusCode >= 400) {
      logApi.error({
        requestId,
        method: req.method,
        url: req.originalUrl,
        statusCode,
        error: res.statusMessage || 'Error',
        duration,
      });
    } else {
      logApi.response({
        requestId,
        method: req.method,
        url: req.originalUrl,
        statusCode,
        duration,
      });
    }
  });

  next();
};

/**
 * Error handling middleware - structured error logging
 */
export const errorHandler: ErrorRequestHandler = (
  err: any,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const requestId = req.requestId || 'unknown';
  const duration = req.requestStartTime ? Date.now() - req.requestStartTime : 0;

  // Log error with full context
  logger.error({
    event: 'unhandled_error',
    requestId,
    method: req.method,
    url: req.originalUrl,
    error: {
      name: err.name,
      message: err.message,
      stack: err.stack,
    },
    duration,
    timestamp: new Date().toISOString(),
  }, `Unhandled error: ${err.message}`);

  // Determine status code
  let statusCode = 500;
  let message = 'Internal server error';
  let code = 'INTERNAL_ERROR';

  if (err.message.includes('not found') || err.message.includes('Repository not found')) {
    statusCode = 404;
    message = err.message;
    code = 'NOT_FOUND';
  } else if (err.message.includes('rate limit')) {
    statusCode = 429;
    message = 'Rate limit exceeded. Please try again later.';
    code = 'RATE_LIMITED';
  } else if (err.message.includes('Invalid')) {
    statusCode = 400;
    message = err.message;
    code = 'INVALID_REQUEST';
  } else if (err.message.includes('private')) {
    statusCode = 403;
    message = 'Repository is private or not accessible';
    code = 'FORBIDDEN';
  }

  // Send structured error response
  res.status(statusCode).json({
    error: {
      code,
      message,
      requestId,
      timestamp: new Date().toISOString(),
    },
  });
};

/**
 * Not found handler - structured 404 logging
 */
export const notFoundHandler = (
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const requestId = req.requestId || 'unknown';
  const duration = req.requestStartTime ? Date.now() - req.requestStartTime : 0;

  logApi.error({
    requestId,
    method: req.method,
    url: req.originalUrl,
    statusCode: 404,
    error: 'Endpoint not found',
    duration,
  });

  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found',
      path: req.originalUrl,
      requestId,
      timestamp: new Date().toISOString(),
    },
  });
};

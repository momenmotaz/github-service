import pino from 'pino';
import { config } from '../config';
import { randomUUID } from 'crypto';

// Custom log levels
const customLevels = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60,
};

// Pretty print transport for development
const transport = config.server.nodeEnv === 'development'
  ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        levelFirst: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
        messageFormat: '{msg}',
        singleLine: false,
      },
    }
  : undefined;

// Base logger instance
export const logger = pino({
  level: config.logging.level,
  transport,
  customLevels,
  formatters: {
    level: (label) => ({ level: label }),
  },
  serializers: {
    req: pino.stdSerializers.req,
    res: pino.stdSerializers.res,
    err: pino.stdSerializers.err,
    error: pino.stdSerializers.err,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

// Request context type
export interface RequestContext {
  requestId: string;
  method: string;
  url: string;
  startTime: number;
  userId?: string;
  ip?: string;
  userAgent?: string;
}

// Generate unique request ID
export function generateRequestId(): string {
  return `req_${randomUUID().replace(/-/g, '').substring(0, 12)}`;
}

// Create request-scoped logger
export function createRequestLogger(context: RequestContext) {
  return {
    info: (message: string, data?: Record<string, unknown>) =>
      logger.info({
        ...context,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    error: (message: string, error?: Error | unknown, data?: Record<string, unknown>) =>
      logger.error({
        ...context,
        err: error instanceof Error ? {
          name: error.name,
          message: error.message,
          stack: error.stack,
        } : error,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    warn: (message: string, data?: Record<string, unknown>) =>
      logger.warn({
        ...context,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    debug: (message: string, data?: Record<string, unknown>) =>
      logger.debug({
        ...context,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    trace: (message: string, data?: Record<string, unknown>) =>
      logger.trace({
        ...context,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),
  };
}

// Job context type
export interface JobContext {
  jobId: string;
  repo: string;
  branch: string;
  startTime: number;
}

// Create job-scoped logger
export function createJobLogger(context: JobContext) {
  return {
    info: (message: string, data?: Record<string, unknown>) =>
      logger.info({
        event: 'job',
        jobId: context.jobId,
        repo: context.repo,
        branch: context.branch,
        elapsed: Date.now() - context.startTime,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    error: (message: string, error?: Error | unknown, data?: Record<string, unknown>) =>
      logger.error({
        event: 'job',
        jobId: context.jobId,
        repo: context.repo,
        branch: context.branch,
        elapsed: Date.now() - context.startTime,
        err: error instanceof Error ? {
          name: error.name,
          message: error.message,
          stack: error.stack,
        } : error,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    warn: (message: string, data?: Record<string, unknown>) =>
      logger.warn({
        event: 'job',
        jobId: context.jobId,
        repo: context.repo,
        branch: context.branch,
        elapsed: Date.now() - context.startTime,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    debug: (message: string, data?: Record<string, unknown>) =>
      logger.debug({
        event: 'job',
        jobId: context.jobId,
        repo: context.repo,
        branch: context.branch,
        elapsed: Date.now() - context.startTime,
        ...data,
        timestamp: new Date().toISOString(),
      }, message),

    progress: (stage: string, current: number, total: number, data?: Record<string, unknown>) =>
      logger.info({
        event: 'job_progress',
        jobId: context.jobId,
        repo: context.repo,
        branch: context.branch,
        stage,
        current,
        total,
        percentage: total > 0 ? Math.round((current / total) * 100) : 0,
        elapsed: Date.now() - context.startTime,
        ...data,
        timestamp: new Date().toISOString(),
      }, `Job progress: ${stage}`),

    complete: (result: { filesProcessed: number; totalSize: number }) =>
      logger.info({
        event: 'job_complete',
        jobId: context.jobId,
        repo: context.repo,
        branch: context.branch,
        status: 'completed',
        filesProcessed: result.filesProcessed,
        totalSize: result.totalSize,
        totalDuration: Date.now() - context.startTime,
        timestamp: new Date().toISOString(),
      }, 'Job completed successfully'),

    fail: (error: Error | unknown) =>
      logger.error({
        event: 'job_failed',
        jobId: context.jobId,
        repo: context.repo,
        branch: context.branch,
        status: 'failed',
        error: error instanceof Error ? {
          name: error.name,
          message: error.message,
          stack: error.stack,
        } : String(error),
        totalDuration: Date.now() - context.startTime,
        timestamp: new Date().toISOString(),
      }, 'Job failed'),
  };
}

// Structured log helper for API events
export const logApi = {
  request: (data: { requestId: string; method: string; url: string; ip?: string; userAgent?: string }) =>
    logger.info({
      event: 'api_request',
      ...data,
      timestamp: new Date().toISOString(),
    }, `Incoming request: ${data.method} ${data.url}`),

  response: (data: { requestId: string; method: string; url: string; statusCode: number; duration: number }) =>
    logger.info({
      event: 'api_response',
      ...data,
      timestamp: new Date().toISOString(),
    }, `Response: ${data.statusCode} (${data.duration}ms)`),

  error: (data: { requestId: string; method: string; url: string; statusCode: number; error: string; duration: number }) =>
    logger.error({
      event: 'api_error',
      ...data,
      timestamp: new Date().toISOString(),
    }, `Error: ${data.error}`),
};

// Structured log helper for GitHub API calls
export const logGitHub = {
  request: (data: { jobId: string; endpoint: string; method: string }) =>
    logger.debug({
      event: 'github_request',
      ...data,
      timestamp: new Date().toISOString(),
    }, `GitHub API: ${data.method} ${data.endpoint}`),

  response: (data: { jobId: string; endpoint: string; statusCode: number; duration: number }) =>
    logger.debug({
      event: 'github_response',
      ...data,
      timestamp: new Date().toISOString(),
    }, `GitHub API response: ${data.statusCode} (${data.duration}ms)`),

  rateLimit: (data: { jobId: string; remaining: number; limit: number; resetTime: number }) =>
    logger.warn({
      event: 'github_rate_limit',
      ...data,
      timestamp: new Date().toISOString(),
    }, `Rate limit: ${data.remaining}/${data.limit} remaining`),

  error: (data: { jobId: string; endpoint: string; error: string }) =>
    logger.error({
      event: 'github_error',
      ...data,
      timestamp: new Date().toISOString(),
    }, `GitHub API error: ${data.error}`),
};

// Structured log helper for cache operations
export const logCache = {
  hit: (data: { key: string; jobId?: string }) =>
    logger.debug({
      event: 'cache_hit',
      ...data,
      timestamp: new Date().toISOString(),
    }, `Cache hit: ${data.key}`),

  miss: (data: { key: string; jobId?: string }) =>
    logger.debug({
      event: 'cache_miss',
      ...data,
      timestamp: new Date().toISOString(),
    }, `Cache miss: ${data.key}`),

  set: (data: { key: string; ttl?: number; jobId?: string }) =>
    logger.debug({
      event: 'cache_set',
      ...data,
      timestamp: new Date().toISOString(),
    }, `Cache set: ${data.key}${data.ttl ? ` (TTL: ${data.ttl}s)` : ''}`),
};

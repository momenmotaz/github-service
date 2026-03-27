import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { logger } from './utils/logger';
import repoRoutes from './controllers/repo.controller';
import docsRoutes from './controllers/docs.controller';
import {
  requestIdMiddleware,
  requestLogger,
  errorHandler,
  notFoundHandler,
} from './controllers/middleware';
import { createWorker } from './workers/ingestion.worker';
import { closeQueue, initCache } from './queue';

// Initialize Express app
const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'x-api-key', 'X-Request-ID'],
  exposedHeaders: ['X-Request-ID'],
}));

// Body parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));

// Request ID middleware - must be before request logger
app.use(requestIdMiddleware);

// Request logging middleware
app.use(requestLogger);

// API Documentation routes
app.use('/api', docsRoutes);

// Repository API routes
app.use('/repos', repoRoutes);

// Root endpoint
app.get('/', (_req, res) => {
  res.json({
    name: 'GitHub Microservice',
    version: '1.0.0',
    description: 'Production-ready GitHub repository ingestion service for RAG platforms',
    documentation: '/api/docs',
    openapi: '/api/openapi.json',
    endpoints: {
      'POST /repos/ingest': 'Start a new repository ingestion job',
      'GET /repos/status/:job_id': 'Get job status and progress',
      'GET /repos/result/:job_id': 'Get completed job results',
      'GET /repos/health': 'Health check endpoint',
    },
  });
});

// 404 handler
app.use(notFoundHandler);

// Error handler
app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    // Initialize cache (Redis or in-memory fallback)
    await initCache();

    const server = app.listen(config.server.port, () => {
      logger.info({
        event: 'server_start',
        port: config.server.port,
        environment: config.server.nodeEnv,
        queue: config.queue.name,
        timestamp: new Date().toISOString(),
      }, `Server started on port ${config.server.port}`);
    });

    // Start worker
    logger.info({ event: 'worker_init', timestamp: new Date().toISOString() }, 'Creating worker...');
    createWorker();

    // Graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      logger.info({
        event: 'shutdown_start',
        signal,
        timestamp: new Date().toISOString(),
      }, `Starting graceful shutdown (${signal})`);

      // Stop accepting new connections
      server.close(() => {
        logger.info({
          event: 'server_closed',
          timestamp: new Date().toISOString(),
        }, 'HTTP server closed');
      });

      // Close queue
      await closeQueue();

      logger.info({
        event: 'shutdown_complete',
        timestamp: new Date().toISOString(),
      }, 'Graceful shutdown completed');

      process.exit(0);
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error({
        event: 'uncaught_exception',
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack,
        },
        timestamp: new Date().toISOString(),
      }, 'Uncaught exception');
      gracefulShutdown('uncaughtException');
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error({
        event: 'unhandled_rejection',
        reason: String(reason),
        timestamp: new Date().toISOString(),
      }, 'Unhandled rejection at promise');
    });

    return server;
  } catch (error) {
    logger.error({
      event: 'startup_error',
      error: error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
      } : String(error),
      timestamp: new Date().toISOString(),
    }, 'Error in startServer');
    throw error;
  }
};

// Start the server
startServer().catch((error) => {
  logger.fatal({
    event: 'fatal_error',
    error: error instanceof Error ? {
      name: error.name,
      message: error.message,
      stack: error.stack,
    } : String(error),
    timestamp: new Date().toISOString(),
  }, 'Failed to start server');
  process.exit(1);
});

export { app };

import dotenv from 'dotenv';

dotenv.config();

export const config = {
  server: {
    port: parseInt(process.env.PORT || '3002', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 3,
  },
  github: {
    token: process.env.GITHUB_TOKEN || '',
    apiBaseUrl: process.env.GITHUB_API_BASE_URL || 'https://api.github.com',
    apiTimeout: parseInt(process.env.GITHUB_API_TIMEOUT || '30000', 10),
    rateLimitRetries: parseInt(process.env.GITHUB_RATE_LIMIT_RETRIES || '3', 10),
    rateLimitDelay: parseInt(process.env.GITHUB_RATE_LIMIT_DELAY || '1000', 10),
  },
  queue: {
    name: process.env.QUEUE_NAME || 'github-ingestion',
    maxConcurrentJobs: parseInt(process.env.MAX_CONCURRENT_JOBS || '3', 10),
    maxFileFetchConcurrency: parseInt(process.env.MAX_FILE_FETCH_CONCURRENCY || '5', 10),
  },
  processing: {
    maxFiles: parseInt(process.env.MAX_FILES || '1000', 10),
    maxFileSizeKb: parseInt(process.env.MAX_FILE_SIZE_KB || '200', 10),
  },
  security: {
    apiKey: process.env.API_KEY || '',
  },
  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
} as const;

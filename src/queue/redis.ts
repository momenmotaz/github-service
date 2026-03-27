import Redis from 'ioredis';
import { config } from '../config';
import { logger } from '../utils/logger';

// Check if Redis is available
const isRedisAvailable = async (): Promise<boolean> => {
  try {
    const testClient = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password || undefined,
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableReadyCheck: false,
      enableOfflineQueue: false,
    });

    // Suppress error events
    testClient.on('error', () => {});

    await testClient.connect();
    await testClient.ping();
    await testClient.quit();
    return true;
  } catch {
    return false;
  }
};

// In-memory cache fallback
class InMemoryCache {
  private store: Map<string, { value: string; expiry?: number }> = new Map();

  async get(key: string): Promise<string | null> {
    const item = this.store.get(key);
    if (!item) return null;

    if (item.expiry && Date.now() > item.expiry) {
      this.store.delete(key);
      return null;
    }

    return item.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<'OK'> {
    this.store.set(key, {
      value,
      expiry: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
    return 'OK';
  }

  async setex(key: string, ttl: number, value: string): Promise<'OK'> {
    return this.set(key, value, ttl);
  }

  async del(key: string): Promise<number> {
    const existed = this.store.has(key);
    this.store.delete(key);
    return existed ? 1 : 0;
  }

  async exists(key: string): Promise<number> {
    const item = this.store.get(key);
    if (!item) return 0;

    if (item.expiry && Date.now() > item.expiry) {
      this.store.delete(key);
      return 0;
    }

    return 1;
  }

  async quit(): Promise<'OK'> {
    this.store.clear();
    return 'OK';
  }

  // BullMQ required methods
  async ping(): Promise<'PONG'> {
    return 'PONG';
  }

  on(_event: string, _handler: (...args: unknown[]) => void): void {
    // No-op for in-memory
  }

  disconnect(): void {
    // No-op for in-memory
  }
}

// Cache type
type CacheClient = Redis | InMemoryCache;

// Singleton instances
let redisClient: CacheClient;
export let useMemoryFallback = false;

// Initialize cache client
export const initCache = async (): Promise<void> => {
  const available = await isRedisAvailable();

  if (available) {
    logger.info('Using Redis for caching');
    redisClient = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password || undefined,
      maxRetriesPerRequest: config.redis.maxRetriesPerRequest,
      enableReadyCheck: false,
      retryStrategy: (times: number) => {
        if (times > 3) {
          logger.error('Redis connection failed after 3 retries');
          return null;
        }
        const delay = Math.min(times * 1000, 5000);
        logger.warn(`Redis connection retry ${times}, waiting ${delay}ms`);
        return delay;
      },
    });

    (redisClient as Redis).on('connect', () => {
      logger.info('Redis client connected');
    });

    (redisClient as Redis).on('error', (error) => {
      logger.error('Redis client error', error);
    });

    (redisClient as Redis).on('close', () => {
      logger.warn('Redis client connection closed');
    });
  } else {
    logger.warn('Redis not available, using in-memory cache fallback');
    redisClient = new InMemoryCache();
    useMemoryFallback = true;
  }
};

// Get cache client for BullMQ
export const getCacheConnection = (): { host: string; port: number; password?: string } | CacheClient => {
  if (useMemoryFallback) {
    return redisClient;
  }
  return {
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password || undefined,
  };
};

// Cache utility functions
export const cache = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await redisClient.get(key);
      if (!data) return null;
      return JSON.parse(data) as T;
    } catch (error) {
      logger.error(`Cache get error for key: ${key}`, error);
      return null;
    }
  },

  async set(key: string, value: unknown, ttlSeconds?: number): Promise<boolean> {
    try {
      const data = JSON.stringify(value);
      if (ttlSeconds) {
        await redisClient.setex(key, ttlSeconds, data);
      } else {
        await redisClient.set(key, data);
      }
      return true;
    } catch (error) {
      logger.error(`Cache set error for key: ${key}`, error);
      return false;
    }
  },

  async delete(key: string): Promise<boolean> {
    try {
      await redisClient.del(key);
      return true;
    } catch (error) {
      logger.error(`Cache delete error for key: ${key}`, error);
      return false;
    }
  },

  async exists(key: string): Promise<boolean> {
    try {
      const result = await redisClient.exists(key);
      return result === 1;
    } catch (error) {
      logger.error(`Cache exists error for key: ${key}`, error);
      return false;
    }
  },

  async setWithExpiry(key: string, value: unknown, ttlSeconds: number): Promise<boolean> {
    return this.set(key, value, ttlSeconds);
  },
};

// Graceful shutdown
export const closeRedis = async (): Promise<void> => {
  await redisClient.quit();
  logger.info('Cache connection closed gracefully');
};

// Export raw client for compatibility
export { redisClient };

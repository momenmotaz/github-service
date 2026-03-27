import { config } from '../config';
import { logger } from '../utils/logger';
import { getCacheConnection, cache, initCache, closeRedis, useMemoryFallback } from './redis';

// Job data interface
export interface IngestionJobData {
  jobId: string;
  owner: string;
  repo: string;
  branch: string;
  recursive: boolean;
  githubToken?: string;
  progress?: number;
  filesProcessed?: number;
}

// Job result interface
export interface IngestionJobResult {
  repo: string;
  branch: string;
  files: ProcessedFile[];
  totalFiles: number;
  processedFiles: number;
  skippedFiles: number;
  totalSize: number;
  completedAt: string;
}

export interface ProcessedFile {
  path: string;
  language: string;
  size: number;
  content: string;
  tokensEstimate: number;
}

// Job status interface
export interface JobStatus {
  id: string;
  data: IngestionJobData;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  returnValue?: IngestionJobResult;
  failedReason?: string;
}

// In-memory job queue for when Redis is not available
class InMemoryJobQueue {
  private jobs: Map<string, JobStatus> = new Map();
  private jobQueue: string[] = [];
  private processing = false;
  private processor: ((job: JobStatus) => Promise<IngestionJobResult>) | null = null;
  private ready = false;

  setReady(ready: boolean): void {
    this.ready = ready;
  }

  async add(name: string, data: IngestionJobData, options?: { jobId?: string }): Promise<{ id: string }> {
    const jobId = options?.jobId || data.jobId;

    const job: JobStatus = {
      id: jobId,
      data,
      status: 'pending',
      progress: 0,
    };

    this.jobs.set(jobId, job);
    this.jobQueue.push(jobId);

    logger.info(`Job ${jobId} added to in-memory queue`);

    // Process asynchronously after a small delay
    setImmediate(() => {
      this.processNext().catch((err) => {
        logger.error('Error in processNext:', err);
      });
    });

    return { id: jobId };
  }

  async getJob(jobId: string): Promise<JobStatus | undefined> {
    return this.jobs.get(jobId);
  }

  async close(): Promise<void> {
    this.processing = false;
    this.ready = false;
    logger.info('In-memory queue closed');
  }

  isReady(): boolean {
    return this.ready;
  }

  setProcessor(processor: (job: JobStatus) => Promise<IngestionJobResult>): void {
    this.processor = processor;
    this.ready = true;
    logger.info('Processor set and queue ready');

    // Start processing any queued jobs
    if (this.jobQueue.length > 0) {
      setImmediate(() => {
        this.processNext().catch((err) => {
          logger.error('Error in processNext after setting processor:', err);
        });
      });
    }
  }

  private async processNext(): Promise<void> {
    if (this.processing || this.jobQueue.length === 0) {
      return;
    }

    if (!this.processor) {
      logger.warn('No processor set, skipping job processing');
      return;
    }

    this.processing = true;

    while (this.jobQueue.length > 0) {
      const jobId = this.jobQueue.shift();
      if (!jobId) break;

      const job = this.jobs.get(jobId);
      if (!job) continue;

      try {
        job.status = 'processing';
        logger.info(`Processing job ${jobId}`);
        const result = await this.processor(job);
        job.status = 'completed';
        job.returnValue = result;
        job.progress = 100;
        logger.info(`Job ${jobId} completed successfully`);
      } catch (error) {
        job.status = 'failed';
        job.failedReason = error instanceof Error ? error.message : 'Unknown error';
        logger.error(`Job ${jobId} failed: ${job.failedReason}`);
      }
    }

    this.processing = false;
  }
}

// Export queue types and functions
let ingestionQueue: InMemoryJobQueue;

export const getIngestionQueue = (): InMemoryJobQueue => {
  if (!ingestionQueue) {
    ingestionQueue = new InMemoryJobQueue();
  }
  return ingestionQueue;
};

// Add job to queue
export async function addIngestionJob(data: IngestionJobData): Promise<string> {
  const queue = getIngestionQueue();
  const result = await queue.add('ingest', data, { jobId: data.jobId });
  return result.id;
}

// Close queue connections
export async function closeQueue(): Promise<void> {
  if (ingestionQueue) {
    await ingestionQueue.close();
  }
  logger.info('Queue connections closed gracefully');
}

// Re-export from redis
export { getCacheConnection, cache, initCache, closeRedis, useMemoryFallback };

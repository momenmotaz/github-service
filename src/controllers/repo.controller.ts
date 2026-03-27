import { Request, Response, NextFunction, Router, RequestHandler } from 'express';

declare module 'express' {
  interface Request {
    requestId: string;
    requestStartTime: number;
  }
}

import { generateJobId } from '../utils/helpers';
import { parseGitHubUrl, validateBranchName, validateApiKey } from '../utils/validators';
import { addIngestionJob, getIngestionQueue, IngestionJobData, IngestionJobResult } from '../queue';
import { cache } from '../queue/redis';
import { config } from '../config';
import { logger } from '../utils/logger';
import { JOB_STATUS, ERROR_MESSAGES, CACHE_TTL } from '../config/constants';

const router = Router();

/**
 * POST /repos/ingest
 * Start a new GitHub repository ingestion job
 */
export const ingestRepo: RequestHandler = async (
  req,
  res,
  next
): Promise<void> => {
  const requestId = req.requestId || 'unknown';

  try {
    // API Key validation
    if (config.security.apiKey) {
      const apiKey = req.headers['x-api-key'] as string;
      if (!validateApiKey(apiKey, config.security.apiKey)) {
        logger.warn({
          event: 'auth_failed',
          requestId,
          reason: 'invalid_api_key',
          timestamp: new Date().toISOString(),
        }, 'Invalid API key');

        res.status(401).json({
          error: {
            code: 'UNAUTHORIZED',
            message: ERROR_MESSAGES.INVALID_API_KEY,
            requestId,
            timestamp: new Date().toISOString(),
          },
        });
        return;
      }
    }

    const { repo_url, branch = 'main', recursive = true, github_token } = req.body;

    // Validate repo URL
    const parsedUrl = parseGitHubUrl(repo_url);
    if (!parsedUrl.isValid) {
      logger.warn({
        event: 'validation_failed',
        requestId,
        reason: 'invalid_repo_url',
        repoUrl: repo_url,
        timestamp: new Date().toISOString(),
      }, 'Invalid repository URL');

      res.status(400).json({
        error: {
          code: 'INVALID_REPO_URL',
          message: parsedUrl.error || ERROR_MESSAGES.INVALID_REPO_URL,
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    // Validate branch name
    if (!validateBranchName(branch)) {
      logger.warn({
        event: 'validation_failed',
        requestId,
        reason: 'invalid_branch_name',
        branch,
        timestamp: new Date().toISOString(),
      }, 'Invalid branch name');

      res.status(400).json({
        error: {
          code: 'INVALID_BRANCH',
          message: 'Invalid branch name',
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    // Generate job ID
    const jobId = generateJobId();

    logger.info({
      event: 'job_created',
      requestId,
      jobId,
      repo: `${parsedUrl.owner}/${parsedUrl.repo}`,
      branch,
      timestamp: new Date().toISOString(),
    }, `Job created: ${jobId} for ${parsedUrl.owner}/${parsedUrl.repo}`);

    // Create job data
    const jobData: IngestionJobData = {
      jobId,
      owner: parsedUrl.owner,
      repo: parsedUrl.repo,
      branch,
      recursive: Boolean(recursive),
      githubToken: github_token,
    };

    // Store initial job status
    await cache.set(
      `status:${jobId}`,
      {
        status: JOB_STATUS.PENDING,
        progress: 0,
        filesProcessed: 0,
        owner: parsedUrl.owner,
        repo: parsedUrl.repo,
        branch,
        requestId,
        createdAt: new Date().toISOString(),
      },
      CACHE_TTL.JOB_RESULT
    );

    // Add job to queue
    await addIngestionJob(jobData);

    res.status(202).json({
      job_id: jobId,
      status: 'started',
      repo: `${parsedUrl.owner}/${parsedUrl.repo}`,
      branch,
      requestId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error({
      event: 'job_create_error',
      requestId,
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    }, 'Error creating job');

    next(error);
  }
};

/**
 * GET /repos/status/:job_id
 * Get the status of an ingestion job
 */
export const getJobStatus: RequestHandler = async (
  req,
  res,
  next
): Promise<void> => {
  const requestId = req.requestId || 'unknown';
  const { job_id } = req.params;

  try {
    if (!job_id || !job_id.startsWith('gh_')) {
      res.status(400).json({
        error: {
          code: 'INVALID_JOB_ID',
          message: 'Invalid job ID format',
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    // Check cached status first
    const cachedStatus = await cache.get<{
      status: string;
      progress: number;
      filesProcessed: number;
      stage?: string;
      error?: string;
    }>(`status:${job_id}`);

    if (cachedStatus) {
      res.json({
        job_id,
        status: cachedStatus.status,
        progress: cachedStatus.progress,
        files_processed: cachedStatus.filesProcessed,
        stage: cachedStatus.stage,
        error: cachedStatus.error,
        requestId,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Get job from queue
    const queue = getIngestionQueue();
    const job = await queue.getJob(job_id);

    if (!job) {
      logger.warn({
        event: 'job_not_found',
        requestId,
        jobId: job_id,
        timestamp: new Date().toISOString(),
      }, `Job not found: ${job_id}`);

      res.status(404).json({
        error: {
          code: 'JOB_NOT_FOUND',
          message: ERROR_MESSAGES.JOB_NOT_FOUND,
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    res.json({
      job_id,
      status: job.status,
      progress: job.progress,
      files_processed: job.data.filesProcessed || 0,
      requestId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /repos/result/:job_id
 * Get the result of a completed ingestion job
 */
export const getJobResult: RequestHandler = async (
  req,
  res,
  next
): Promise<void> => {
  const requestId = req.requestId || 'unknown';
  const { job_id } = req.params;

  try {
    if (!job_id || !job_id.startsWith('gh_')) {
      res.status(400).json({
        error: {
          code: 'INVALID_JOB_ID',
          message: 'Invalid job ID format',
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    // Check cached result first
    const cachedResult = await cache.get<IngestionJobResult>(`result:${job_id}`);

    if (cachedResult) {
      logger.debug({
        event: 'result_cache_hit',
        requestId,
        jobId: job_id,
        filesCount: cachedResult.files?.length || 0,
        timestamp: new Date().toISOString(),
      }, `Result cache hit: ${job_id}`);

      res.json({
        ...cachedResult,
        requestId,
        cached: true,
      });
      return;
    }

    // Get job from queue
    const queue = getIngestionQueue();
    const job = await queue.getJob(job_id);

    if (!job) {
      logger.warn({
        event: 'result_not_found',
        requestId,
        jobId: job_id,
        timestamp: new Date().toISOString(),
      }, `Job result not found: ${job_id}`);

      res.status(404).json({
        error: {
          code: 'JOB_NOT_FOUND',
          message: ERROR_MESSAGES.JOB_NOT_FOUND,
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    if (job.status === 'failed') {
      res.status(400).json({
        error: {
          code: 'JOB_FAILED',
          message: job.failedReason || 'Job failed',
          jobId: job_id,
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    if (job.status !== 'completed') {
      res.status(400).json({
        error: {
          code: 'JOB_NOT_COMPLETE',
          message: 'Job not yet completed',
          status: job.status,
          progress: job.progress,
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    const result = job.returnValue;

    if (!result) {
      res.status(500).json({
        error: {
          code: 'RESULT_UNAVAILABLE',
          message: 'Job result not available',
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    // Cache the result for future requests
    await cache.set(`result:${job_id}`, result, CACHE_TTL.JOB_RESULT);

    res.json({
      ...result,
      requestId,
      cached: false,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /repos/health
 * Health check endpoint
 */
export const healthCheck: RequestHandler = async (
  req,
  res,
  next
): Promise<void> => {
  const requestId = req.requestId || 'unknown';
  const queue = getIngestionQueue();

  res.json({
    status: 'healthy',
    service: 'github-microservice',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    requestId,
    queue: {
      name: config.queue.name,
      isReady: queue.isReady(),
    },
  });
};

// Register routes
router.post('/ingest', ingestRepo);
router.get('/status/:job_id', getJobStatus);
router.get('/result/:job_id', getJobResult);
router.get('/health', healthCheck);

export default router;

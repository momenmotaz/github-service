import { config } from '../config';
import { logger, createJobLogger } from '../utils/logger';
import {
  isAllowedFile,
  isExcludedPath,
  detectLanguage,
  estimateTokens,
  isWithinSizeLimit,
  truncateContent,
} from '../utils/helpers';
import { githubService } from '../services/github';
import { cache } from '../queue/redis';
import { getIngestionQueue, IngestionJobData, IngestionJobResult, ProcessedFile, JobStatus } from '../queue';
import { CACHE_TTL, ERROR_MESSAGES } from '../config/constants';

/**
 * Process a GitHub ingestion job
 */
async function processIngestionJob(job: JobStatus): Promise<IngestionJobResult> {
  const { jobId, owner, repo, branch, githubToken } = job.data;
  const startTime = Date.now();

  // Create structured job logger
  const jobLogger = createJobLogger({
    jobId,
    repo: `${owner}/${repo}`,
    branch,
    startTime,
  });

  jobLogger.info('Job started', { event: 'job_start' });

  // Update job progress
  const updateProgress = async (stage: string, progress: number, filesProcessed: number, total?: number) => {
    try {
      job.progress = progress;
      job.data.progress = progress;
      job.data.filesProcessed = filesProcessed;

      // Log progress with structured data
      jobLogger.progress(stage, filesProcessed, total || 0, { percentage: progress });

      // Also update cache
      await cache.set(`status:${jobId}`, {
        status: progress === 100 ? 'completed' : 'processing',
        progress,
        filesProcessed,
        stage,
      });
    } catch (err) {
      jobLogger.error('Failed to update progress', err);
    }
  };

  try {
    // Step 1: Check repository access
    await updateProgress('checking_access', 5, 0);
    const hasAccess = await githubService.checkRepoAccess(owner, repo, githubToken);

    if (!hasAccess) {
      jobLogger.warn('Repository not accessible', { reason: 'not_found_or_private' });
      throw new Error(ERROR_MESSAGES.REPO_NOT_FOUND);
    }

    jobLogger.info('Repository access confirmed', { owner, repo });

    // Step 2: Fetch repository tree (with caching)
    await updateProgress('fetching_tree', 10, 0);

    const cacheKey = `tree:${owner}/${repo}:${branch}${githubToken ? ':custom-token' : ''}`;
    const cachedData = await cache.get<{ items: Array<{ path: string; type: string; size?: number }>; etag?: string }>(cacheKey);

    const { items: tree, etag: newEtag } = await githubService.getRepoTree(
      owner, 
      repo, 
      branch, 
      githubToken, 
      cachedData?.etag
    );

    let treeItems;
    if (tree.length === 0 && cachedData?.items) {
      // 304 Not Modified
      treeItems = cachedData.items;
      jobLogger.info('Repository tree not modified, using cached data', { 
        etag: cachedData.etag,
        itemCount: treeItems.length 
      });
    } else {
      treeItems = tree.map(item => ({
        path: item.path,
        type: item.type,
        size: item.size,
      }));
      
      await cache.set(cacheKey, { items: treeItems, etag: newEtag }, CACHE_TTL.REPO_TREE);

      jobLogger.info('Repository tree fetched and cached', { 
        totalItems: treeItems.length,
        isNew: !cachedData,
        etag: newEtag
      });
    }

    // Step 3: Filter files
    await updateProgress('filtering_files', 15, 0);

    const filteredFiles = treeItems.filter(item => {
      if (item.type !== 'blob') return false;
      if (isExcludedPath(item.path)) return false;
      if (!isAllowedFile(item.path)) return false;
      if (item.size && !isWithinSizeLimit(item.size, config.processing.maxFileSizeKb)) return false;
      return true;
    });

    jobLogger.info('Files filtered', {
      originalCount: treeItems.length,
      filteredCount: filteredFiles.length,
      excludedCount: treeItems.length - filteredFiles.length,
    });

    // Limit number of files
    if (filteredFiles.length > config.processing.maxFiles) {
      jobLogger.warn('File limit reached, truncating', {
        originalCount: filteredFiles.length,
        limit: config.processing.maxFiles,
      });
      filteredFiles.length = config.processing.maxFiles;
    }

    if (filteredFiles.length === 0) {
      jobLogger.warn('No files to process after filtering');

      const emptyResult: IngestionJobResult = {
        repo: `${owner}/${repo}`,
        branch,
        files: [],
        totalFiles: 0,
        processedFiles: 0,
        skippedFiles: 0,
        totalSize: 0,
        completedAt: new Date().toISOString(),
      };

      jobLogger.complete({ filesProcessed: 0, totalSize: 0 });
      return emptyResult;
    }

    // Step 4: Fetch file contents with concurrency control
    await updateProgress('fetching_content', 20, 0, filteredFiles.length);

    const filePaths = filteredFiles.map(f => f.path);
    let fileContents: Map<string, { content: string; size: number }>;

    // Optimization: Use archive streaming for repositories with many files (Strategy B)
    // Threshold set to 10 files for demonstration; typically higher in production
    if (filePaths.length > 10) {
      jobLogger.info('Using archive streaming for high-speed ingestion', { fileCount: filePaths.length });
      fileContents = await githubService.fetchFilesFromArchive(
        owner,
        repo,
        branch,
        filePaths,
        githubToken
      );
    } else {
      jobLogger.info('Using individual file fetching with concurrency', { fileCount: filePaths.length });
      fileContents = await githubService.fetchFilesWithConcurrency(
        owner,
        repo,
        filePaths,
        branch,
        config.queue.maxFileFetchConcurrency,
        githubToken
      );
    }

    jobLogger.info('File contents fetched', {
      requested: filePaths.length,
      fetched: fileContents.size,
      failed: filePaths.length - fileContents.size,
    });

    // Step 5: Process files
    const processedFiles: ProcessedFile[] = [];
    let skippedCount = 0;
    let totalSize = 0;

    for (let i = 0; i < filteredFiles.length; i++) {
      const file = filteredFiles[i];
      const content = fileContents.get(file.path);

      if (!content) {
        skippedCount++;
        continue;
      }

      const finalContent = truncateContent(content.content, config.processing.maxFileSizeKb);
      const tokensEstimate = estimateTokens(finalContent);

      processedFiles.push({
        path: file.path,
        language: detectLanguage(file.path),
        size: content.size,
        content: finalContent,
        tokensEstimate,
      });

      totalSize += content.size;

      // Update progress every 10 files
      if ((i + 1) % 10 === 0 || i === filteredFiles.length - 1) {
        const progress = 20 + Math.floor((i / filteredFiles.length) * 75);
        await updateProgress('processing_files', progress, i + 1, filteredFiles.length);
      }
    }

    // Step 6: Build and return result
    const result: IngestionJobResult = {
      repo: `${owner}/${repo}`,
      branch,
      files: processedFiles,
      totalFiles: filteredFiles.length,
      processedFiles: processedFiles.length,
      skippedFiles: skippedCount,
      totalSize,
      completedAt: new Date().toISOString(),
    };

    // Cache the result
    const resultCacheKey = `result:${jobId}`;
    await cache.set(resultCacheKey, result, CACHE_TTL.JOB_RESULT);

    jobLogger.complete({
      filesProcessed: processedFiles.length,
      totalSize,
    });

    return result;
  } catch (error) {
    jobLogger.fail(error);
    throw error;
  }
}

/**
 * Create and start the worker
 */
export function createWorker(): void {
  const queue = getIngestionQueue();

  queue.setProcessor(async (job) => {
    try {
      return await processIngestionJob(job);
    } catch (error) {
      logger.error({
        event: 'worker_error',
        jobId: job.id,
        error: error instanceof Error ? {
          name: error.name,
          message: error.message,
          stack: error.stack,
        } : String(error),
        timestamp: new Date().toISOString(),
      }, `Worker error for job ${job.id}`);

      throw error;
    }
  });

  logger.info({
    event: 'worker_ready',
    concurrency: config.queue.maxConcurrentJobs,
    timestamp: new Date().toISOString(),
  }, 'Worker started and ready to process jobs');
}

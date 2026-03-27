import axios, { AxiosInstance, AxiosError } from 'axios';
import AdmZip from 'adm-zip';
import { config } from '../config';
import { logger } from '../utils/logger';
import { delay } from '../utils/helpers';
import { ERROR_MESSAGES } from '../config/constants';

interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
  url: string;
}

export interface TreeData {
  items: GitHubTreeItem[];
  etag?: string;
}

interface GitHubTreeResponse {
  sha: string;
  url: string;
  tree: GitHubTreeItem[];
  truncated: boolean;
}

interface GitHubContentResponse {
  name: string;
  path: string;
  sha: string;
  size: number;
  url: string;
  html_url: string;
  git_url: string;
  download_url: string | null;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  content?: string;
  encoding?: string;
}

interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
}

export class GitHubService {
  private client: AxiosInstance;
  private rateLimitInfo: RateLimitInfo | null = null;
  private static instance: GitHubService;

  private constructor() {
    this.client = axios.create({
      baseURL: config.github.apiBaseUrl,
      timeout: config.github.apiTimeout,
      headers: {
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'GitHub-Microservice/1.0',
        ...(config.github.token && { 'Authorization': `Bearer ${config.github.token}` }),
      },
    });

    // Response interceptor for rate limiting
    this.client.interceptors.response.use(
      (response) => {
        // Update rate limit info from headers
        const limit = response.headers['x-ratelimit-limit'];
        const remaining = response.headers['x-ratelimit-remaining'];
        const reset = response.headers['x-ratelimit-reset'];

        if (limit && remaining && reset) {
          this.rateLimitInfo = {
            limit: parseInt(limit, 10),
            remaining: parseInt(remaining, 10),
            reset: parseInt(reset, 10),
          };
        }

        return response;
      },
      async (error: AxiosError) => {
        if (error.response?.status === 403) {
          const rateLimitRemaining = error.response.headers['x-ratelimit-remaining'];
          if (rateLimitRemaining === '0') {
            const resetTime = parseInt(error.response.headers['x-ratelimit-reset'] || '0', 10);
            const waitTime = Math.max(resetTime * 1000 - Date.now(), 0);
            logger.warn(`Rate limit exceeded. Waiting ${waitTime}ms until reset.`);
            await delay(waitTime + 1000);
            return this.client.request(error.config!);
          }
        }
        throw error;
      }
    );
  }

  public static getInstance(): GitHubService {
    if (!GitHubService.instance) {
      GitHubService.instance = new GitHubService();
    }
    return GitHubService.instance;
  }

  /**
   * Download repository archive (ZIP)
   */
  public async downloadArchive(owner: string, repo: string, ref: string, token?: string): Promise<Buffer> {
    try {
      const response = await this.client.get(
        `/repos/${owner}/${repo}/zipball/${ref}`,
        { 
          responseType: 'arraybuffer',
          ...this.getRequestConfig(token)
        }
      );
      return Buffer.from(response.data);
    } catch (error) {
      return this.handleApiError(error, `downloadArchive ${owner}/${repo}`);
    }
  }

  /**
   * Helper to get axios config with optional override token
   */
  private getRequestConfig(token?: string) {
    if (!token) return {};
    return {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    };
  }

  /**
   * Fetch repository tree (recursive) with ETag support
   */
  public async getRepoTree(
    owner: string, 
    repo: string, 
    branch: string, 
    token?: string,
    etag?: string
  ): Promise<TreeData> {
    try {
      const config = {
        params: { recursive: 1 },
        ...this.getRequestConfig(token),
        headers: {
          ...this.getRequestConfig(token).headers,
          ...(etag ? { 'If-None-Match': etag } : {}),
        },
      };

      const response = await this.client.get<GitHubTreeResponse>(
        `/repos/${owner}/${repo}/git/trees/${branch}`,
        config
      );

      if (response.data.truncated) {
        logger.warn(`Repository tree truncated for ${owner}/${repo}`);
      }

      return {
        items: response.data.tree,
        etag: response.headers.etag,
      };
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 304) {
        return { items: [], etag }; // Not modified
      }
      return this.handleApiError(error, `getRepoTree ${owner}/${repo}`);
    }
  }

  /**
   * Fetch file content
   */
  public async getFileContent(owner: string, repo: string, path: string, branch?: string, token?: string): Promise<string> {
    try {
      const url = branch
        ? `/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${branch}`
        : `/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`;

      const response = await this.client.get<GitHubContentResponse>(url, this.getRequestConfig(token));

      if (response.data.type !== 'file') {
        throw new Error(`Path ${path} is not a file`);
      }

      if (!response.data.content) {
        return '';
      }

      // Decode base64 content
      return Buffer.from(response.data.content, 'base64').toString('utf-8');
    } catch (error) {
      return this.handleApiError(error, `getFileContent ${owner}/${repo}/${path}`);
    }
  }

  /**
   * Fetch multiple files with concurrency control
   */
  public async fetchFilesWithConcurrency(
    owner: string,
    repo: string,
    filePaths: string[],
    branch: string,
    maxConcurrency: number = 5,
    token?: string
  ): Promise<Map<string, { content: string; size: number }>> {
    const results = new Map<string, { content: string; size: number }>();
    const queue = [...filePaths];
    const activePromises: Promise<void>[] = [];

    const processNext = async (): Promise<void> => {
      while (queue.length > 0) {
        const path = queue.shift();
        if (!path) break;

        try {
          const content = await this.getFileContent(owner, repo, path, branch, token);
          results.set(path, {
            content,
            size: Buffer.byteLength(content, 'utf-8'),
          });
        } catch (error) {
          logger.warn(`Failed to fetch file ${path}: ${error}`);
          // Continue with other files
        }
      }
    };

    // Start concurrent workers
    for (let i = 0; i < Math.min(maxConcurrency, filePaths.length); i++) {
      activePromises.push(processNext());
    }

    await Promise.all(activePromises);
    return results;
  }

  /**
   * Fetch multiple files from repository archive (ZIP)
   * This is much faster for large repositories (Strategy B)
   */
  public async fetchFilesFromArchive(
    owner: string,
    repo: string,
    branch: string,
    filePaths: string[],
    token?: string
  ): Promise<Map<string, { content: string; size: number }>> {
    const results = new Map<string, { content: string; size: number }>();
    
    try {
      logger.info(`Downloading archive for ${owner}/${repo} (${branch})`);
      const archiveBuffer = await this.downloadArchive(owner, repo, branch, token);
      
      const zip = new AdmZip(archiveBuffer);
      const zipEntries = zip.getEntries();
      
      // GitHub ZIPs have a root folder like "owner-repo-sha/"
      // We need to identify it to match the requested file paths
      const rootDir = zipEntries[0]?.entryName.split('/')[0];
      if (!rootDir) throw new Error('Invalid repository archive structure');

      const filePathsSet = new Set(filePaths);

      for (const entry of zipEntries) {
        if (entry.isDirectory) continue;
        
        // Remove the root directory prefix to match requested paths
        // entryName is like "owner-repo-sha/path/to/file.txt"
        const firstSlashIndex = entry.entryName.indexOf('/');
        const entryPath = entry.entryName.substring(firstSlashIndex + 1);
        
        if (filePathsSet.has(entryPath)) {
          const content = entry.getData().toString('utf8');
          results.set(entryPath, {
            content,
            size: Buffer.byteLength(content, 'utf-8'),
          });
        }
      }

      logger.info(`Extracted ${results.size}/${filePaths.length} files from archive`);
      return results;
    } catch (error) {
      logger.error(`Failed to fetch from archive: ${error}`);
      throw error;
    }
  }

  /**
   * Check if repository exists and is accessible
   */
  public async checkRepoAccess(owner: string, repo: string, token?: string): Promise<boolean> {
    try {
      await this.client.get(`/repos/${owner}/${repo}`, this.getRequestConfig(token));
      return true;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          return false;
        }
      }
      throw error;
    }
  }

  /**
   * Get default branch for repository
   */
  public async getDefaultBranch(owner: string, repo: string, token?: string): Promise<string> {
    try {
      const response = await this.client.get(`/repos/${owner}/${repo}`, this.getRequestConfig(token));
      return response.data.default_branch || 'main';
    } catch (error) {
      return this.handleApiError(error, `getDefaultBranch ${owner}/${repo}`);
    }
  }

  /**
   * Get rate limit info
   */
  public async getRateLimit(token?: string): Promise<RateLimitInfo> {
    try {
      const response = await this.client.get('/rate_limit', this.getRequestConfig(token));
      return {
        limit: response.data.rate.limit,
        remaining: response.data.rate.remaining,
        reset: response.data.rate.reset,
      };
    } catch (error) {
      return this.handleApiError(error, 'getRateLimit');
    }
  }

  /**
   * Handle API errors with retry logic
   */
  private async handleApiError(error: unknown, context: string): Promise<never> {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const message = error.response?.data?.message || error.message;

      if (status === 404) {
        throw new Error(ERROR_MESSAGES.REPO_NOT_FOUND);
      }

      if (status === 403) {
        throw new Error(ERROR_MESSAGES.API_RATE_LIMIT);
      }

      if (status === 401) {
        throw new Error('GitHub API authentication failed');
      }

      logger.error(`GitHub API error in ${context}: ${status} - ${message}`);
      throw new Error(`${ERROR_MESSAGES.API_ERROR}: ${message}`);
    }

    logger.error(`Unexpected error in ${context}`, error);
    throw error;
  }

  /**
   * Get current rate limit status
   */
  public getRateLimitInfo(): RateLimitInfo | null {
    return this.rateLimitInfo;
  }
}

// Export singleton instance
export const githubService = GitHubService.getInstance();

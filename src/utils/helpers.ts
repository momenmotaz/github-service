import { v4 as uuidv4 } from 'uuid';
import { JOB_ID_PREFIX, ALLOWED_EXTENSIONS, EXCLUDE_DIRECTORIES, LANGUAGE_MAP } from '../config/constants';

/**
 * Generate a unique job ID
 */
export function generateJobId(): string {
  return `${JOB_ID_PREFIX}${uuidv4().replace(/-/g, '').substring(0, 12)}`;
}

/**
 * Check if a file path should be included based on extension
 */
export function isAllowedFile(path: string): boolean {
  const fileName = path.split('/').pop() || '';
  const extension = getFileExtension(fileName);

  // Check for exact file name matches (like .env.example)
  if (ALLOWED_EXTENSIONS.has(fileName)) {
    return true;
  }

  return ALLOWED_EXTENSIONS.has(extension);
}

/**
 * Check if a path should be excluded
 */
export function isExcludedPath(path: string): boolean {
  const parts = path.split('/');
  return parts.some(part => EXCLUDE_DIRECTORIES.has(part));
}

/**
 * Get file extension from filename
 */
export function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot === -1) {
    return '';
  }
  return filename.substring(lastDot).toLowerCase();
}

/**
 * Detect language from file path
 */
export function detectLanguage(path: string): string {
  const fileName = path.split('/').pop() || '';
  const extension = getFileExtension(fileName);

  // Check for exact file name matches first
  if (LANGUAGE_MAP[fileName]) {
    return LANGUAGE_MAP[fileName];
  }

  return LANGUAGE_MAP[extension] || 'unknown';
}

/**
 * Estimate token count from content
 * Rough estimation: chars / 4
 */
export function estimateTokens(content: string): number {
  return Math.ceil(content.length / 4);
}

/**
 * Check if file size is within limits
 */
export function isWithinSizeLimit(sizeBytes: number, maxKb: number): boolean {
  return sizeBytes <= maxKb * 1024;
}

/**
 * Decode base64 content
 */
export function decodeBase64(content: string): string {
  return Buffer.from(content, 'base64').toString('utf-8');
}

/**
 * Truncate content to a maximum size
 */
export function truncateContent(content: string, maxSizeKb: number): string {
  const maxBytes = maxSizeKb * 1024;
  const buffer = Buffer.from(content, 'utf-8');

  if (buffer.length <= maxBytes) {
    return content;
  }

  return buffer.slice(0, maxBytes).toString('utf-8') + '\n... [truncated]';
}

/**
 * Calculate progress percentage
 */
export function calculateProgress(current: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((current / total) * 100);
}

/**
 * Format bytes to human readable
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';

  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Delay helper for rate limiting
 */
export function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Safe JSON parse
 */
export function safeJsonParse<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

// Allowed file extensions for ingestion
export const ALLOWED_EXTENSIONS: Set<string> = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.md',
  '.json',
  '.yaml',
  '.yml',
  '.toml',
  '.txt',
  '.sh',
  '.bash',
  '.zsh',
  '.env.example',
  '.dockerfile',
  '.dockerignore',
  '.gitignore',
  '.editorconfig',
  '.prettierrc',
  '.eslintrc',
]);

// Directories to exclude from ingestion
export const EXCLUDE_DIRECTORIES: Set<string> = new Set([
  'node_modules',
  'dist',
  'build',
  '.git',
  '.github',
  '.vscode',
  '.idea',
  'coverage',
  '.next',
  '.nuxt',
  '__pycache__',
  '.pytest_cache',
  'venv',
  'env',
  '.venv',
  '.env',
  'vendor',
  'pkg',
  'bin',
  'obj',
  'target',
  '.gradle',
  '.mvn',
  'Pods',
  'DerivedData',
]);

// Language mapping based on file extension
export const LANGUAGE_MAP: Record<string, string> = {
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.py': 'python',
  '.md': 'markdown',
  '.json': 'json',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.toml': 'toml',
  '.txt': 'text',
  '.sh': 'shell',
  '.bash': 'shell',
  '.zsh': 'shell',
  '.env.example': 'env',
  '.dockerfile': 'dockerfile',
  '.dockerignore': 'dockerignore',
  '.gitignore': 'gitignore',
  '.editorconfig': 'editorconfig',
  '.prettierrc': 'json',
  '.eslintrc': 'json',
};

// Job statuses
export const JOB_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

// Error messages
export const ERROR_MESSAGES = {
  INVALID_REPO_URL: 'Invalid GitHub repository URL',
  REPO_NOT_FOUND: 'Repository not found or is private',
  BRANCH_NOT_FOUND: 'Branch not found',
  API_RATE_LIMIT: 'GitHub API rate limit exceeded',
  API_ERROR: 'GitHub API error',
  JOB_NOT_FOUND: 'Job not found',
  INVALID_API_KEY: 'Invalid API key',
  FILE_TOO_LARGE: 'File exceeds maximum size limit',
  TOO_MANY_FILES: 'Repository exceeds maximum file limit',
} as const;

// Job ID prefix
export const JOB_ID_PREFIX = 'gh_';

// Cache TTL in seconds
export const CACHE_TTL = {
  REPO_TREE: 3600, // 1 hour
  FILE_CONTENT: 86400, // 24 hours
  JOB_RESULT: 604800, // 7 days
} as const;

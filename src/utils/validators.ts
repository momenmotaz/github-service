import { ERROR_MESSAGES } from '../config/constants';

interface ParsedRepoUrl {
  owner: string;
  repo: string;
  isValid: boolean;
  error?: string;
}

/**
 * Validates and parses a GitHub repository URL
 * Supports formats:
 * - https://github.com/owner/repo
 * - https://github.com/owner/repo.git
 * - git@github.com:owner/repo.git
 * - owner/repo
 */
export function parseGitHubUrl(url: string): ParsedRepoUrl {
  if (!url || typeof url !== 'string') {
    return {
      owner: '',
      repo: '',
      isValid: false,
      error: ERROR_MESSAGES.INVALID_REPO_URL,
    };
  }

  let owner = '';
  let repo = '';

  // Handle simple owner/repo format
  if (/^[^/]+\/[^/]+$/.test(url)) {
    [owner, repo] = url.split('/');
  } else {
    // Handle URL formats
    const patterns = [
      // https://github.com/owner/repo
      /github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/)?$/,
      // git@github.com:owner/repo.git
      /github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/,
    ];

    let matched = false;
    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) {
        owner = match[1];
        repo = match[2];
        matched = true;
        break;
      }
    }

    if (!matched) {
      return {
        owner: '',
        repo: '',
        isValid: false,
        error: ERROR_MESSAGES.INVALID_REPO_URL,
      };
    }
  }

  // Validate extracted values
  if (!owner || !repo) {
    return {
      owner: '',
      repo: '',
      isValid: false,
      error: ERROR_MESSAGES.INVALID_REPO_URL,
    };
  }

  // Clean repo name (remove .git suffix if present)
  repo = repo.replace(/\.git$/, '');

  // Validate owner and repo names (GitHub naming rules)
  const validNamePattern = /^[a-zA-Z0-9._-]+$/;
  if (!validNamePattern.test(owner) || !validNamePattern.test(repo)) {
    return {
      owner: '',
      repo: '',
      isValid: false,
      error: ERROR_MESSAGES.INVALID_REPO_URL,
    };
  }

  return {
    owner,
    repo,
    isValid: true,
  };
}

/**
 * Validates a branch name
 */
export function validateBranchName(branch: string): boolean {
  if (!branch || typeof branch !== 'string') {
    return false;
  }

  // Basic branch name validation
  // Git branch names cannot contain .., ~, ^, :, ?, *, [, \\, spaces, or start with -
  const invalidPattern = /(\.\.|[\~^:\?\*\[\]\\]|\s|^[-])/;
  return !invalidPattern.test(branch) && branch.length <= 250;
}

/**
 * Validates API key if configured
 */
export function validateApiKey(providedKey: string, expectedKey: string): boolean {
  if (!expectedKey) {
    return true; // No API key configured, allow all requests
  }
  return providedKey === expectedKey;
}

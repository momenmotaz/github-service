# GitHub Microservice

> Production-ready GitHub repository ingestion service for RAG platforms

A standalone microservice that handles all GitHub-related operations: fetching repositories, extracting files, filtering content, and returning structured data.

## 🚀 Features

- ✅ **Async Job Processing** - Non-blocking job queue with progress tracking
- ✅ **Rate Limit Handling** - Automatic retry with exponential backoff
- ✅ **File Filtering** - Smart filtering of relevant code files
- ✅ **Language Detection** - Automatic language detection based on file extension
- ✅ **Token Estimation** - Rough token count estimation for RAG systems
- ✅ **Structured Logging** - Comprehensive logging with request tracking
- ✅ **Caching** - Redis support with in-memory fallback
- ✅ **Docker Ready** - Production-ready Docker configuration

---

## 📦 Installation

```bash
# Clone and install
cd mini-services/github-service
bun install

# Configure environment
cp .env.example .env
# Edit .env with your settings

# Start the service
bun run dev
```

---

## 🔌 API Endpoints

### Base URL
```
http://localhost:3002
```

---

### 1. Health Check

**GET** `/repos/health`

Check the service health status.

#### Request
```http
GET /repos/health HTTP/1.1
Host: localhost:3002
```

#### Response
```json
{
  "status": "healthy",
  "service": "github-microservice",
  "version": "1.0.0",
  "timestamp": "2026-03-27T05:25:04.975Z",
  "requestId": "req_7512a2d26c33",
  "queue": {
    "name": "github-ingestion",
    "isReady": true
  }
}
```

---

### 2. Ingest Repository

**POST** `/repos/ingest`

Start a new GitHub repository ingestion job.

#### Request Headers
| Header | Type | Required | Description |
|--------|------|----------|-------------|
| `Content-Type` | string | Yes | `application/json` |
| `x-api-key` | string | Conditional | API key (if configured) |

#### Request Body
```json
{
  "repo_url": "https://github.com/owner/repo",
  "branch": "main",
  "recursive": true
}
```

| Field | Type | Required | Default | Description |
|-------|------|----------|---------|-------------|
| `repo_url` | string | Yes | - | GitHub repository URL (supports multiple formats) |
| `branch` | string | No | `main` | Branch name to ingest |
| `recursive` | boolean | No | `true` | Fetch files recursively |

#### Supported URL Formats
```
https://github.com/owner/repo
https://github.com/owner/repo.git
git@github.com:owner/repo.git
owner/repo
```

#### Response (202 Accepted)
```json
{
  "job_id": "gh_4f375e7caf4e",
  "status": "started",
  "repo": "owner/repo",
  "branch": "main",
  "requestId": "req_a1d45898bb2e",
  "timestamp": "2026-03-27T05:25:04.994Z"
}
```

#### Error Responses

**400 Bad Request** - Invalid repository URL
```json
{
  "error": {
    "code": "INVALID_REPO_URL",
    "message": "Invalid GitHub repository URL",
    "requestId": "req_xxx",
    "timestamp": "2026-03-27T05:25:04.994Z"
  }
}
```

**401 Unauthorized** - Invalid API key
```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid API key",
    "requestId": "req_xxx",
    "timestamp": "2026-03-27T05:25:04.994Z"
  }
}
```

---

### 3. Get Job Status

**GET** `/repos/status/:job_id`

Get the current status and progress of an ingestion job.

#### Request
```http
GET /repos/status/gh_4f375e7caf4e HTTP/1.1
Host: localhost:3002
```

#### Path Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| `job_id` | string | Job ID returned from ingest endpoint |

#### Response
```json
{
  "job_id": "gh_4f375e7caf4e",
  "status": "processing",
  "progress": 56,
  "files_processed": 50,
  "stage": "processing_files",
  "requestId": "req_xxx",
  "timestamp": "2026-03-27T05:25:10.994Z"
}
```

#### Job Status Values
| Status | Description |
|--------|-------------|
| `pending` | Job is waiting to be processed |
| `processing` | Job is currently being processed |
| `completed` | Job finished successfully |
| `failed` | Job failed with an error |

#### Progress Stages
| Stage | Description | Progress |
|-------|-------------|----------|
| `checking_access` | Verifying repository access | 5% |
| `fetching_tree` | Getting repository file tree | 10% |
| `filtering_files` | Filtering relevant files | 15% |
| `fetching_content` | Downloading file contents | 20-95% |
| `processing_files` | Processing and transforming | 20-95% |

---

### 4. Get Job Result

**GET** `/repos/result/:job_id`

Get the complete result of a finished ingestion job.

#### Request
```http
GET /repos/result/gh_4f375e7caf4e HTTP/1.1
Host: localhost:3002
```

#### Path Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| `job_id` | string | Job ID returned from ingest endpoint |

#### Response (200 OK)
```json
{
  "repo": "owner/repo",
  "branch": "main",
  "files": [
    {
      "path": "src/app.ts",
      "language": "typescript",
      "size": 1024,
      "content": "// file content here...",
      "tokensEstimate": 256
    }
  ],
  "totalFiles": 100,
  "processedFiles": 100,
  "skippedFiles": 0,
  "totalSize": 357082,
  "completedAt": "2026-03-27T05:25:13.160Z",
  "requestId": "req_xxx",
  "cached": true
}
```

#### File Object Schema
| Field | Type | Description |
|-------|------|-------------|
| `path` | string | File path relative to repository root |
| `language` | string | Detected programming language |
| `size` | number | File size in bytes |
| `content` | string | File content (UTF-8) |
| `tokensEstimate` | number | Estimated token count (chars / 4) |

#### Error Responses

**400 Bad Request** - Job not complete
```json
{
  "error": {
    "code": "JOB_NOT_COMPLETE",
    "message": "Job not yet completed",
    "status": "processing",
    "progress": 45,
    "requestId": "req_xxx",
    "timestamp": "2026-03-27T05:25:04.994Z"
  }
}
```

**404 Not Found** - Job not found
```json
{
  "error": {
    "code": "JOB_NOT_FOUND",
    "message": "Job not found",
    "requestId": "req_xxx",
    "timestamp": "2026-03-27T05:25:04.994Z"
  }
}
```

---

## 🔧 Configuration

### Environment Variables

```bash
# Server Configuration
PORT=3002                          # Server port
NODE_ENV=development               # Environment (development/production)

# Redis Configuration
REDIS_HOST=localhost               # Redis host
REDIS_PORT=6379                    # Redis port
REDIS_PASSWORD=                    # Redis password (optional)

# GitHub API Configuration
GITHUB_TOKEN=ghp_xxx               # GitHub Personal Access Token (recommended)
GITHUB_API_BASE_URL=https://api.github.com
GITHUB_API_TIMEOUT=30000           # API timeout in ms

# Job Queue Configuration
QUEUE_NAME=github-ingestion        # Queue name
MAX_CONCURRENT_JOBS=3              # Max parallel jobs
MAX_FILE_FETCH_CONCURRENCY=5       # Max parallel file fetches

# Rate Limiting
GITHUB_RATE_LIMIT_RETRIES=3        # Retry attempts on rate limit
GITHUB_RATE_LIMIT_DELAY=1000       # Base delay for retries (ms)

# File Processing
MAX_FILES=1000                     # Maximum files per job
MAX_FILE_SIZE_KB=200               # Maximum file size in KB

# API Security
API_KEY=                           # Optional API key for protection

# Logging
LOG_LEVEL=info                     # Log level (trace/debug/info/warn/error)
```

### GitHub Token

Without a GitHub token, the API is limited to **60 requests/hour**. With a token, it increases to **5,000 requests/hour**.

**Create a token:**
1. Go to https://github.com/settings/tokens
2. Click "Generate new token (classic)"
3. Select `public_repo` scope
4. Copy and add to `.env`

---

## 📁 Supported File Types

### Included Extensions
| Category | Extensions |
|----------|------------|
| JavaScript | `.js`, `.jsx` |
| TypeScript | `.ts`, `.tsx` |
| Python | `.py` |
| Documentation | `.md`, `.txt` |
| Config | `.json`, `.yaml`, `.yml`, `.toml` |
| Shell | `.sh`, `.bash`, `.zsh` |
| Other | `.gitignore`, `.dockerfile`, `.env.example` |

### Excluded Directories
```
node_modules, dist, build, .git, .github, .vscode, .idea,
coverage, .next, .nuxt, __pycache__, .pytest_cache, venv,
env, .venv, vendor, pkg, bin, obj, target, .gradle, .mvn
```

---

## 🐳 Docker

### Build and Run

```bash
# Build image
docker build -t github-microservice .

# Run container
docker run -p 3002:3002 \
  -e GITHUB_TOKEN=ghp_xxx \
  github-microservice
```

### Docker Compose

```bash
# Start with Redis
docker-compose up -d

# View logs
docker-compose logs -f github-service

# Stop
docker-compose down
```

---

## 📊 Structured Logs

### Log Events

| Event | Description | Fields |
|-------|-------------|--------|
| `api_request` | Incoming request | `requestId`, `method`, `url`, `ip`, `userAgent` |
| `api_response` | Response sent | `requestId`, `statusCode`, `duration` |
| `api_error` | Request error | `requestId`, `statusCode`, `error`, `duration` |
| `job_start` | Job started | `jobId`, `repo`, `branch` |
| `job_progress` | Job progress | `jobId`, `stage`, `current`, `total`, `percentage` |
| `job_complete` | Job completed | `jobId`, `filesProcessed`, `totalSize`, `totalDuration` |
| `job_failed` | Job failed | `jobId`, `error`, `totalDuration` |

### Sample Log Output

```
INFO [2026-03-27T05:25:04.993Z]: Incoming request: POST /repos/ingest
    event: "api_request"
    requestId: "req_a1d45898bb2e"
    method: "POST"
    url: "/repos/ingest"
    ip: "::1"
    userAgent: "curl/8.14.1"

INFO [2026-03-27T05:25:13.160Z]: Job completed successfully
    event: "job_complete"
    jobId: "gh_4f375e7caf4e"
    repo: "owner/repo"
    branch: "main"
    status: "completed"
    filesProcessed: 100
    totalSize: 357082
    totalDuration: 8164
```

---

## 🔒 Error Handling

### Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `INVALID_REPO_URL` | 400 | Repository URL format is invalid |
| `INVALID_BRANCH` | 400 | Branch name is invalid |
| `INVALID_JOB_ID` | 400 | Job ID format is invalid |
| `UNAUTHORIZED` | 401 | Invalid or missing API key |
| `FORBIDDEN` | 403 | Repository is private or inaccessible |
| `NOT_FOUND` | 404 | Resource not found |
| `JOB_NOT_FOUND` | 404 | Job ID does not exist |
| `JOB_NOT_COMPLETE` | 400 | Job is still processing |
| `JOB_FAILED` | 400 | Job execution failed |
| `RATE_LIMITED` | 429 | GitHub API rate limit exceeded |
| `INTERNAL_ERROR` | 500 | Internal server error |

---

## 📝 Usage Examples

### cURL

```bash
# Health check
curl http://localhost:3002/repos/health

# Start ingestion
curl -X POST http://localhost:3002/repos/ingest \
  -H "Content-Type: application/json" \
  -d '{"repo_url": "https://github.com/facebook/react", "branch": "main"}'

# Check status
curl http://localhost:3002/repos/status/gh_xxxxx

# Get result
curl http://localhost:3002/repos/result/gh_xxxxx
```

### JavaScript/TypeScript

```typescript
async function ingestRepository(repoUrl: string, branch: string = 'main') {
  // Start job
  const startResponse = await fetch('http://localhost:3002/repos/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repo_url: repoUrl, branch }),
  });
  
  const { job_id } = await startResponse.json();
  
  // Poll for completion
  while (true) {
    const statusResponse = await fetch(`http://localhost:3002/repos/status/${job_id}`);
    const { status, progress } = await statusResponse.json();
    
    console.log(`Progress: ${progress}%`);
    
    if (status === 'completed') break;
    if (status === 'failed') throw new Error('Job failed');
    
    await new Promise(r => setTimeout(r, 2000));
  }
  
  // Get result
  const resultResponse = await fetch(`http://localhost:3002/repos/result/${job_id}`);
  return resultResponse.json();
}
```

### Python

```python
import requests
import time

def ingest_repository(repo_url: str, branch: str = 'main'):
    # Start job
    response = requests.post(
        'http://localhost:3002/repos/ingest',
        json={'repo_url': repo_url, 'branch': branch}
    )
    job_id = response.json()['job_id']
    
    # Poll for completion
    while True:
        status = requests.get(f'http://localhost:3002/repos/status/{job_id}').json()
        print(f"Progress: {status['progress']}%")
        
        if status['status'] == 'completed':
            break
        if status['status'] == 'failed':
            raise Exception('Job failed')
        
        time.sleep(2)
    
    # Get result
    return requests.get(f'http://localhost:3002/repos/result/{job_id}').json()
```

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        API Layer                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │
│  │  Express.js │  │  Middleware │  │ Controllers │         │
│  └─────────────┘  └─────────────┘  └─────────────┘         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                       Queue Layer                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │
│  │   BullMQ    │  │   Worker    │  │    Cache    │         │
│  │    Queue    │  │  Processor  │  │   (Redis)   │         │
│  └─────────────┘  └─────────────┘  └─────────────┘         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      Service Layer                           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │
│  │   GitHub    │  │   File      │  │   Token     │         │
│  │    API      │  │  Processor  │  │  Estimator  │         │
│  └─────────────┘  └─────────────┘  └─────────────┘         │
└─────────────────────────────────────────────────────────────┘
```

---

## 📄 License

MIT License - See LICENSE file for details.

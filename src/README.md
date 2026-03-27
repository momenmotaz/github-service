# GitHub Microservice for RAG Platform

## 📋 Overview

This microservice handles GitHub repository ingestion for a RAG (Retrieval-Augmented Generation) platform. It fetches repository files, filters them by language and type, and returns structured data ready for embedding.

## 🔧 Prerequisites

Before running this service, make sure you have the following installed:

### Required
- **Node.js** >= 18.x or **Bun** >= 1.0.x
- **npm** or **bun** package manager

### Optional (Recommended for Production)
- **Redis** >= 6.x (for persistent job queue)
- **Docker** & **Docker Compose** (for containerized deployment)

### GitHub Token (Required)
You need a GitHub Personal Access Token to avoid API rate limits.

1. Go to [GitHub Settings > Developer settings > Personal access tokens](https://github.com/settings/tokens)
2. Click "Generate new token (classic)"
3. Select scopes: `public_repo` (for public repos) or `repo` (for private repos)
4. Copy the generated token

## 🚀 Quick Start

### Option 1: Using Bun (Recommended)

```bash
# 1. Extract the zip file
unzip github-service.zip
cd github-service

# 2. Install dependencies
bun install

# 3. Create .env file from example
cp .env.example .env

# 4. Edit .env and add your GitHub token
# GITHUB_TOKEN=your_github_token_here

# 5. Start the service
bun run dev
```

### Option 2: Using npm/Node.js

```bash
# 1. Extract the zip file
unzip github-service.zip
cd github-service

# 2. Install dependencies
npm install

# 3. Create .env file from example
cp .env.example .env

# 4. Edit .env and add your GitHub token
# GITHUB_TOKEN=your_github_token_here

# 5. Start the service
npm run dev
```

### Option 3: Using Docker

```bash
# 1. Extract the zip file
unzip github-service.zip
cd github-service

# 2. Create .env file
cp .env.example .env

# 3. Edit .env and add your GitHub token
# GITHUB_TOKEN=your_github_token_here

# 4. Build and run with Docker Compose
docker-compose up -d

# Or build and run manually
docker build -t github-service .
docker run -p 3002:3002 --env-file .env github-service
```

## ⚙️ Environment Variables

Create a `.env` file in the root directory with the following variables:

```env
# Server Configuration
PORT=3002
NODE_ENV=development

# GitHub API
GITHUB_TOKEN=your_github_token_here

# Redis (Optional - falls back to in-memory if not available)
REDIS_URL=redis://localhost:6379

# Logging
LOG_LEVEL=info
```

## 📡 API Endpoints

Once the service is running, it will be available at: `http://localhost:3002`

### 1. Health Check

```http
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "uptime": 3600
}
```

### 2. Ingest Repository

```http
POST /api/repos/ingest
Content-Type: application/json

{
  "repo_url": "https://github.com/owner/repo",
  "branch": "main",
  "options": {
    "max_files": 500,
    "max_file_size": 1048576,
    "include_languages": ["typescript", "javascript", "python"],
    "exclude_patterns": ["test/", "spec/", "__tests__/"]
  }
}
```

**Response:**
```json
{
  "job_id": "abc123-def456-ghi789",
  "status": "pending",
  "message": "Repository ingestion job created successfully"
}
```

### 3. Check Job Status

```http
GET /api/repos/status/:job_id
```

**Response:**
```json
{
  "job_id": "abc123-def456-ghi789",
  "status": "processing",
  "progress": {
    "total": 100,
    "processed": 45,
    "percentage": 45
  },
  "created_at": "2024-01-15T10:30:00.000Z",
  "updated_at": "2024-01-15T10:31:00.000Z"
}
```

### 4. Get Job Result

```http
GET /api/repos/result/:job_id
```

**Response:**
```json
{
  "job_id": "abc123-def456-ghi789",
  "status": "completed",
  "result": {
    "repository": {
      "owner": "owner",
      "name": "repo",
      "branch": "main",
      "url": "https://github.com/owner/repo"
    },
    "files": [
      {
        "path": "src/index.ts",
        "content": "...",
        "language": "typescript",
        "size": 1234,
        "sha": "abc123"
      }
    ],
    "summary": {
      "total_files": 100,
      "total_size": 500000,
      "total_tokens": 125000,
      "languages": {
        "typescript": 60,
        "javascript": 30,
        "json": 10
      }
    }
  },
  "created_at": "2024-01-15T10:30:00.000Z",
  "completed_at": "2024-01-15T10:35:00.000Z"
}
```

## 📚 Swagger Documentation

Access the interactive API documentation at:

```
http://localhost:3002/api/docs
```

This provides:
- Full API reference
- Try-it-out functionality
- Request/response schemas
- Error codes documentation

## 🧪 Testing the Service

### Using cURL

```bash
# Health check
curl http://localhost:3002/health

# Ingest a repository
curl -X POST http://localhost:3002/api/repos/ingest \
  -H "Content-Type: application/json" \
  -d '{"repo_url": "https://github.com/virattt/dexter"}'

# Check status (replace JOB_ID with actual job_id)
curl http://localhost:3002/api/repos/status/JOB_ID

# Get result (replace JOB_ID with actual job_id)
curl http://localhost:3002/api/repos/result/JOB_ID
```

### Using the Swagger UI

1. Open `http://localhost:3002/api/docs` in your browser
2. Click on any endpoint to expand
3. Click "Try it out"
4. Fill in the required parameters
5. Click "Execute" to send the request

## 🏗️ Project Structure

```
github-service/
├── src/
│   ├── controllers/
│   │   ├── repo.controller.ts    # REST API endpoints
│   │   ├── docs.controller.ts    # Swagger documentation
│   │   └── middleware.ts         # Request logging & error handling
│   ├── services/
│   │   └── github.ts             # GitHub API integration
│   ├── workers/
│   │   └── ingestion.worker.ts   # Background job processing
│   ├── queue/
│   │   ├── index.ts              # Job queue management
│   │   └── redis.ts              # Redis/in-memory storage
│   ├── utils/
│   │   ├── logger.ts             # Structured logging (Pino)
│   │   ├── validators.ts         # Input validation
│   │   └── helpers.ts            # Utility functions
│   ├── config/
│   │   ├── index.ts              # Configuration management
│   │   └── constants.ts          # App constants
│   └── index.ts                  # Application entry point
├── Dockerfile                    # Docker image definition
├── docker-compose.yml            # Docker Compose configuration
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript configuration
├── .env                          # Environment variables (create from .env.example)
├── .env.example                  # Environment variables template
└── README.md                     # This file
```

## 📊 Features

- ✅ **Async Processing** - Jobs processed in background with queue
- ✅ **Rate Limit Handling** - Automatic retry with backoff for GitHub API
- ✅ **File Filtering** - Smart filtering by language, size, and patterns
- ✅ **Token Estimation** - Estimates tokens for RAG pipelines
- ✅ **Structured Logging** - Request tracking with Pino logger
- ✅ **Swagger Documentation** - Interactive API docs
- ✅ **Docker Support** - Ready for containerized deployment
- ✅ **Redis Support** - Optional persistent queue (falls back to in-memory)
- ✅ **Concurrency Control** - Limits parallel API requests

## 🔍 Supported Languages

The service filters and processes files with the following extensions:

| Language | Extensions |
|----------|------------|
| TypeScript | .ts, .tsx |
| JavaScript | .js, .jsx |
| Python | .py |
| Markdown | .md |
| JSON | .json |
| YAML | .yaml, .yml |
| Go | .go |
| Rust | .rs |
| Java | .java |
| C/C++ | .c, .cpp, .h |

## ⚠️ Error Handling

The service returns structured error responses:

```json
{
  "error": {
    "code": "REPO_NOT_FOUND",
    "message": "Repository not found or access denied",
    "details": "The repository owner/repo does not exist or is private"
  },
  "request_id": "abc123"
}
```

### Common Error Codes

| Code | Description |
|------|-------------|
| `INVALID_REPO_URL` | Repository URL is malformed |
| `REPO_NOT_FOUND` | Repository does not exist or is private |
| `RATE_LIMIT_EXCEEDED` | GitHub API rate limit reached |
| `JOB_NOT_FOUND` | Job ID does not exist |
| `JOB_STILL_PROCESSING` | Job is not completed yet |

## 📝 Logs

The service uses structured logging with Pino. Each log entry includes:

- `timestamp` - ISO 8601 timestamp
- `request_id` - Unique request identifier
- `event` - Event type (api_request, job_start, job_progress, etc.)
- `level` - Log level (info, warn, error)
- `message` - Human-readable message
- Additional context data

Example log:
```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "request_id": "abc123",
  "event": "job_progress",
  "level": "info",
  "message": "Processing files",
  "job_id": "xyz789",
  "progress": {
    "total": 100,
    "processed": 50
  }
}
```

## 🚦 Rate Limits

### GitHub API Limits

| Authentication | Requests/Hour |
|----------------|---------------|
| Without Token | 60 |
| With Token | 5,000 |

**Always use a GitHub token for production!**

## 🔒 Security Notes

1. **Never commit `.env` file** - Use `.env.example` as template
2. **Protect your GitHub token** - Treat it like a password
3. **Use HTTPS in production** - Configure reverse proxy
4. **Limit access** - Use firewall rules in production

## 📞 Support

For issues or questions:
1. Check the Swagger docs at `/api/docs`
2. Review the logs for error details
3. Verify your GitHub token has correct permissions

## 📄 License

MIT License - See LICENSE file for details.

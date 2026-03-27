# GitHub Microservice Walkthrough

The GitHub Microservice has been successfully set up, adapted for Node.js, and verified.

## 🛠️ Setup & Adaptation
- **Runtime**: Adapted from Bun to Node.js using `tsx`.
- **Dependencies**: Installed via `npm install`.
- **Fallback Mechanism**: Verified that the service correctly falls back to in-memory caching and job queuing when Redis is not available.

## 🔍 Verification Results

### 1. Health Check
The service is running and healthy on port `3002`.

```json
{
  "status": "healthy",
  "service": "github-microservice",
  "version": "1.0.0",
  "queue": {
    "name": "github-ingestion",
    "isReady": true
  }
}
```

### 2. Repository Ingestion Test
Successfully ingested the `virattt/dexter` repository.

**Job ID**: `gh_2f08cf5fe385`
**Status**: `completed`
**Files Processed**: 10
**Total Size**: 357,082 bytes

#### Sample File Result (Partial)
```json
{
  "path": "src/providers.ts",
  "language": "typescript",
  "size": 2487,
  "tokensEstimate": 622
}
```

## 📡 API Request Options

### Ingest Repository (`POST /repos/ingest`)
The endpoint accepts a JSON body with the following fields:

| Field | Type | Required | Default | Description |
|-------|------|----------|---------|-------------|
| `repo_url` | String | Yes | - | Full GitHub URL or `owner/repo` format |
| `branch` | String | No | `main` | Target branch for ingestion |
| `recursive` | Boolean | No | `true` | Fetch all nested files recursively |

#### Example Request
```json
{
  "repo_url": "https://github.com/owner/repo",
  "branch": "main",
  "recursive": true
}
```

## ⚙️ Advanced Configuration (Global)
These options are currently controlled via the [.env](file:///g:/momen%20fci%204/github-service/.env) file for the entire service:

| Variable | Default | Description |
|----------|---------|-------------|
| `MAX_FILES` | `1000` | Maximum number of files to process per job |
| `MAX_FILE_SIZE_KB` | `200` | Maximum size per file in KB |
| `MAX_CONCURRENT_JOBS` | `3` | Parallel ingestion jobs limit |
| `API_KEY` | - | Optional. If set, require `x-api-key` header |

## 🚀 How to Run
To start the service in development mode:
```bash
npm run dev
```

The service will be available at `http://localhost:3002`.
Interactive API documentation can be found at `http://localhost:3002/api/docs`.

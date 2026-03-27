import { Router, Request, Response } from 'express';

const router = Router();

// OpenAPI Specification
const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'GitHub Microservice API',
    description: 'Production-ready GitHub repository ingestion service for RAG platforms. This service handles fetching GitHub repositories, extracting files, filtering content, and returning structured data.',
    version: '1.0.0',
    contact: {
      name: 'API Support',
    },
    license: {
      name: 'MIT',
    },
  },
  servers: [
    {
      url: 'http://localhost:3002',
      description: 'Development server',
    },
  ],
  tags: [
    {
      name: 'Health',
      description: 'Health check endpoints',
    },
    {
      name: 'Repository',
      description: 'Repository ingestion operations',
    },
    {
      name: 'Job',
      description: 'Job status and result operations',
    },
  ],
  paths: {
    '/repos/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        description: 'Check the service health status and queue readiness.',
        operationId: 'healthCheck',
        responses: {
          '200': {
            description: 'Service is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'healthy',
                    },
                    service: {
                      type: 'string',
                      example: 'github-microservice',
                    },
                    version: {
                      type: 'string',
                      example: '1.0.0',
                    },
                    timestamp: {
                      type: 'string',
                      format: 'date-time',
                      example: '2026-03-27T05:25:04.975Z',
                    },
                    requestId: {
                      type: 'string',
                      example: 'req_7512a2d26c33',
                    },
                    queue: {
                      type: 'object',
                      properties: {
                        name: {
                          type: 'string',
                          example: 'github-ingestion',
                        },
                        isReady: {
                          type: 'boolean',
                          example: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/repos/ingest': {
      post: {
        tags: ['Repository'],
        summary: 'Ingest repository',
        description: 'Start a new GitHub repository ingestion job. The job runs asynchronously and can be tracked using the job_id returned in the response.',
        operationId: 'ingestRepository',
        security: [
          {
            ApiKeyAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['repo_url'],
                properties: {
                  repo_url: {
                    type: 'string',
                    description: 'GitHub repository URL. Supports multiple formats: https://github.com/owner/repo, https://github.com/owner/repo.git, git@github.com:owner/repo.git, or owner/repo',
                    example: 'https://github.com/facebook/react',
                  },
                  branch: {
                    type: 'string',
                    description: 'Branch name to ingest',
                    default: 'main',
                    example: 'main',
                  },
                  recursive: {
                    type: 'boolean',
                    description: 'Fetch files recursively',
                    default: true,
                    example: true,
                  },
                },
              },
              examples: {
                standard: {
                  summary: 'Standard GitHub URL',
                  value: {
                    repo_url: 'https://github.com/facebook/react',
                    branch: 'main',
                    recursive: true,
                  },
                },
                short: {
                  summary: 'Short format',
                  value: {
                    repo_url: 'facebook/react',
                    branch: 'main',
                  },
                },
                specificBranch: {
                  summary: 'Specific branch',
                  value: {
                    repo_url: 'https://github.com/expressjs/express',
                    branch: '4.x',
                  },
                },
              },
            },
          },
        },
        responses: {
          '202': {
            description: 'Job started successfully',
            headers: {
              'X-Request-ID': {
                description: 'Unique request identifier for tracking',
                schema: {
                  type: 'string',
                },
              },
            },
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    job_id: {
                      type: 'string',
                      description: 'Unique job identifier',
                      example: 'gh_4f375e7caf4e',
                    },
                    status: {
                      type: 'string',
                      enum: ['started'],
                      example: 'started',
                    },
                    repo: {
                      type: 'string',
                      example: 'facebook/react',
                    },
                    branch: {
                      type: 'string',
                      example: 'main',
                    },
                    requestId: {
                      type: 'string',
                      example: 'req_a1d45898bb2e',
                    },
                    timestamp: {
                      type: 'string',
                      format: 'date-time',
                      example: '2026-03-27T05:25:04.994Z',
                    },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Invalid request',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Error',
                },
                example: {
                  error: {
                    code: 'INVALID_REPO_URL',
                    message: 'Invalid GitHub repository URL',
                    requestId: 'req_xxx',
                    timestamp: '2026-03-27T05:25:04.994Z',
                  },
                },
              },
            },
          },
          '401': {
            description: 'Unauthorized',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Error',
                },
                example: {
                  error: {
                    code: 'UNAUTHORIZED',
                    message: 'Invalid API key',
                    requestId: 'req_xxx',
                    timestamp: '2026-03-27T05:25:04.994Z',
                  },
                },
              },
            },
          },
        },
      },
    },
    '/repos/status/{job_id}': {
      get: {
        tags: ['Job'],
        summary: 'Get job status',
        description: 'Get the current status and progress of an ingestion job.',
        operationId: 'getJobStatus',
        parameters: [
          {
            name: 'job_id',
            in: 'path',
            required: true,
            description: 'Job ID returned from the ingest endpoint',
            schema: {
              type: 'string',
            },
            example: 'gh_4f375e7caf4e',
          },
        ],
        responses: {
          '200': {
            description: 'Job status retrieved',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    job_id: {
                      type: 'string',
                      example: 'gh_4f375e7caf4e',
                    },
                    status: {
                      type: 'string',
                      enum: ['pending', 'processing', 'completed', 'failed'],
                      example: 'processing',
                    },
                    progress: {
                      type: 'integer',
                      minimum: 0,
                      maximum: 100,
                      example: 56,
                    },
                    files_processed: {
                      type: 'integer',
                      example: 50,
                    },
                    stage: {
                      type: 'string',
                      description: 'Current processing stage',
                      enum: ['checking_access', 'fetching_tree', 'filtering_files', 'fetching_content', 'processing_files'],
                      example: 'processing_files',
                    },
                    requestId: {
                      type: 'string',
                      example: 'req_xxx',
                    },
                    timestamp: {
                      type: 'string',
                      format: 'date-time',
                    },
                  },
                },
              },
            },
          },
          '404': {
            description: 'Job not found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Error',
                },
              },
            },
          },
        },
      },
    },
    '/repos/result/{job_id}': {
      get: {
        tags: ['Job'],
        summary: 'Get job result',
        description: 'Get the complete result of a finished ingestion job. Only available when job status is "completed".',
        operationId: 'getJobResult',
        parameters: [
          {
            name: 'job_id',
            in: 'path',
            required: true,
            description: 'Job ID returned from the ingest endpoint',
            schema: {
              type: 'string',
            },
            example: 'gh_4f375e7caf4e',
          },
        ],
        responses: {
          '200': {
            description: 'Job result retrieved',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    repo: {
                      type: 'string',
                      example: 'facebook/react',
                    },
                    branch: {
                      type: 'string',
                      example: 'main',
                    },
                    files: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/ProcessedFile',
                      },
                    },
                    totalFiles: {
                      type: 'integer',
                      example: 100,
                    },
                    processedFiles: {
                      type: 'integer',
                      example: 100,
                    },
                    skippedFiles: {
                      type: 'integer',
                      example: 0,
                    },
                    totalSize: {
                      type: 'integer',
                      description: 'Total file size in bytes',
                      example: 357082,
                    },
                    completedAt: {
                      type: 'string',
                      format: 'date-time',
                    },
                    requestId: {
                      type: 'string',
                    },
                    cached: {
                      type: 'boolean',
                      description: 'Whether the result was retrieved from cache',
                    },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Job not complete',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Error',
                },
                example: {
                  error: {
                    code: 'JOB_NOT_COMPLETE',
                    message: 'Job not yet completed',
                    status: 'processing',
                    progress: 45,
                    requestId: 'req_xxx',
                    timestamp: '2026-03-27T05:25:04.994Z',
                  },
                },
              },
            },
          },
          '404': {
            description: 'Job not found',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Error',
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description: 'API key for authentication (optional, only if configured)',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: {
                type: 'string',
                description: 'Error code',
                example: 'INVALID_REPO_URL',
              },
              message: {
                type: 'string',
                description: 'Error message',
                example: 'Invalid GitHub repository URL',
              },
              requestId: {
                type: 'string',
                description: 'Request identifier for tracking',
                example: 'req_xxx',
              },
              timestamp: {
                type: 'string',
                format: 'date-time',
              },
            },
          },
        },
      },
      ProcessedFile: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'File path relative to repository root',
            example: 'src/app.ts',
          },
          language: {
            type: 'string',
            description: 'Detected programming language',
            enum: ['javascript', 'typescript', 'python', 'markdown', 'json', 'yaml', 'shell', 'text', 'unknown'],
            example: 'typescript',
          },
          size: {
            type: 'integer',
            description: 'File size in bytes',
            example: 1024,
          },
          content: {
            type: 'string',
            description: 'File content (UTF-8 encoded)',
            example: '// File content here...',
          },
          tokensEstimate: {
            type: 'integer',
            description: 'Estimated token count (chars / 4)',
            example: 256,
          },
        },
      },
    },
  },
};

// Serve OpenAPI spec as JSON
router.get('/openapi.json', (_req: Request, res: Response) => {
  res.json(openApiSpec);
});

// Serve Swagger UI HTML
router.get('/docs', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/html');
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GitHub Microservice API Documentation</title>
  <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
  <style>
    html { box-sizing: border-box; overflow: -moz-scrollbars-vertical; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin:0; background: #fafafa; }
    .swagger-ui .topbar { display: none; }
    .swagger-ui .info .title { font-size: 2em; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function() {
      const ui = SwaggerUIBundle({
        url: '/api/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        plugins: [
          SwaggerUIBundle.plugins.DownloadUrl
        ],
        layout: "StandaloneLayout",
        defaultModelsExpandDepth: 1,
        defaultModelExpandDepth: 1,
        tryItOutEnabled: true,
        requestSnippetsEnabled: true,
        persistAuthorization: true,
        displayRequestDuration: true,
        filter: true
      });
      window.ui = ui;
    };
  </script>
</body>
</html>
  `);
});

// Redirect /api to /api/docs
router.get('/', (req, res) => {
  res.redirect('/api/docs');
});

export default router;

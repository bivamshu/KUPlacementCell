import express, { Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { config } from './config/config';
import { env } from './config/env';
import { verifyDatabaseConnection } from './config/supabase';
import { corsMiddleware } from './middleware/cors';
import { errorHandler } from './middleware/errorHandler';
import { requestId, requestLogger } from './middleware/logger';
import { notFound } from './middleware/notFound';
import { apiRateLimiter } from './middleware/rateLimiter';
import { securityMiddleware } from './middleware/security';
import { swaggerSpec } from './config/swagger';
import apiV1Router from './routes';
import { errorResponse, successResponse } from './utils/apiResponse';
import { httpMetrics } from './observability/metrics';
import { logger } from './utils/logger';

const app = express();

// Must match the number of proxies in front of the API, or rate limits see the wrong IP.
app.set('trust proxy', config.trustProxy);

app.use(requestId);
app.use(httpMetrics);

// Set secure HTTP headers before handling requests
app.use(securityMiddleware);

// Log incoming requests, including ones rejected by CORS or body parsing
app.use(requestLogger);

// Allow the configured frontend origins and reject other browser origins
app.use(corsMiddleware);

// Standard parsed body middleware so Express handles JSON payloads natively
app.use(express.json({ limit: '100kb' }));

app.get('/', (req: Request, res: Response) => {
  res.status(200).json(successResponse({ name: 'KUPC API' }, 'Welcome to KUPC'));
});

// Liveness: the process is up
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json(
    successResponse(
      {
        status: 'healthy',
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
      },
      'KUPC API is healthy'
    )
  );
});

// Readiness: the database answers too. Point uptime monitoring here.
app.get('/ready', async (req: Request, res: Response) => {
  try {
    await verifyDatabaseConnection();
    res.status(200).json(successResponse({ status: 'ready' }, 'KUPC API is ready'));
  } catch (error) {
    logger.error('Readiness check failed', error);
    res.status(503).json(errorResponse('Database is unavailable', { code: 'NOT_READY', statusCode: 503 }));
  }
});

// Versioned API routes
app.use('/api/v1', apiRateLimiter, apiV1Router);

if (env.NODE_ENV !== 'production' || env.API_DOCS_ENABLED) {
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// Convert unmatched routes into a controlled 404 error
app.use(notFound);

// Global error middleware must be registered after all routes
app.use(errorHandler);

export default app;

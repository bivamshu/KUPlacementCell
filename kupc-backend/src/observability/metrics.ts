import http from 'http';
import type { RequestHandler } from 'express';
import { collectDefaultMetrics, Counter, Gauge, Histogram, register } from 'prom-client';
import { logger } from '../utils/logger';

const API_PREFIX = '/api/v1/';

const httpDuration = new Histogram({
  name: 'kupc_http_request_duration_seconds',
  help: 'API response time',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]
});

export const resumeJobs = new Counter({
  name: 'kupc_resume_jobs_total',
  help: 'Resume analysis jobs by final result',
  labelNames: ['result'] as const
});

export const resumeJobDuration = new Histogram({
  name: 'kupc_resume_job_duration_seconds',
  help: 'Time to run one attempt of a resume analysis job',
  buckets: [1, 2.5, 5, 10, 20, 40, 60, 120]
});

/** The route pattern, never the real URL: one time series per user id would overwhelm Prometheus. */
function routeLabel(originalUrl: string, pattern: unknown): string {
  if (typeof pattern !== 'string') return 'unmatched';
  const moduleName = originalUrl.slice(API_PREFIX.length).split(/[/?]/)[0];
  return `/${moduleName}${pattern === '/' ? '' : pattern}`;
}

export const httpMetrics: RequestHandler = (req, res, next) => {
  if (!req.originalUrl.startsWith(API_PREFIX)) return next();
  const stop = httpDuration.startTimer({ method: req.method });
  res.on('finish', () => stop({ route: routeLabel(req.originalUrl, req.route?.path), status: res.statusCode }));
  next();
};

export function trackQueue(getCounts: () => Promise<Record<string, number>>): void {
  new Gauge({
    name: 'kupc_resume_queue_jobs',
    help: 'Resume analysis jobs in the queue by state',
    labelNames: ['state'] as const,
    async collect() {
      for (const [state, count] of Object.entries(await getCounts())) this.set({ state }, count);
    }
  });
}

/** Separate port, never published by Compose or forwarded by Caddy, so metrics stay private. */
export function startMetricsServer(port: number, isHealthy: () => Promise<boolean> = async () => true): http.Server {
  collectDefaultMetrics();
  const server = http.createServer(async (req, res) => {
    try {
      if (req.url === '/metrics') {
        const body = await register.metrics();
        res.writeHead(200, { 'Content-Type': register.contentType }).end(body);
      } else if (req.url === '/health') {
        res.writeHead((await isHealthy()) ? 200 : 503).end();
      } else {
        res.writeHead(404).end();
      }
    } catch (error) {
      logger.error('Metrics request failed', error);
      res.writeHead(503).end();
    }
  });
  server.listen(port, () => logger.info('Metrics listening', { port }));
  return server;
}

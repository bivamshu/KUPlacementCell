import app from './app';
import { config } from './config/config';
import { env } from './config/env';
import { verifySupabaseConnection } from './config/supabase';
import { closeRateLimiterRedis } from './middleware/rateLimiter';
import { closeResumeAnalysisQueue } from './queues/resumeAnalysis.queue';
import { startMetricsServer } from './observability/metrics';
import { logger } from './utils/logger';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function bootstrap(): Promise<void> {
  await verifySupabaseConnection();
  logger.info('Supabase connection verified');

  const server = app.listen(config.port, () => {
    logger.info('KUPC API listening', { port: config.port, env: config.env });
  });

  if (env.METRICS_PORT) startMetricsServer(env.METRICS_PORT);

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Shutting down', { signal });
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();

    // Finish in-flight requests, then release Redis.
    server.close(() => {
      void Promise.allSettled([closeResumeAnalysisQueue(), closeRateLimiterRedis()]).then(() => process.exit(0));
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((error) => {
  logger.error('Failed to start KUPC server', error);
  process.exit(1);
});

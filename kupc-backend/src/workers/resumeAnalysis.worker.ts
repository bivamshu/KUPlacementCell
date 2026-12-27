import { Job, Worker } from 'bullmq';
import type Redis from 'ioredis';
import { createRedisConnection } from '../config/redis';
import { env } from '../config/env';
import { resumesRepository } from '../database/resumes.repository';
import { isFinalFailure, studentFailureMessage } from '../modules/resumes/resumeAnalysis.failure';
import { processResumeAnalysisJob } from '../modules/resumes/resumeAnalysis.processor';
import { resumeJobDuration, resumeJobs, startMetricsServer, trackQueue } from '../observability/metrics';
import { getResumeQueueCounts } from '../queues/resumeAnalysis.queue';
import { RESUME_ANALYSIS_QUEUE_NAME } from '../queues/resumeAnalysis.constants';
import type { ResumeAnalysisJobPayload } from '../queues/resumeAnalysis.types';
import { logger } from '../utils/logger';

function log(message: string, extra?: Record<string, unknown>): void {
  logger.info(message, { service: 'resume-analysis-worker', ...extra });
}

async function handleJob(job: Job<ResumeAnalysisJobPayload>): Promise<void> {
  log('Job received', { jobId: job.id, ...job.data });
  const stop = resumeJobDuration.startTimer();
  try {
    await processResumeAnalysisJob(job.data);
  } finally {
    stop();
  }
  log('Job orchestration complete', { jobId: job.id, analysisId: job.data.analysisId });
}

async function markAnalysisFailed(analysisId: string, message: string): Promise<void> {
  try {
    await resumesRepository.failAnalysis(analysisId, message);
  } catch (error) {
    logger.error('Failed to mark analysis as failed', error, { analysisId });
  }
}

async function startWorker(connection: Redis): Promise<Worker<ResumeAnalysisJobPayload>> {
  if (!env.REDIS_URL) {
    throw new Error('REDIS_URL is required to run the resume analysis worker');
  }

  const worker = new Worker<ResumeAnalysisJobPayload>(RESUME_ANALYSIS_QUEUE_NAME, handleJob, {
    connection,
    concurrency: env.RESUME_ANALYSIS_QUEUE_CONCURRENCY
  });

  worker.on('completed', (job) => {
    resumeJobs.inc({ result: 'completed' });
    log('Job completed', {
      jobId: job.id,
      analysisId: job.data.analysisId,
      resumeId: job.data.resumeId
    });
  });

  worker.on('failed', async (job, error) => {
    if (!job) {
      return;
    }

    const isFinalAttempt = isFinalFailure(job, error, env.RESUME_ANALYSIS_JOB_ATTEMPTS);

    logger.error('Resume analysis job failed', error, { jobId: job.id, attemptsMade: job.attemptsMade, isFinalAttempt });

    if (isFinalAttempt) {
      resumeJobs.inc({ result: 'failed' });
      await markAnalysisFailed(job.data.analysisId, studentFailureMessage(error));
    }
  });

  worker.on('error', (error) => {
    logger.error('Worker error', error);
  });

  log('Worker started', { concurrency: env.RESUME_ANALYSIS_QUEUE_CONCURRENCY });

  return worker;
}

async function main(): Promise<void> {
  const connection = createRedisConnection();
  const worker = await startWorker(connection);

  if (env.METRICS_PORT) {
    trackQueue(getResumeQueueCounts);
    startMetricsServer(env.METRICS_PORT, async () => worker.isRunning() && (await connection.ping()) === 'PONG');
  }

  const shutdown = async (signal: string) => {
    log(`Received ${signal}, shutting down`);
    await worker.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

main().catch((error) => {
  logger.error('Worker could not start', error);
  process.exit(1);
});

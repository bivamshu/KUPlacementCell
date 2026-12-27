import { Job, Worker } from 'bullmq';
import { createRedisConnection } from '../config/redis';
import { env } from '../config/env';
import { resumesRepository } from '../database/resumes.repository';
import { isFinalFailure, studentFailureMessage } from '../modules/resumes/resumeAnalysis.failure';
import { processResumeAnalysisJob } from '../modules/resumes/resumeAnalysis.processor';
import { RESUME_ANALYSIS_QUEUE_NAME } from '../queues/resumeAnalysis.constants';
import type { ResumeAnalysisJobPayload } from '../queues/resumeAnalysis.types';
import { logger } from '../utils/logger';

function log(message: string, extra?: Record<string, unknown>): void {
  logger.info(message, { service: 'resume-analysis-worker', ...extra });
}

async function handleJob(job: Job<ResumeAnalysisJobPayload>): Promise<void> {
  log('Job received', { jobId: job.id, ...job.data });
  await processResumeAnalysisJob(job.data);
  log('Job orchestration complete', { jobId: job.id, analysisId: job.data.analysisId });
}

async function markAnalysisFailed(analysisId: string, message: string): Promise<void> {
  try {
    await resumesRepository.failAnalysis(analysisId, message);
  } catch (error) {
    logger.error('Failed to mark analysis as failed', error, { analysisId });
  }
}

async function startWorker(): Promise<Worker<ResumeAnalysisJobPayload>> {
  if (!env.REDIS_URL) {
    throw new Error('REDIS_URL is required to run the resume analysis worker');
  }

  const worker = new Worker<ResumeAnalysisJobPayload>(RESUME_ANALYSIS_QUEUE_NAME, handleJob, {
    connection: createRedisConnection(),
    concurrency: env.RESUME_ANALYSIS_QUEUE_CONCURRENCY
  });

  worker.on('completed', (job) => {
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
  const worker = await startWorker();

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

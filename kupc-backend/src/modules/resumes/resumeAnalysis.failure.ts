import type { Job } from 'bullmq';
import { RESUME_ERROR_CODES } from './resumes.constants';

/** UnrecoverableError is never retried, so it is final whatever the attempt count says. */
export function isFinalFailure(job: Pick<Job, 'attemptsMade' | 'opts'>, error: Error, defaultAttempts: number): boolean {
  return error.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts.attempts ?? defaultAttempts);
}

/** What the student sees. Provider and infrastructure details stay in the logs. */
export function studentFailureMessage(error: Error): string {
  return error.message.startsWith(RESUME_ERROR_CODES.RESUME_EMPTY_TEXT)
    ? 'We could not read any text in this PDF. Upload one exported from a document editor, not a scan or photo.'
    : 'The analysis could not be completed. Please upload your resume again later.';
}

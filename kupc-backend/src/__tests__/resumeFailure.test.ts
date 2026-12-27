import { UnrecoverableError } from 'bullmq';
import { isFinalFailure, studentFailureMessage } from '../modules/resumes/resumeAnalysis.failure';

const firstAttempt = { attemptsMade: 1, opts: { attempts: 3 } };

describe('resume analysis failures', () => {
  it('is final at once when the PDF can never be read', () => {
    expect(isFinalFailure(firstAttempt, new UnrecoverableError('no text'), 3)).toBe(true);
  });

  it('is final for other errors only after the last attempt', () => {
    expect(isFinalFailure(firstAttempt, new Error('timeout'), 3)).toBe(false);
    expect(isFinalFailure({ ...firstAttempt, attemptsMade: 3 }, new Error('timeout'), 3)).toBe(true);
  });

  it('does not show provider errors to students', () => {
    expect(studentFailureMessage(new Error('401 Incorrect API key sk-abc'))).not.toMatch(/sk-abc|key/);
  });
});

import { uploadRateLimiter } from './rateLimiter';

export const resumeUploadRateLimiter = uploadRateLimiter('resume', 10);

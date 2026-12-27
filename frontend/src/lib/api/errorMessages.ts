import { ApiError } from '../api/errors';

const CODE_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Incorrect email or password.',
  ACCOUNT_NOT_VERIFIED: 'Please verify your email with the OTP before logging in.',
  ACCOUNT_SUSPENDED: 'This account has been suspended.',
  EMAIL_ALREADY_REGISTERED: 'That email is already registered.',
  INVALID_EMAIL_DOMAIN: 'Students must use a KU institutional email.',
  INVALID_OTP: 'That OTP is invalid. Check the code and try again.',
  OTP_EXPIRED: 'That OTP has expired. Register again to get a new code.',
  MISSING_TOKEN: 'Your session expired. Please sign in again.',
  INVALID_TOKEN: 'Your session is invalid. Please sign in again.',
  TOKEN_EXPIRED: 'Your session expired. Please sign in again.',
  INSUFFICIENT_ROLE: 'You do not have permission to do that.',
  STUDENT_NOT_FOUND: 'Student profile not found.',
  COMPANY_NOT_FOUND: 'Company profile not found.',
  VALIDATION_ERROR: 'Please check the form fields and try again.',
  INVALID_FILE_TYPE: 'Only JPEG, PNG, or WebP images are allowed (PDF for resumes).',
  FILE_TOO_LARGE: 'That file is too large.',
  RESUME_INVALID_TYPE: 'Only PDF resumes are allowed.',
  RESUME_TOO_LARGE: 'Resume exceeds the maximum size.',
  STORAGE_UPLOAD_FAILED: 'Upload failed. Please try again.',
  PENDING_VERIFICATION: 'Your company account is still pending verification.',
  JOB_NOT_FOUND: 'That job was not found.',
  JOB_FORBIDDEN: 'You cannot change another company’s job.',
  INVALID_JOB_PAYLOAD: 'Please check the job fields and try again.',
  INVALID_JOB_TRANSITION: 'That status change is not allowed for this job.',
  SAVED_JOB_NOT_FOUND: 'That job is not in your saved list.',
  SWIPE_NOT_FOUND: 'That swipe was not found.',
  SWIPE_CONFLICT: 'You already swiped on this job.',
  SWIPE_JOB_NOT_OPEN: 'This job is not available to swipe.',
  SWIPE_UNDO_EXPIRED: 'The undo window has expired.',
  INVALID_SWIPE_PAYLOAD: 'Please check the swipe request and try again.',
  MATCH_NOT_FOUND: 'That match was not found.',
  MATCH_FORBIDDEN: 'You cannot create or access that match.',
  MATCH_CONFLICT: 'A match already exists for this student and job.',
  INVALID_MATCH_PAYLOAD: 'Please check the match request and try again.',
  AUTH_UNAVAILABLE: 'Sign-in is busy right now. Please try again in a minute.',
  RATE_LIMITED: 'Too many attempts. Please wait a little and try again.',
  OTP_RESEND_TOO_SOON: 'Please wait a minute before requesting another code.',
  INVALID_RESET_TOKEN: 'This reset link is invalid or has expired. Request a new one.',
  INCORRECT_PASSWORD: 'That password is incorrect.',
  CONVERSATION_NOT_FOUND: 'That conversation was not found.',
  REPORT_ALREADY_OPEN: 'You already reported this account. We are reviewing it.',
  INVALID_DOCUMENT_TYPE: 'Only PDF, JPEG or PNG documents are allowed.',
  NETWORK_ERROR: 'Could not reach the server. Check your connection and try again.',
};

export function messageFromError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) {
    return CODE_MESSAGES[error.code] ?? error.message ?? fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

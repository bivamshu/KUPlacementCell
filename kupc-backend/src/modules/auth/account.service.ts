import { documentStorage } from '../../config/documentStorage';
import { env } from '../../config/env';
import { signInWithPassword } from '../../config/passwordSignIn';
import { getProfileImageBucket, objectPathFromPublicUrl, profileImageStorage } from '../../config/profileImageStorage';
import { resumeStorage } from '../../config/resumeStorage';
import { supabaseAdmin } from '../../config/supabase';
import { companiesRepository } from '../../database/companies.repository';
import { companyRequestsRepository } from '../../database/companyRequests.repository';
import { passwordResetTokensRepository } from '../../database/passwordResetTokens.repository';
import { refreshTokensRepository } from '../../database/refreshTokens.repository';
import { resumesRepository } from '../../database/resumes.repository';
import { sessionsRepository } from '../../database/sessions.repository';
import { studentOtpsRepository } from '../../database/studentOtps.repository';
import { studentsRepository } from '../../database/students.repository';
import { usersRepository } from '../../database/users.repository';
import { authUserCache } from '../../middleware/authUserCache';
import { AppError } from '../../utils/AppError';
import { addSeconds, generateNumericOtp, generateSecureToken, hashToken, parseDurationToSeconds } from '../../utils/auth';
import { sendPasswordResetEmail, sendStudentOtpEmail } from '../../utils/email';
import { logger } from '../../utils/logger';
import { AUTH_ERROR_CODES, Role } from './auth.constants';
import type { AuthenticatedUser } from './auth.types';

const HOUR_MS = 60 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
/** Each code allows OTP_MAX_ATTEMPTS guesses, so this also caps guesses per hour. */
const MAX_OTPS_PER_HOUR = 5;
const MAX_RESETS_PER_HOUR = 3;

async function assertPassword(email: string, password: string, ipAddress?: string): Promise<void> {
  const { error } = await signInWithPassword({ email, password }, ipAddress);
  if (error) {
    // 400, not 401: the session is fine, so the web app must not try to refresh it.
    throw new AppError('Current password is incorrect', 400, 'INCORRECT_PASSWORD');
  }
}

async function setPassword(userId: string, password: string): Promise<void> {
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
  if (error) {
    throw new AppError(error.message || 'Could not update password', 400, 'PASSWORD_UPDATE_FAILED');
  }
}

async function endAllSessions(userId: string): Promise<void> {
  await refreshTokensRepository.revokeAllByUserId(userId);
  await sessionsRepository.deleteAllByUserId(userId);
  await authUserCache.delete(userId);
}

/** Collected before the account row goes, because the paths live in rows that cascade away. */
async function collectFileDeletions(user: AuthenticatedUser): Promise<(() => Promise<void>)[]> {
  const image = (kind: 'avatar' | 'logo', url: string | null | undefined) => {
    const path = url ? objectPathFromPublicUrl(url, getProfileImageBucket(kind)) : null;
    return path ? [() => profileImageStorage.deleteObject(kind, path)] : [];
  };

  if (user.role === Role.STUDENT) {
    const [student, resumes] = await Promise.all([
      studentsRepository.findById(user.id),
      resumesRepository.listByStudent(user.id)
    ]);
    return [
      ...image('avatar', student?.profile_picture_url),
      ...resumes.map((resume) => () => resumeStorage.deleteObject(resume.file_url))
    ];
  }

  const [company, documents] = await Promise.all([
    companiesRepository.findByUserId(user.id),
    companyRequestsRepository.listByCompany(user.id)
  ]);
  const paths = documents.flatMap((document) => (document.storage_path ? [document.storage_path] : []));
  return [...image('logo', company?.logo_url), () => documentStorage.deleteObjects(paths)];
}

export const accountService = {
  /** Same answer whether or not the account exists. */
  async resendStudentOtp(input: { email: string }): Promise<{ otp_sent: true; expires_in: number }> {
    const email = input.email.trim().toLowerCase();
    const expiresIn = parseDurationToSeconds(env.OTP_EXPIRES_IN);
    const response = { otp_sent: true, expires_in: expiresIn } as const;

    const user = await usersRepository.findByEmail(email);
    if (!user || user.role !== Role.STUDENT || user.email_verified || user.status !== 'active') {
      return response;
    }

    const recent = await studentOtpsRepository.listCreatedSince(email, new Date(Date.now() - HOUR_MS));
    const newest = recent[0];
    if (
      recent.length >= MAX_OTPS_PER_HOUR ||
      (newest && Date.now() - new Date(newest.created_at).getTime() < OTP_COOLDOWN_MS)
    ) {
      throw new AppError('Please wait before requesting another code', 429, 'OTP_RESEND_TOO_SOON');
    }

    const otp = generateNumericOtp(env.OTP_LENGTH);
    await studentOtpsRepository.create({
      email,
      otpHash: hashToken(otp),
      expiresAt: addSeconds(new Date(), expiresIn)
    });
    await sendStudentOtpEmail(email, otp);

    return response;
  },

  /** Same answer whether or not the account exists. */
  async forgotPassword(input: { email: string }): Promise<{ email_sent: true }> {
    const response = { email_sent: true } as const;
    const user = await usersRepository.findByEmail(input.email.trim().toLowerCase());

    // Admin credentials are managed outside the app, so a mailbox alone cannot take one over.
    if (!user || user.status !== 'active' || user.role === Role.ADMIN) {
      return response;
    }

    const recent = await passwordResetTokensRepository.countCreatedSince(user.id, new Date(Date.now() - HOUR_MS));
    if (recent >= MAX_RESETS_PER_HOUR) {
      return response;
    }

    const token = generateSecureToken(32);
    await passwordResetTokensRepository.create({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: addSeconds(new Date(), parseDurationToSeconds(env.PASSWORD_RESET_EXPIRES_IN ?? '1h'))
    });

    try {
      await sendPasswordResetEmail(user.email, token);
    } catch (error) {
      logger.error('Failed to send password reset email', error, { userId: user.id });
    }

    return response;
  },

  async resetPassword(input: { token: string; password: string }): Promise<{ password_reset: true }> {
    const record = await passwordResetTokensRepository.consume(hashToken(input.token));

    if (!record) {
      throw new AppError('This reset link is invalid or has expired', 400, 'INVALID_RESET_TOKEN');
    }

    await setPassword(record.user_id, input.password);
    await passwordResetTokensRepository.consumeAllForUser(record.user_id);
    await endAllSessions(record.user_id);

    return { password_reset: true };
  },

  /** Signs out every device, this one included. */
  async changePassword(
    user: AuthenticatedUser,
    input: { current_password: string; new_password: string },
    ipAddress?: string
  ): Promise<{ password_changed: true }> {
    await assertPassword(user.email, input.current_password, ipAddress);
    await setPassword(user.id, input.new_password);
    await passwordResetTokensRepository.consumeAllForUser(user.id);
    await endAllSessions(user.id);

    return { password_changed: true };
  },

  async deleteAccount(
    user: AuthenticatedUser,
    input: { password: string },
    ipAddress?: string
  ): Promise<{ deleted: true }> {
    if (user.role === Role.ADMIN) {
      throw new AppError('Admin accounts cannot be deleted here', 403, AUTH_ERROR_CODES.INSUFFICIENT_ROLE);
    }

    await assertPassword(user.email, input.password, ipAddress);
    const deletions = await collectFileDeletions(user);

    // Every table hangs off auth.users with ON DELETE CASCADE.
    const { error } = await supabaseAdmin.auth.admin.deleteUser(user.id);
    if (error) {
      logger.error('Failed to delete account', error, { userId: user.id });
      throw new AppError('Could not delete the account. Please try again.', 500, 'ACCOUNT_DELETE_FAILED');
    }

    await authUserCache.delete(user.id);

    for (const result of await Promise.allSettled(deletions.map((remove) => remove()))) {
      if (result.status === 'rejected') {
        logger.error('Orphaned file after account deletion', result.reason, { userId: user.id });
      }
    }

    return { deleted: true };
  }
};


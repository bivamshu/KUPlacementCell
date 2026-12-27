import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config/config';
import { env } from '../config/env';
import { logger } from './logger';

type Mail = { to: string; subject: string; paragraphs: string[]; link?: { label: string; url: string } };

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!env.OTP_EMAIL_ENABLED || !env.SMTP_HOST || !env.SMTP_FROM) {
    return null;
  }

  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
  });

  return transporter;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!
  );
}

async function sendMail(mail: Mail): Promise<void> {
  const text = [...mail.paragraphs, ...(mail.link ? [`${mail.link.label}: ${mail.link.url}`] : [])].join('\n\n');
  const mailer = getTransporter();

  if (!mailer) {
    if (env.NODE_ENV === 'production') {
      throw new Error('Email delivery is not configured');
    }

    console.log(`[dev email] ${JSON.stringify({ to: mail.to, subject: mail.subject, text })}`);
    return;
  }

  const html = [
    ...mail.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
    ...(mail.link ? [`<p><a href="${escapeHtml(mail.link.url)}">${escapeHtml(mail.link.label)}</a></p>`] : [])
  ].join('');

  await mailer.sendMail({ from: env.SMTP_FROM, to: mail.to, subject: mail.subject, text, html });
}

export async function sendStudentOtpEmail(email: string, otp: string): Promise<void> {
  await sendMail({
    to: email,
    subject: 'KUPC — verify your student account',
    paragraphs: [`Your KUPC verification code is ${otp}.`, `It expires in ${env.OTP_EXPIRES_IN}.`]
  });
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  await sendMail({
    to: email,
    subject: 'KUPC — reset your password',
    paragraphs: [
      'Someone asked to reset the password for your KUPC account.',
      `The link below works once and expires in ${env.PASSWORD_RESET_EXPIRES_IN ?? '1h'}. If this was not you, ignore this email.`
    ],
    // Fragment, not query string: it never reaches server logs or Referer headers.
    link: { label: 'Reset password', url: `${config.frontendUrl}/reset-password#token=${token}` }
  });
}

/** Best effort: the decision is already saved and shown in the app. */
export async function sendCompanyReviewEmail(
  email: string,
  input: { companyName: string; approved: boolean; note?: string | null }
): Promise<void> {
  try {
    await sendMail({
      to: email,
      subject: input.approved ? 'KUPC — your company is approved' : 'KUPC — your company verification needs changes',
      paragraphs: input.approved
        ? [`${input.companyName} has been approved. You can now publish jobs on KUPC.`]
        : [
            `We could not verify ${input.companyName} yet.`,
            ...(input.note ? [`Reason: ${input.note}`] : []),
            'Upload updated documents from your company profile to be reviewed again.'
          ],
      link: { label: 'Open KUPC', url: `${config.frontendUrl}/app/company-profile` }
    });
  } catch (error) {
    logger.error('Failed to send company review email', error);
  }
}

import dotenv from 'dotenv';
import { z } from 'zod';

// The local stack sets this so a developer's real .env can never leak into it.
if (process.env.KUPC_SKIP_DOTENV !== 'true') {
  dotenv.config();
}

/** Treat blank .env values as unset so optional fields don't fail Zod. */
const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalUrl = z.preprocess(emptyToUndefined, z.string().url().optional());
const optionalNonEmpty = z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalEmail = z.preprocess(emptyToUndefined, z.string().email().optional());
const optionalTotp = z.preprocess(emptyToUndefined, z.string().min(16).optional());

/** z.coerce.boolean() treats the string "false" as true, so parse flags explicitly. */
const booleanFlag = z
  .preprocess(
    (value) => (typeof value === 'string' ? value.trim().toLowerCase() || undefined : value),
    z.union([z.boolean(), z.enum(['true', '1', 'yes', 'on', 'false', '0', 'no', 'off'])]).default(false)
  )
  .transform((value) => value === true || ['true', '1', 'yes', 'on'].includes(String(value)));

const originList = z
  .preprocess(emptyToUndefined, z.string().optional())
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter(Boolean)
  );

const baseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_ANON_KEY: z.string().min(1, 'SUPABASE_ANON_KEY is required'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long'),
  JWT_EXPIRES_IN: z.string().min(1).default('15m'),
  REFRESH_EXPIRES_IN: z.string().min(1).default('30d'),
  OTP_LENGTH: z.coerce.number().int().positive().default(6),
  OTP_EXPIRES_IN: z.string().min(1).default('10m'),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  KU_EMAIL_DOMAIN: z.string().min(1).default('ku.edu.np'),
  AUTH_USER_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(30),
  REDIS_URL: optionalUrl,
  OTP_EMAIL_ENABLED: booleanFlag,
  SMTP_HOST: optionalNonEmpty,
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanFlag,
  SMTP_USER: optionalNonEmpty,
  SMTP_PASS: optionalNonEmpty,
  SMTP_FROM: optionalEmail,
  ADMIN_PASSWORD_LOGIN_ENABLED: booleanFlag,
  ADMIN_TOTP_SECRET: optionalTotp,
  RESUME_MAX_BYTES: z.coerce.number().int().positive().default(5_242_880),
  RESUME_STORAGE_BUCKET: z.string().min(1).default('resumes'),
  PROFILE_IMAGE_MAX_BYTES: z.coerce.number().int().positive().default(2_097_152),
  AVATAR_STORAGE_BUCKET: z.string().min(1).default('avatars'),
  COMPANY_LOGO_STORAGE_BUCKET: z.string().min(1).default('company-logos'),
  RESUME_ANALYSIS_QUEUE_CONCURRENCY: z.coerce.number().int().positive().default(3),
  RESUME_ANALYSIS_JOB_ATTEMPTS: z.coerce.number().int().positive().default(3),
  RESUME_ANALYSIS_BACKOFF_MS: z.coerce.number().int().positive().default(5_000),
  RESUME_MIN_EXTRACT_CHARS: z.coerce.number().int().positive().default(100),
  /** Public URL of the web app; used for links in emails and as an allowed origin. */
  FRONTEND_URL: optionalUrl,
  /** Extra allowed browser origins, comma separated. */
  CORS_ORIGINS: originList,
  /** Number of reverse proxies in front of the API (0 = directly exposed). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  PASSWORD_RESET_EXPIRES_IN: z.string().min(1).default('1h'),
  COMPANY_DOCUMENT_MAX_BYTES: z.coerce.number().int().positive().default(10_485_760),
  COMPANY_DOCUMENT_STORAGE_BUCKET: z.string().min(1).default('company-documents'),
  /** Private port for Prometheus metrics; off when unset. */
  METRICS_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  SENTRY_DSN: optionalUrl,
  API_DOCS_ENABLED: booleanFlag,
  OPENAI_API_KEY: optionalNonEmpty,
  OPENAI_MODEL: z.string().min(1).default('gpt-4o-mini'),
  OPENAI_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000)
});

/** Misconfigurations that are fine on a laptop but unsafe or broken in production. */
const envSchema = baseSchema.superRefine((env, ctx) => {
  if (env.NODE_ENV !== 'production') return;

  const fail = (key: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [key], message });

  if (env.ADMIN_PASSWORD_LOGIN_ENABLED) fail('ADMIN_PASSWORD_LOGIN_ENABLED', 'must be false in production');
  if (!env.ADMIN_TOTP_SECRET) fail('ADMIN_TOTP_SECRET', 'is required in production');
  if (!env.REDIS_URL) fail('REDIS_URL', 'is required in production');
  if (!env.OPENAI_API_KEY) fail('OPENAI_API_KEY', 'is required in production');
  if (!env.OTP_EMAIL_ENABLED) fail('OTP_EMAIL_ENABLED', 'must be true in production');
  if (!env.SMTP_HOST) fail('SMTP_HOST', 'is required in production');
  if (!env.SMTP_FROM) fail('SMTP_FROM', 'is required in production');
  if (!env.FRONTEND_URL?.startsWith('https://')) {
    fail('FRONTEND_URL', 'must be an https:// URL in production');
  }
});

export type Env = z.infer<typeof baseSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');

    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return parsed.data;
}

export const env = parseEnv(process.env);

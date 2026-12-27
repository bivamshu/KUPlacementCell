import { env } from './env';

const LOCAL_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174'
];

const configuredOrigins = [
  ...(env.FRONTEND_URL ? [new URL(env.FRONTEND_URL).origin] : []),
  ...(env.CORS_ORIGINS ?? [])
];

export const config = {
  port: env.PORT,
  env: env.NODE_ENV,
  trustProxy: env.TRUST_PROXY ?? 0,
  frontendUrl: (env.FRONTEND_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
  api: {
    name: 'KUPC API',
    version: '1.0.0'
  },
  auth: {
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    refreshExpiresIn: env.REFRESH_EXPIRES_IN,
    otpLength: env.OTP_LENGTH,
    otpExpiresIn: env.OTP_EXPIRES_IN,
    otpMaxAttempts: env.OTP_MAX_ATTEMPTS,
    kuEmailDomain: env.KU_EMAIL_DOMAIN,
    userCacheTtlSeconds: env.AUTH_USER_CACHE_TTL_SECONDS,
    adminPasswordLoginEnabled: env.ADMIN_PASSWORD_LOGIN_ENABLED,
    redisUrl: env.REDIS_URL,
    otpEmailEnabled: env.OTP_EMAIL_ENABLED
  },
  cors: {
    allowedOrigins:
      env.NODE_ENV === 'production' ? configuredOrigins : [...LOCAL_ORIGINS, ...configuredOrigins]
  }
};

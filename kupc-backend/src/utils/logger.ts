import * as Sentry from '@sentry/node';
import { env } from '../config/env';

type Fields = Record<string, unknown>;

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    // Requests carry passwords, tokens and CVs: send errors only, never request data.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false }
  });
}

/** Supabase errors are plain objects, so String(error) would log "[object Object]". */
function describeError(error: unknown): Fields {
  if (error instanceof Error) {
    return { message: error.message, stack: error.stack };
  }
  if (error && typeof error === 'object') {
    const { message, code, details, hint } = error as Fields;
    return { message, code, details, hint };
  }
  return { message: String(error) };
}

function write(level: 'info' | 'warn' | 'error', message: string, fields: Fields): void {
  const line =
    env.NODE_ENV === 'production'
      ? JSON.stringify({ time: new Date().toISOString(), level, message, ...fields })
      : `[${level}] ${message}${Object.keys(fields).length ? ` ${JSON.stringify(fields)}` : ''}`;
  console[level === 'info' ? 'log' : level](line);
}

export const logger = {
  info(message: string, fields: Fields = {}): void {
    write('info', message, fields);
  },

  warn(message: string, fields: Fields = {}): void {
    write('warn', message, fields);
  },

  /** Logs and, when SENTRY_DSN is set, reports the error. */
  error(message: string, error: unknown, fields: Fields = {}): void {
    const details = describeError(error);
    write('error', message, { ...fields, error: details });
    if (env.SENTRY_DSN) {
      Sentry.captureException(error instanceof Error ? error : new Error(`${message}: ${details.message}`), {
        extra: { ...fields, details }
      });
    }
  }
};

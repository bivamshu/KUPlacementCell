import { createClient, type AuthError } from '@supabase/supabase-js';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { env } from './env';
import { supabaseAnon } from './supabase';

/**
 * Supabase Auth limits password checks per IP address, and all of ours come from this
 * server. With a secret API key (sb_secret_...) it accepts the visitor's address instead,
 * once "IP address forwarding" is on in the dashboard. Legacy keys cannot do this.
 */
function clientFor(ipAddress: string | undefined) {
  if (!ipAddress || !env.SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_')) return supabaseAnon;
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'sb-forwarded-for': ipAddress } }
  });
}

/** Supabase could not check the password: saying "wrong password" here would mislead the user. */
function isUnavailable(error: AuthError): boolean {
  const status = error.status ?? 400;
  return status === 0 || status === 429 || status >= 500;
}

export async function signInWithPassword(input: { email: string; password: string }, ipAddress?: string) {
  const result = await clientFor(ipAddress).auth.signInWithPassword(input);

  if (result.error && isUnavailable(result.error)) {
    logger.error('Supabase Auth could not check a password', result.error, { status: result.error.status });
    throw new AppError('Sign-in is busy right now. Please try again in a minute.', 503, 'AUTH_UNAVAILABLE');
  }

  return result;
}

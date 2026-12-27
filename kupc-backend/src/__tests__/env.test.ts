import { parseEnv } from '../config/env';

const base = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  JWT_SECRET: 'x'.repeat(32)
};

describe('environment parsing', () => {
  it.each([
    ['false', false],
    ['0', false],
    ['true', true],
    ['1', true]
  ])('reads OTP_EMAIL_ENABLED=%s as %s', (value, expected) => {
    expect(parseEnv({ ...base, OTP_EMAIL_ENABLED: value }).OTP_EMAIL_ENABLED).toBe(expected);
  });

  it('rejects a misspelt boolean instead of guessing', () => {
    expect(() => parseEnv({ ...base, OTP_EMAIL_ENABLED: 'yep' })).toThrow(/OTP_EMAIL_ENABLED/);
  });

  it('refuses to start production without the services it depends on', () => {
    expect(() => parseEnv({ ...base, NODE_ENV: 'production' })).toThrow(/REDIS_URL[\s\S]*/);
    expect(() => parseEnv({ ...base, NODE_ENV: 'production' })).toThrow(/ADMIN_TOTP_SECRET/);
    expect(() => parseEnv({ ...base, NODE_ENV: 'production' })).toThrow(/SMTP_HOST/);
  });
});

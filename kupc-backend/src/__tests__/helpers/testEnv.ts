/**
 * Tests never read .env: they must pass on a clean checkout and must not be able to
 * reach a real Supabase project. Live DB suites need an explicit TEST_DATABASE_URL.
 */
Object.assign(process.env, {
  KUPC_SKIP_DOTENV: 'true',
  NODE_ENV: 'test',
  SUPABASE_URL: 'http://127.0.0.1:9',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  JWT_SECRET: 'test-jwt-secret-that-is-at-least-32-characters',
  DATABASE_URL: '',
  REDIS_URL: '',
  OPENAI_API_KEY: '',
  SENTRY_DSN: ''
});

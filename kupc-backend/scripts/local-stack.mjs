/**
 * Runs KUPC against a throwaway local Supabase stand-in: embedded Postgres, PostgREST,
 * and small in-memory versions of Supabase Auth and Storage. No Docker or cloud project.
 *
 *   npm run stack:local             database + gateway + API; Ctrl+C removes everything
 *   npm run stack:local -- --no-api database + gateway only
 *
 * It never reads .env, so it cannot reach a real project. Used by the e2e tests.
 */
import { spawn, spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import EmbeddedPostgres from 'embedded-postgres';
import jwt from 'jsonwebtoken';
import pg from 'pg';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORTS = { db: 54329, rest: 54331, gateway: 54321, api: Number(process.env.API_PORT ?? 5055) };
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173';
const JWT_SECRET = 'local-stack-jwt-secret-at-least-32-characters';
const DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PORTS.db}/postgres`;
const GATEWAY_URL = `http://127.0.0.1:${PORTS.gateway}`;
const POSTGREST_VERSION = 'v16.8';

export const ADMIN = { email: 'admin@kupc.local', password: 'local-admin-password' };

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kupc-stack-'));
const children = [];
const mails = [];
const files = new Map();

function apiKey(role) {
  return jwt.sign({ role, iss: 'local' }, JWT_SECRET, { expiresIn: '1d' });
}

function postgresBinDir() {
  const base = path.join(root, 'node_modules', '@embedded-postgres');
  return path.join(base, fs.readdirSync(base)[0], 'native', 'bin');
}

async function postgrestBinary() {
  if (process.env.POSTGREST_BIN) return process.env.POSTGREST_BIN;

  const asset = {
    'win32-x64': 'windows-x86-64.zip',
    'linux-x64': 'linux-static-x86-64.tar.xz',
    'linux-arm64': 'linux-static-aarch64.tar.xz',
    'darwin-x64': 'macos-x86-64.tar.xz',
    'darwin-arm64': 'macos-aarch64.tar.xz'
  }[`${process.platform}-${process.arch}`];
  if (!asset) throw new Error('No PostgREST build for this platform; set POSTGREST_BIN');

  const cache = path.join(root, 'node_modules', '.cache', `postgrest-${POSTGREST_VERSION}`);
  const binary = path.join(cache, process.platform === 'win32' ? 'postgrest.exe' : 'postgrest');
  if (fs.existsSync(binary)) return binary;

  console.log(`Downloading PostgREST ${POSTGREST_VERSION}...`);
  fs.mkdirSync(cache, { recursive: true });
  const response = await fetch(
    `https://github.com/PostgREST/postgrest/releases/download/${POSTGREST_VERSION}/postgrest-${POSTGREST_VERSION}-${asset}`
  );
  if (!response.ok) throw new Error(`PostgREST download failed: ${response.status}`);
  const archive = path.join(cache, asset);
  fs.writeFileSync(archive, Buffer.from(await response.arrayBuffer()));
  // Windows ships bsdtar as tar.exe, which also reads zip files.
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  const result = spawnSync(tar, ['-xf', archive, '-C', cache], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Could not unpack PostgREST');
  return binary;
}

async function waitFor(url, name) {
  for (let i = 0; i < 100; i += 1) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${name} did not start`);
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

// ── Supabase Auth subset ───────────────────────────────────────────────

const USER_SELECT = 'SELECT id, email, email_confirmed_at, raw_user_meta_data AS user_metadata, created_at FROM auth.users';

async function handleAuth(db, req, url, body, send) {
  const route = url.pathname.replace('/auth/v1', '');
  const input = body.length ? JSON.parse(body.toString()) : {};

  if (route === '/token') {
    const { rows } = await db.query(
      `${USER_SELECT} WHERE email = $1 AND encrypted_password = crypt($2, encrypted_password)`,
      [input.email, input.password]
    );
    if (!rows[0]) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    if (!rows[0].email_confirmed_at) return send(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
    const access_token = jwt.sign({ sub: rows[0].id, role: 'authenticated' }, JWT_SECRET, { expiresIn: '1h' });
    return send(200, { access_token, refresh_token: crypto.randomUUID(), token_type: 'bearer', expires_in: 3600, user: rows[0] });
  }

  const id = route.match(/^\/admin\/users\/(.+)$/)?.[1];

  if (route === '/admin/users' && req.method === 'GET') {
    return send(200, { users: (await db.query(`${USER_SELECT} LIMIT 1`)).rows, aud: 'authenticated' });
  }
  if (route === '/admin/users' && req.method === 'POST') {
    try {
      const newId = crypto.randomUUID();
      await db.query(
        `INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
         VALUES ($1, $2, crypt($3, gen_salt('bf', 4)), CASE WHEN $4 THEN now() END, $5)`,
        [newId, input.email, input.password, Boolean(input.email_confirm), input.user_metadata ?? {}]
      );
      return send(200, (await db.query(`${USER_SELECT} WHERE id = $1`, [newId])).rows[0]);
    } catch {
      return send(422, { error_code: 'email_exists', msg: 'A user with this email address has already been registered' });
    }
  }
  if (id && req.method === 'PUT') {
    if (input.password) {
      await db.query(`UPDATE auth.users SET encrypted_password = crypt($2, gen_salt('bf', 4)) WHERE id = $1`, [id, input.password]);
    }
    if (input.email_confirm) await db.query('UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1', [id]);
    return send(200, (await db.query(`${USER_SELECT} WHERE id = $1`, [id])).rows[0]);
  }
  if (id && req.method === 'DELETE') {
    await db.query('DELETE FROM auth.users WHERE id = $1', [id]);
    return send(200, {});
  }
  return send(404, { msg: `Unsupported auth route ${req.method} ${route}` });
}

// ── Supabase Storage subset (in memory) ────────────────────────────────

/** supabase-js uploads Buffers raw, so the request body is the file. */
function handleStorage(req, url, body, send, res) {
  const route = decodeURIComponent(url.pathname.replace('/storage/v1/object/', ''));
  const sendFile = (key) => {
    const file = files.get(key);
    if (!file) return send(404, { message: 'Object not found', statusCode: '404' });
    res.writeHead(200, { 'Content-Type': file.type, 'Access-Control-Allow-Origin': '*' });
    return res.end(file.body);
  };

  if (req.method === 'GET' && route.startsWith('public/')) return sendFile(route.slice('public/'.length));
  if (route.startsWith('sign/')) {
    const key = route.slice('sign/'.length);
    if (req.method === 'POST') {
      if (!files.has(key)) return send(400, { message: 'Object not found', statusCode: '404' });
      const token = jwt.sign({ key }, JWT_SECRET, { expiresIn: 300 });
      return send(200, { signedURL: `/object/sign/${key}?token=${token}` });
    }
    try {
      if (jwt.verify(url.searchParams.get('token') ?? '', JWT_SECRET).key !== key) throw new Error('mismatch');
    } catch {
      return send(400, { message: 'Invalid signature' });
    }
    return sendFile(key);
  }
  if (req.method === 'POST') {
    files.set(route, { body, type: req.headers['content-type'] ?? 'application/octet-stream' });
    return send(200, { Id: crypto.randomUUID(), Key: route });
  }
  if (req.method === 'DELETE') {
    const { prefixes } = JSON.parse(body.toString());
    prefixes.forEach((prefix) => files.delete(`${route}/${prefix}`));
    return send(200, []);
  }
  return sendFile(route.replace(/^authenticated\//, ''));
}

// ── Gateway ────────────────────────────────────────────────────────────

function startGateway(db) {
  const server = http.createServer(async (req, res) => {
    const send = (status, json) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    };
    try {
      const url = new URL(req.url, GATEWAY_URL);
      const body = await readBody(req);

      // Test helpers: what the API would have emailed, and which files exist.
      if (url.pathname === '/_test/mails') return send(200, mails.filter((m) => m.to === url.searchParams.get('to')));
      if (url.pathname === '/_test/files') return send(200, [...files.keys()]);

      if (url.pathname.startsWith('/rest/v1')) {
        const { host: _host, connection: _connection, 'content-length': _length, ...headers } = req.headers;
        const upstream = await fetch(`http://127.0.0.1:${PORTS.rest}${url.pathname.slice('/rest/v1'.length)}${url.search}`, {
          method: req.method,
          headers,
          body: body.length ? body : undefined
        });
        res.writeHead(upstream.status, Object.fromEntries(
          [...upstream.headers].filter(([name]) => !['transfer-encoding', 'content-encoding', 'content-length'].includes(name))
        ));
        return res.end(Buffer.from(await upstream.arrayBuffer()));
      }
      if (url.pathname.startsWith('/auth/v1')) return await handleAuth(db, req, url, body, send);
      if (url.pathname.startsWith('/storage/v1')) return handleStorage(req, url, body, send, res);
      return send(404, { message: 'Not found' });
    } catch (error) {
      console.error('[gateway]', error);
      return send(500, { message: String(error) });
    }
  });
  return new Promise((resolve) => server.listen(PORTS.gateway, process.env.GATEWAY_HOST ?? '127.0.0.1', () => resolve(server)));
}

function startApi(env) {
  const tsx = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const child = spawn(process.execPath, [tsx, 'src/server.ts'], { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'] });
  children.push(child);
  child.on('exit', (code) => {
    if (stopping) return;
    console.error(`Error: the API exited with code ${code}`);
    void stop(1);
  });
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    process.stdout.write(chunk);
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      const mail = line.match(/^\[dev email\] (.+)$/);
      if (mail) mails.push(JSON.parse(mail[1]));
    }
  });
}

export function apiEnv() {
  return {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    TEMP: process.env.TEMP,
    KUPC_SKIP_DOTENV: 'true',
    NODE_ENV: 'development',
    PORT: String(PORTS.api),
    FRONTEND_URL,
    SUPABASE_URL: GATEWAY_URL,
    SUPABASE_ANON_KEY: apiKey('anon'),
    SUPABASE_SERVICE_ROLE_KEY: apiKey('service_role'),
    JWT_SECRET,
    DATABASE_URL,
    DATABASE_SSL: 'disable',
    ADMIN_PASSWORD_LOGIN_ENABLED: 'true',
    ADMIN_TOTP_SECRET: '',
    REDIS_URL: '',
    OPENAI_API_KEY: '',
    SENTRY_DSN: '',
    OTP_EMAIL_ENABLED: 'false',
    SMTP_HOST: ''
  };
}

/** Settings for running the production images against this stack. Placeholders, not real secrets. */
function productionEnvFile() {
  return Object.entries({
    SUPABASE_URL: `http://host.docker.internal:${PORTS.gateway}`,
    SUPABASE_ANON_KEY: apiKey('anon'),
    SUPABASE_SERVICE_ROLE_KEY: apiKey('service_role'),
    JWT_SECRET,
    FRONTEND_URL: 'https://localhost',
    ADMIN_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
    OTP_EMAIL_ENABLED: 'true',
    SMTP_HOST: 'smtp.invalid',
    SMTP_FROM: 'rehearsal@example.com',
    OPENAI_API_KEY: 'not-a-real-key'
  }).map(([key, value]) => `${key}=${value}\n`).join('');
}

const postgres = new EmbeddedPostgres({
  databaseDir: path.join(dataDir, 'pg'),
  user: 'postgres',
  password: 'postgres',
  port: PORTS.db,
  persistent: false,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: (line) => process.env.STACK_DEBUG && console.log(String(line)),
  onError: (line) => process.env.STACK_DEBUG && console.error(line)
});

/** pg_ctl rather than postgres itself: on Windows it also works from an admin shell. */
function controlPostgres(action) {
  const pgCtl = path.join(postgresBinDir(), process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  if (action === 'start' && process.platform !== 'win32') fs.chmodSync(pgCtl, 0o755);
  const args =
    action === 'start'
      ? ['start', '-w', '-l', path.join(dataDir, 'pg.log'), '-o', `-p ${PORTS.db} -h 127.0.0.1`]
      : ['stop', '-w', '-m', 'fast'];
  const result = spawnSync(pgCtl, ['-D', path.join(dataDir, 'pg'), ...args], { stdio: 'ignore', timeout: 30_000 });
  if (action === 'start' && result.status !== 0) throw new Error(`Postgres did not start (is port ${PORTS.db} in use?)`);
}

let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill());
  controlPostgres('stop');
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 });
  process.exit(code);
}
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

try {
  await postgres.initialise();
  controlPostgres('start');

  const db = new pg.Pool({ connectionString: DATABASE_URL, max: 5 });
  db.on('error', () => {});
  await db.query(fs.readFileSync(path.join(root, 'supabase', 'local', 'bootstrap.sql'), 'utf8'));

  const env = apiEnv();
  const migrate = spawnSync(process.execPath, ['scripts/apply-migrations.mjs'], { cwd: root, env, stdio: 'inherit' });
  if (migrate.status !== 0) throw new Error('Migrations failed');

  const admin = await db.query(
    `INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at)
     VALUES (gen_random_uuid(), $1, crypt($2, gen_salt('bf', 4)), now()) RETURNING id`,
    [ADMIN.email, ADMIN.password]
  );
  await db.query(`INSERT INTO public.users (id, email, role, email_verified) VALUES ($1, $2, 'ADMIN', true)`, [
    admin.rows[0].id,
    ADMIN.email
  ]);

  children.push(
    spawn(await postgrestBinary(), [], {
      stdio: ['ignore', 'ignore', 'ignore'],
      env: {
        ...process.env,
        // On Windows PostgREST needs libpq.dll, which ships with embedded Postgres.
        PATH: `${postgresBinDir()}${path.delimiter}${process.env.PATH}`,
        PGRST_DB_URI: DATABASE_URL,
        PGRST_DB_SCHEMAS: 'public',
        PGRST_DB_ANON_ROLE: 'anon',
        PGRST_JWT_SECRET: JWT_SECRET,
        PGRST_SERVER_PORT: String(PORTS.rest),
        PGRST_SERVER_HOST: '127.0.0.1'
      }
    })
  );
  await waitFor(`http://127.0.0.1:${PORTS.rest}/`, 'PostgREST');
  await startGateway(db);

  if (!process.argv.includes('--no-api')) {
    startApi(env);
    await waitFor(`http://127.0.0.1:${PORTS.api}/ready`, 'API');
    console.log(`\nAPI      http://localhost:${PORTS.api}/api/v1`);
  }
  if (process.env.STACK_ENV_FILE) fs.writeFileSync(process.env.STACK_ENV_FILE, productionEnvFile());
  console.log(`Database ${DATABASE_URL}`);
  console.log(`Admin    ${ADMIN.email} / ${ADMIN.password}`);
  console.log('KUPC local stack is ready. Press Ctrl+C to stop.');
} catch (error) {
  console.error(error);
  await stop(1);
}

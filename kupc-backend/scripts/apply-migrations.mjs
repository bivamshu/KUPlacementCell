/**
 * Apply supabase/migrations/*.sql in filename order via DATABASE_URL.
 * Run: npm run db:migrate            (add -- --dry-run to only list what is pending)
 *
 * Applied files are recorded in public.schema_migrations, and each file runs in its
 * own transaction. On a database that predates the tracking table every file runs
 * once more; they are all written to be idempotent.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');

if (process.env.KUPC_SKIP_DOTENV !== 'true') dotenv.config({ path: path.join(root, '.env') });

const dryRun = process.argv.includes('--dry-run');

async function main() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is missing from .env — get it from Supabase Settings -> Database -> Connection string (URI)');
  }

  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: false }
  });

  await client.connect();
  console.log(`Connected to ${client.host}/${client.database}\n`);

  try {
    const tracked = await client.query(`SELECT to_regclass('public.schema_migrations') AS t`);
    const applied = tracked.rows[0].t
      ? new Set((await client.query('SELECT name FROM public.schema_migrations')).rows.map((r) => r.name))
      : new Set();

    const pending = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql') && !applied.has(file))
      .sort();

    if (dryRun || pending.length === 0) {
      console.log(pending.length ? `Pending:\n  ${pending.join('\n  ')}` : 'Database is up to date.');
      return;
    }

    if (!tracked.rows[0].t) {
      await client.query(`
        CREATE TABLE public.schema_migrations (
          name TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
      `);
    }

    for (const file of pending) {
      console.log(`Applying ${file}...`);
      await client.query('BEGIN');
      try {
        await client.query(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
        await client.query('INSERT INTO public.schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    // PostgREST caches the schema; without this new tables/functions 404 for a while.
    await client.query(`NOTIFY pgrst, 'reload schema'`);
    console.log('\nMigrations complete.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});

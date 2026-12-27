# Going live

One server with Docker runs the site, API, worker and Redis (`docker-compose.yml`). Supabase hosts the database, sign-in and files.

## 1. Supabase

1. Use a separate project for production, not the one used for development.
2. Back up first if it already holds data. Then apply the migrations from your machine:

   ```bash
   cd kupc-backend
   DATABASE_URL='postgres://…' npm run db:migrate -- --dry-run   # lists what would run
   DATABASE_URL='postgres://…' npm run db:migrate
   ```

   Applied files are recorded in `schema_migrations`. On a project migrated before that table existed, the older files run once more; they are written to be repeatable.
3. In **Authentication > Rate Limits**, turn on **Enable IP address forwarding**, and use a secret key (`sb_secret_…`) as `SUPABASE_SERVICE_ROLE_KEY`. Without both, every sign-in counts against the server's single IP address, and a busy launch day will lock people out. If you must use a legacy key, raise the token limit on that page instead.
4. In **Authentication > Sign In / Providers**, turn off public sign-ups. The API creates accounts itself.
5. Turn on backups, and do one test restore before launch.

## 2. Accounts and secrets

Create `kupc-backend/.env.production` from `.env.example`. Generate new values; do not reuse development ones.

| Setting | Value |
| --- | --- |
| `FRONTEND_URL` | `https://your-domain` |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `ADMIN_TOTP_SECRET` | A base32 secret, added to each admin's authenticator app |
| `OTP_EMAIL_ENABLED`, `SMTP_*` | `true` and a real mail provider, with SPF and DKIM set up for the sender domain |
| `OPENAI_API_KEY` | A key with a monthly spending limit |
| `SENTRY_DSN` | Optional error tracking |

`docker-compose.yml` sets `NODE_ENV`, `REDIS_URL` and `TRUST_PROXY`. The API refuses to start in production when something required is missing, and names it.

If you add another proxy in front (Cloudflare, for example), raise `TRUST_PROXY` to 2. If it is wrong, rate limits treat all visitors as one person.

## 3. Start

Point the domain's DNS at the server, open ports 80 and 443, then:

```bash
SITE_ADDRESS=your-domain docker compose up -d --build
curl https://your-domain/ready
```

Put `SITE_ADDRESS=your-domain` in a `.env` file beside `docker-compose.yml` to avoid typing it. HTTPS certificates are automatic.

Create the first admin:

```bash
cd kupc-backend
SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run admin:create
```

## 4. Check before announcing

- [ ] A student signs up with a KU address and the code reaches the inbox, not spam
- [ ] A forgotten-password email arrives and its link works
- [ ] A company uploads a document; an admin opens it and approves the company
- [ ] The company publishes a job, the student likes it, they match and exchange messages
- [ ] A resume upload produces a score (this checks Redis, the worker and OpenAI)
- [ ] An uptime monitor watches `https://your-domain/ready`
- [ ] The placement office has read `/privacy` and agrees with it

## Running it

- **Logs:** `docker compose logs -f api worker`. One JSON object per line; `requestId` matches the `X-Request-Id` response header.
- **Update:** back up, apply migrations, `git pull`, `docker compose up -d --build`.
- **Roll back:** check out the previous commit and run the same command. Migrations are not reversed.
- **More than one API server:** works as is, because rate limits and the user cache are in Redis.
- **Leaked key:** replace it, restart. Changing `JWT_SECRET` does not sign people out; to do that, also delete the rows in `sessions`.

# KUPC: Kathmandu University Placement Connect

Students swipe on jobs from verified companies. When a company matches a student who liked its job, the two can talk in the app.

- `frontend/`: React, Vite, Tailwind
- `kupc-backend/`: Express API and a resume analysis worker, on Supabase (Postgres, Auth, Storage) and Redis

Companies cannot browse or swipe on students. They only see students who liked one of their jobs.

## Try it locally

Needs Node 22 or newer. No Docker, Supabase project or API keys: the local stack runs a real Postgres and stand-ins for Supabase Auth and Storage, and deletes everything when it stops.

```bash
cd kupc-backend
npm install
npm run stack:local        # API on http://localhost:5055, prints an admin login
```

```bash
cd frontend
npm install
VITE_API_URL=http://localhost:5055/api/v1 npm run dev
```

Emails, including verification codes, are printed in the API terminal. Resume analysis needs Redis and an OpenAI key, so it does not run in the local stack.

To work against a real Supabase project instead, copy each `.env.example` to `.env`, then use `npm run dev` and `npm run worker:resumes` in `kupc-backend`.

## Tests

| Where | Command | What it covers |
| --- | --- | --- |
| both | `npm run typecheck` | Types, tests included |
| both | `npm test` | Unit tests. They never read `.env` |
| frontend | `npm run lint` | ESLint |
| kupc-backend | `npm run test:e2e` | Every API flow on a real database (needs `stack:local` running) |
| kupc-backend | `npm run test:db` | Schema and access rules. Set `TEST_DATABASE_URL` and `DATABASE_SSL=disable` |
| frontend | `npm run test:e2e` | Sign-up to chat in a browser. Starts the stack itself |

GitHub Actions runs all of them on every pull request.

## Delivery and monitoring

```
push → tests → build images → rehearse → publish → deploy
```

The rehearsal starts the real images the way a server would. It then ships a release that is broken on purpose and checks that the site rolls back, and stops the worker and checks that an alert arrives. A push to `main` publishes the images only if all of that passes. The deploy step waits for a server to be configured.

Prometheus, Alertmanager and Grafana watch response times, errors, the resume queue and the database. Alert rules have their own tests. See [monitoring/README.md](monitoring/README.md).

## More

- [DEPLOYMENT.md](DEPLOYMENT.md): going live
- API reference: `/api/docs` on a running API
- `kupc-backend/documentation/`: design notes for each phase

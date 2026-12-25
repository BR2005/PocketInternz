# Deployment guide

No public release is authorized by this guide. Follow [manual setup](MANUAL_SETUP.md) first. Use separate staging data. These steps supersede the earlier Vercel and always-on Render defaults.

## Run locally

From D:\pocketinternz with Node 22 and npm, on a fresh checkout or after stopping the API, run

```powershell
npm ci
npm run build
npm run dev
```

No .env or Docker required. Open http://localhost:5173 and http://127.0.0.1:3000/docs. For local verification only, follow the newest link in .local/mail.ndjson. Treat the file as private. Stop dev with Ctrl+C before opening the same local database in the admin CLI. Restart after promotion. Existing data stays under .local. Never run production against this directory. Do not upload development letters, payments, accounts or sample credentials into production.

```powershell
npm run check
npm test
npm run e2e
Set-Location apps/ai-evaluator
..\..\.venv\Scripts\python.exe -m pytest -p no:cacheprovider -q
```

For a fresh Python setup create the root .venv with Python 3.12 and install apps/ai-evaluator/requirements-dev.txt. Browser tests use installed Chrome on Windows or Playwright Chromium on Linux. See README.md for optional Docker fixtures. Leave production secrets out of the test shell.

## Release sequence after authorization

1. Back up any existing database and its objects. Use a dedicated Supabase project, private bucket, HTTPS API origin and final public frontend origin. Complete the provider settings in MANUAL_SETUP.md. For staging use NODE_ENV=production with APP_MODE=staging, manual review and live payments off. Decide on Google or verified email sign-in.
2. On an approved Linux host with Docker Engine and a private clone, place runtime variables at /etc/pocketinternz/api.env with restricted read permissions. Bind the container internally on 0.0.0.0 and PORT=3000. Keep port 3000 on host loopback. Use an existing HTTPS reverse proxy forwarding /api/* unchanged to http://127.0.0.1:3000. Preserve the raw webhook request body and the Authorization and Cookie headers. Allow multipart uploads up to 42 MB, rate limit at the edge, disable caching and keep /docs private. Only trust forwarded client IPs from the configured proxy. Never expose the Docker daemon. Run one API instance.
   
```sh
docker build -f infrastructure/api.Dockerfile -t pocket-api:release .
docker run -d --name pocket-api --restart unless-stopped --env-file /etc/pocketinternz/api.env -p 127.0.0.1:3000:3000 pocket-api:release
docker logs --tail 40 pocket-api
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS http://127.0.0.1:3000/api/config
```

   For a managed Node host use repository root, build with `npm ci && npm run build -w packages/shared && npm run build -w apps/api`, start with `node apps/api/dist/main.js`. Use the platform PORT. Set a health probe on /api/health. The health endpoint is liveness only. Check /api/config and /api/programs for database readiness. Keep one instance awake for queue dispatch, retention and mail. Manual decisions do not depend on background dispatch.
3. First boot runs migrations automatically, serialized via the migrations table. Inspect `select name,applied_at from migrations order by name`. Check the catalog and turn SEED_PROGRAMS off after initial seeding. Migration 006 adds usage and capacity settings. Migration 007 marks locally identifiable test purchases. Check old Razorpay orders with unknown provenance manually. Do not edit applied SQL files.
4. Configure Cloudflare Pages Git integration. Root directory **apps/web**, build command **cd ../.. && npm ci && npm run build -w packages/shared && npm run build -w apps/web**, output directory **dist** relative to apps/web. Use Node 22, set SKIP_DEPENDENCY_INSTALL=true to use the explicit install, VITE_API_URL=/api and API_ORIGIN to the HTTPS API origin without /api. The [Pages Function](https://developers.cloudflare.com/pages/functions/routing/) is under apps/web/functions. Only /api/* invokes it. SPA links fall back to index.html. Rebuild for VITE changes. Set PUBLIC_URL on Nest to the exact resulting frontend origin. Do not allow arbitrary preview origins in production.
5. Reload /programs, /dashboard and /verify/invalid directly. Check /api/config returns JSON through Pages. Verify registration, refresh cookie persistence, profile consent and logout. Promote a verified administrator as documented. Set intake to paused in Admin → Settings until ready. Use staging to complete the checklist.
6. Configure Razorpay test webhooks against the staging backend only. Confirm duplicate deliveries leave one purchase. Verify failure, refund, owner download, QR and revocation. After acceptance, configure a separate production environment. Do not enable live processing before business approval and KYC. Never reuse a staging database containing simulated credentials.
7. Review logs, capacity, mail delivery and requests daily. Stop new enrollments during incidents. For an upgrade, preserve the previous image and sealed environment, stop it gracefully, launch its replacement with a distinct container name and repeat smoke checks. If necessary restart the previous compatible version. Use forward fixes for schema changes. Reconcile payment events before any restore.

## Backup and restore

[Supabase backup guidance](https://supabase.com/docs/guides/platform/backups). Free projects need independent backups. With matching PostgreSQL client tools and secure libpq connection settings (PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSFILE, PGSSLMODE=verify-full, PGSSLROOTCERT), use a direct or session connection. Pause writes and reconcile object keys. In encrypted storage outside the repository run

```sh
pg_dump --format=custom --schema=public --no-owner --no-acl --file=pocket-backup.dump
pg_restore --list pocket-backup.dump
```

Back up private bucket bytes separately through an authorized S3 client, preserving exact keys. Database dumps do not include object bytes. Keep encrypted copies with restricted access, rotate according to retention policy and monitor egress. To rehearse, point libpq at a new empty isolated restore target and run `pg_restore --exit-on-error --no-owner --no-acl --dbname="$PGDATABASE" pocket-backup.dump`. Restore bucket objects to a separate private bucket. Check counts, RLS, a private download and verification before re-enabling integrations. Never restore over live data. For local PGlite, fully stop the API and copy the entire .local directory together to a secure offline location. PGlite data files are not a Supabase backup format.

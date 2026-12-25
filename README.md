# PocketInternz
**Learn by Doing. Prove with Projects.** An ISQUARE TECH SOLUTIONS training and virtual job simulation platform.

## Free-tier setup
Read [operator setup](MANUAL_SETUP.md), [deployment steps](DEPLOYMENT_GUIDE.md), [limits](FREE_TIER_LIMITS.md) and the [commercial release gate](PRODUCTION_CHECKLIST.md). No deployment or vendor signup is automatic.

## Run on a laptop
Use Node 22.17+ and npm 11. From the repository root run

```sh
npm ci
npm run build
npm run dev
```

Open http://localhost:5173 and http://127.0.0.1:3000/docs. No environment file is needed for local development. The development command starts Vite and compiles and starts Nest. Restart it after API changes. PGlite persists the PostgreSQL schema in .local/db. A single API process should own this directory. The local dispatcher uses the persisted evaluation_jobs table. Seed data contains program briefs only.

1. Register and open the private verification link written to .local/mail.ndjson. On Windows use `Get-Content .local/mail.ndjson -Tail 5`. Use the same browser hostname as PUBLIC_URL. Do not share this file.
2. Create and verify a separate staff account. Stop the local API before using the embedded DB from the role CLI. Replace the sample address with that verified email.
   ```sh
   npm run admin -w apps/api -- staff@example.org ADMIN
   npm run dev
   ```
   The CLI also accepts REVIEWER or STUDENT. Sign in again after changing a role. If it says the embedded database is busy, stop the terminal running the API with Ctrl+C and wait for shutdown. The API and role CLI take an exclusive operating system lock before opening disk-backed PGlite. The lock clears automatically on exit. Do not delete database files or edit the checkpoint.
3. In separate browser profiles, sign in as a student and a reviewer. Choose Web Development from Explore Programs, enroll and open My Tasks. Submit a demo URL you control, a description and real terminal and output screenshots. The default limit is five attempts per UTC day across all tasks and three per task.
4. By default a submission goes directly to Manual Reviews. Use /admin/reviews from the staff account to inspect the evidence, enter a score, confirm mandatory items and record reasons. Request resubmission or approve. Repeat for the other tasks.
5. Download the free personalized program offer from My Internships. Once all tasks pass, use Certificates to get the ₹100 certificate. The optional letter of recommendation (LOR) is a second ₹50 purchase for certificate holders, ₹150 in total at the default price. Simulated transactions and certificates have no monetary or credential value. Verify the QR or credential ID, download the owner PDF, and try revocation from /admin/certificates. Public names are hidden until Profile consent is enabled.

## Tests
Build first. Node tests use isolated databases. Browser tests start their own API on 3092 and production preview on 5182. Windows uses installed Chrome. On other platforms install Chromium with `npx playwright install chromium`.

```sh
npm run check
npm test
npm run e2e
python -m venv .venv
```

Activate the virtual environment with `.\.venv\Scripts\Activate.ps1` on PowerShell or `source .venv/bin/activate` on a POSIX shell.

```sh
python -m pip install -r apps/ai-evaluator/requirements-dev.txt
python -m playwright install chromium
python -m pytest apps/ai-evaluator
```

With Docker running, use `npm run test:services` to repeat the API workflow on disposable PostgreSQL and Redis containers. It binds random ports on loopback and stops its own containers after the run. See [the offline browser test](docs/BROWSER_CHECKS.md#offline-container-test) for the optional Docker-based Chromium check.

The integration suite uses an HTTP evaluator fixture and tests signed provider events without contacting Razorpay. The browser workflow uses staff decisions and simulated payments. Real providers require separate staging checks. Local test artifacts stay under .local and test-results.

## Docker Compose
Copy .env.example to .env and choose a long URL-safe POSTGRES_PASSWORD. Keep APP_MODE local for development. Stop any servers already using ports 5173 and 3000.

```sh
docker compose up --build
docker compose exec api node apps/api/dist/admin-cli.js staff@example.org ADMIN
```

Local mail is in the API volume at /app/.local/mail.ndjson. For just PostgreSQL and Redis run `docker compose up -d db redis`, set DATABASE_URL and REDIS_URL in .env and run the Node workspaces locally. The optional ai profile requires the private browser runner described in [deployment](DEPLOYMENT_GUIDE.md).

## Evaluation service
The optional evaluator requires AI_EVALUATION_ENABLED=true on both services and EVALUATION_MODE=AI_ASSISTED on Nest. Only opted-in submissions qualify. For automated decisions use AUTOMATED and explicitly enable ISOLATED_BROWSER_ENABLED on both hosts after isolation checks. The Python service accepts authenticated internal POST requests only. For local use, set the same high-entropy EVALUATOR_SECRET on the API and Python processes, set EVALUATOR_URL=http://127.0.0.1:8000 on the API, and supply GEMINI_MODEL and GEMINI_API_KEY to Python through its environment. From the activated environment run

```sh
python -m uvicorn main:app --app-dir apps/ai-evaluator --port 8000
```

For deployed website checks, build the browser image on an isolated Linux Docker host. The evaluator needs a Docker CLI connected to that host. See [browser checks](docs/BROWSER_CHECKS.md). Python and notebook submissions are always static. Repositories without source files go to staff review.

## Operations
[Architecture](ARCHITECTURE.md) · [Database](DATABASE_SCHEMA.md) · [HTTP API](API_DOCUMENTATION.md) · [Deployment and release checks](docs/DEPLOYMENT.md) · [Implementation log](PROGRESS.md)

Use /admin to manage publication, tasks, prices in paise, daily limits, evidence retention, reviews and revocations. Tasks added after enrollment apply to future cohorts. Keep previous task contracts stable for active students. The contact form stores inquiries in the staff inbox. Company-sponsored credentials are disabled.

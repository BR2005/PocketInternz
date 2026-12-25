# PocketInternz setup for ISQUARE TECH SOLUTIONS

## AUTOMATICALLY COMPLETED BY CODEX

The project has local adapters, locked forward migrations, PostgreSQL dispatch, manual grading, private evidence, compression, quota controls, a Pages API proxy, gated checkout, credential PDFs and setup templates. No provider account was created, no secrets were generated for deployment, no paid service was enabled and nothing was published.

## MANUAL ACTION REQUIRED FROM ME

Complete the following only when you authorize staging. Choose Free, leave usage upgrades off and stop if a provider requires a paid plan. A free signup can still trigger verification. Card expectations below describe ordinary signup, not a guarantee for every region. [Limits and failure behavior](FREE_TIER_LIMITS.md) apply to each service. Keep staging and production accounts, buckets, databases, OAuth origins and merchant keys separate. Use MFA and a password manager.

### 1. Source control

[GitHub](https://github.com/) Free normally requires no card. Create an organization or personal account and an empty private repository. This workspace had no Git metadata at inspection. Review the source list before pushing and exclude .local, mail, uploads, backups, node_modules, virtual environments, keys and real .env files. Authenticate through Git Credential Manager or SSH. No application GitHub token is needed. Grant the Pages Git integration access only to this repository. Confirm a private clone can build. Disable paid Actions overages.

### 2. Database and evidence

[Supabase](https://supabase.com/dashboard) Free normally needs no card. Sign in with GitHub or email, create a Free organization and a project near the API. Save its database password privately. Use Connect → Session pooler, copy its PostgreSQL URI including project-specific username and port 5432. URL-encode password characters. Set DATABASE_URL, PG_SSL=true and PG_POOL_SIZE=3 on the API host. Use a trusted CA chain. If needed, download the database certificate from project settings and export NODE_EXTRA_CA_CERTS pointing to its mounted PEM before Node starts. Do not disable TLS verification or override it with URI sslmode settings.

Use a dedicated project. Disable Data API exposure for the application schema and keep database access server-only. Use an owner able to migrate and access the RLS-protected tables. Storage → New bucket → evidence, public off. Permit image/jpeg and text/plain, allow files up to 2 MB. Do not add public read policies. In [Storage S3 settings](https://supabase.com/docs/guides/storage/s3/authentication) enable S3 support, create access keys and copy endpoint, region, ID and secret. Set STORAGE_PROVIDER=supabase, SUPABASE_BUCKET=evidence, SUPABASE_S3_ENDPOINT, SUPABASE_S3_REGION, SUPABASE_S3_KEY and SUPABASE_S3_SECRET on the API only. S3 keys are privileged. No browser Supabase key is needed.

Startup automatically applies SQL files in order. For a new empty database only, set SEED_PROGRAMS=true on first boot then false. Check public.migrations through 007, three programs, a private submission and authorized reviewer preview. Confirm a signed GET expires after 90 seconds. The API proxies Supabase reads. Reconcile actual storage and egress on the Usage page. Switching storage providers does not transfer old objects. Keep the original provider until every object key has been copied and validated.

### 3. API host and secrets

For a strict ₹0 commercial budget use an existing, commercially authorized machine with Node 22, reliable power, backups and HTTPS termination. No new account or card if already available. Check monthly bandwidth and uptime with its operator. Downtime prevents sign-in, submission, review and webhook processing. Without such infrastructure the commercial host remains unresolved. See [cost options](COST_ANALYSIS.md).

For a disposable preview only, [Render](https://dashboard.render.com/) offers a Free web service. Sign up with GitHub, allow the private repo, create New → Web Service, Docker runtime, repository root, Dockerfile infrastructure/api.Dockerfile, Free instance, health path /api/health, auto-deploy off. Identity or card verification can be requested. No Render API key is needed. If verification or paid capacity is unacceptable, keep staging local. Set the variables below in Environment. Check logs and GET /api/health followed by /api/config. Sleep delays email and maintenance. Never depend on its ephemeral disk or use this preview plan for customers.

On your own server inject these values from a protected environment file outside the repository. On managed hosting use the service's secret/environment panel. Start from apps/api/.env.example. Nest also reads the repository root .env for development. It does not read apps/api/.env automatically.

| API settings | Values |
|---|---|
| NODE_ENV, APP_MODE | production and staging for remote test, production and production for commercial use |
| PUBLIC_URL | Exact HTTPS frontend origin without path or trailing slash. Used for CORS, verification QR and emails. Reserve this hostname first. |
| JWT_SECRET | Unique per environment. Generate privately with the command below. Rotation invalidates access tokens. |
| PORT, BIND_HOST, TRUST_PROXY_HOPS | Platform PORT or 3000. Bind to 127.0.0.1 behind a same-machine proxy, 0.0.0.0 inside a container. Default proxy trust 0. Set 1 only for one enforced trusted proxy rewriting forwarded IPs. Validate effective per-client throttling before launch. |
| EVALUATION_MODE, AI_EVALUATION_ENABLED, ISOLATED_BROWSER_ENABLED, AI_DAILY_LIMIT | MANUAL, false, false, 10. Leave REDIS_URL empty. |
| MAX_ACTIVE_STUDENTS, MAX_SUBMISSIONS_PER_TASK, MAX_SCREENSHOT_SIZE_KB, EVIDENCE_BUDGET_MB | 100, 3, 800, 850. Lower the first value to 10 for a cautious pilot. Admin Settings also controls daily_limit and retention_days. |
| CERTIFICATE_PRICE_INR, LIVE_PAYMENTS_ENABLED | 100 for newly seeded programs, false. Check existing per-program prices in Admin. |
| ENABLE_COMPANIES, MEMORY_DB, DATA_DIR | false, unset, unset. Embedded database and disk evidence are for local use only. |
| SIGNATURE_PATH, CERT_FONT_PATH | Optional read-only mounted signature image and licensed font file inside API filesystem. Check long names and relevant scripts on actual PDFs. |

Generate the secret locally and save only in the secret store.

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

### 4. Frontend

[Cloudflare Pages](https://dash.cloudflare.com/) Free normally needs no card. Sign up, verify email, open Workers & Pages, create a Pages project from GitHub. Use the exact build settings in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md). Set VITE_API_URL=/api at build time and API_ORIGIN to the fixed HTTPS Nest origin without /api in Pages Functions runtime variables. No token goes into React. The proxy keeps the cookie first-party across provider domains. Keep preview deployments separate from production data. For same-site custom hostnames you can instead build with VITE_API_URL=https://api.example.org/api and call Nest directly. Verify deep links, login, refresh and logout. Check the Free Pages and Functions usage panels.

### 5. Choose at least one registration method

**Google sign-in** can operate without a paid domain or a mail sender if Google accepts the authorized site origin. [Google Cloud Console](https://console.cloud.google.com/) → create project → Google Auth Platform → configure Branding, support email and Audience. Use External with authorized testers for staging. Create a Web application OAuth client, add the precise frontend origin including scheme, no path, and localhost only for development. Copy the public client ID to GOOGLE_CLIENT_ID on Nest. No OAuth secret is used. Basic Sign in with Google typically needs no billing card. [Origin instructions](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Check sign-in, reload and logout with a real tester. Testing audiences are restricted. Publish and complete any requested verification before expanding. No fixed unlimited sign-in entitlement is assumed. Existing email users must keep their original sign-in method.

**Email and password** require [Resend](https://resend.com/) and a sender domain you control. Free signup normally needs no card. Create a team, Domains → Add domain, install the displayed DNS records, verify, then API Keys → create a sending key limited to this domain. Set RESEND_API_KEY and EMAIL_FROM to an authorized sender on Nest. Check registration, reset and notifications with a consenting recipient and inspect Logs. The sandbox sender is insufficient for customers. Without mail, recovery and email registration are disabled and notifications remain in the app. Before enabling a previously disabled sender review the pending outbox for stale mail. Monitor the 100/day and 3,000/month caps.

### 6. Administrator

Register and verify your own account first. Run the CLI on the API host with the exact same runtime secrets and database. For local PGlite stop the local server first. For a hosted database you can also use a trusted private terminal with that environment. No fixed credentials or admin account are bundled.

```powershell
npm run build
npm run admin -w apps/api -- "YOUR_VERIFIED_EMAIL" ADMIN
```

For a running container use docker exec pocket-api node apps/api/dist/admin-cli.js YOUR_VERIFIED_EMAIL ADMIN. Sign in again, open /admin, check Audit Logs, set enrollment capacity, and promote separate reviewers using REVIEWER. A reviewer cannot grade their own submission.

### 7. Payments before selling

[Razorpay Dashboard](https://dashboard.razorpay.com/) → create merchant account with business email and phone. Test setup has no subscription or payment card requirement. In Test Mode open Account & Settings → [API Keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/). Generate the test pair, save the secret immediately. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET only on a local or APP_MODE=staging API. Set a separate strong RAZORPAY_WEBHOOK_SECRET on the API and in Dashboard → Webhooks. Use https://YOUR_API_HOST/api/payments/webhook and payment.captured, payment.failed, refund.processed and payment.refunded where available. Enable automatic capture. Keep LIVE_PAYMENTS_ENABLED=false. Complete all projects and [test the callback](https://razorpay.com/docs/webhooks/validate-test/), replay, receipt, PDF, refund and revocation. Test documents are marked simulations.

For commercial launch supply KYC, bank details, website and policy pages, obtain activation and verify pricing. Use a separate production database. Only after authorization configure fresh live keys, live webhook and its own secret, APP_MODE=production, NODE_ENV=production and LIVE_PAYMENTS_ENABLED=true. Payment capture is required. Initiate refunds in Razorpay. Missing credentials disable checkout. Reconcile any interrupted order before retrying. No frontend credentials beyond the publishable checkout key are needed.

## OPTIONAL FUTURE CONFIGURATION

**Gemini and FastAPI**. Keep disabled for the ₹0 baseline. First review [Gemini terms](https://ai.google.dev/gemini-api/terms), especially age, audience, region and unpaid data processing. Do not enable for audiences likely to include minors. Consent alone cannot authorize sending personal, sensitive or confidential material to unpaid services. Use manual review when suitability or redaction is uncertain. [AI Studio](https://aistudio.google.com/) → eligible unbilled project → API Keys → create key. Free access where offered typically needs no card. Never link billing for this setup. Use an explicitly free multimodal model shown in that project and inspect [active limits](https://ai.google.dev/gemini-api/docs/rate-limits). Exceeding them defers cases to staff.

Run the existing FastAPI Dockerfile on a private approved host. Supply GEMINI_API_KEY and GEMINI_MODEL to FastAPI only. Optional INPUT_PAISE_PER_MILLION and OUTPUT_PAISE_PER_MILLION apply known provider rates for estimates. Blank means unknown. Generate a separate EVALUATOR_SECRET as above on both services. Set AI_EVALUATION_ENABLED=true on both, EVALUATOR_URL to a private HTTPS service origin on Nest, and EVALUATION_MODE=AI_ASSISTED on Nest. Leave ISOLATED_BROWSER_ENABLED=false. Test a nonpersonal fixture with and without opt-in. Assisted grades must wait for staff. Check usage counters.

AUTOMATED additionally requires ISOLATED_BROWSER_ENABLED=true on both, EVALUATION_MODE=AUTOMATED on Nest and the [isolated browser setup](docs/BROWSER_CHECKS.md). DOCKER_HOST belongs only to the dedicated evaluator broker. Never expose the main host Docker socket. No external Redis account is needed. An existing private Redis can be selected via REDIS_URL, otherwise PostgreSQL dispatches jobs. Existing R2 deployments may retain STORAGE_PROVIDER=r2 and their R2_ENDPOINT, R2_BUCKET, R2_KEY and R2_SECRET. No R2 signup is part of this plan.

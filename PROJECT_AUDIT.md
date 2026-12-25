# PocketInternz launch audit

Baseline inspected before the free-tier changes. Scope included source, schema 001–005, shared contracts, tests, manifests, CI, Docker, Nginx, deployment notes and environment templates. Generated dependencies, private mail, evidence and student data are outside the source review.

| Area | Existing capability | Launch gaps identified |
|---|---|---|
| Vite React | Responsive pages, dashboard, auth, uploads, verification, admin and environment API base | Vercel rewrite only, cross-site refresh cookie, unconditional AI claims. Radix Dialog has no imports. SVG illustrations are already small. |
| Nest | PORT, health, signal handlers, restricted origin, validation, JWT rotation, scrypt, verified email, optional Google and staff guards | Production requires unrelated vendor secrets. Reverse proxy identity must be configured. In-memory throttling is single-instance. |
| Database | TypeORM, SQL migrations inside locked transactions, foreign keys, RLS and local PGlite | Pool, queue and outbox tuning, capacity admission and backups needed. No automatic local-to-cloud transfer. |
| Evidence | Private local disk or R2, decoded images via Sharp, short signed GETs, retention for finalized attempts | No Supabase profile or stored size cap. Preview limited to captures. Source is stored, never executed. |
| Review | Manual marks, reasons, mandatory checks, history and overrides. Gemini via FastAPI, disposable browser broker and static code review | Production dispatch requires Redis. Missing explicit consent, AI budget and assisted-only path. Isolated Docker host is an operational prerequisite for live checks. |
| Payments | Server orders, HMAC, capture, idempotent events, refunds, receipts, optional recommendation | Missing live opt-in. Local checkout simulates outcomes. Razorpay test keys and fixtures are not revenue. Refund initiation is in Razorpay. |
| Credentials | Unique IDs, PDFKit, QR, consent, revocation and LinkedIn | Add division line. Enrollment letter should distinguish training from employment. |
| Operations | Admin reports, settings and audit, Resend and local outbox | Missing cohort cap and usage estimates. External mail needs DNS. Always-on worker and frequent polling are expensive. Docker Compose is for development. |

Local adapters include PGlite, filesystem mail and evidence, simulated payments and marked PDFs. Homepage examples and test fixtures are demonstrations. No external credentials, infrastructure, domain ownership or production readiness are assumed. See MANUAL_SETUP.md and PROGRESS.md for the resulting configuration and remaining validation.

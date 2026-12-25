# HTTP API
Start the API and open /docs for generated Swagger routes. Clients send an access JWT in the Authorization bearer header. Refresh uses an HTTP-only cookie. Mutation requests use JSON except evidence uploads, which use multipart form data. Public reads cover published programs and verification. Student routes require ownership. Staff access is checked on the server.
The evaluator is a private service and must never be exposed as a public website. Webhook signatures are computed over the unmodified body. No browser-provided payment status is authoritative.

## Routes
All routes below are relative to /api. /docs-json is the executable OpenAPI contract. The API returns { "message": "…" } for errors. A successful mutation normally returns 201. Clients should check the entire 2xx range.

| Method | Path | Access and behavior |
| --- | --- | --- |
| GET | /health, /config | Public health and feature configuration |
| POST | /auth/register, /auth/verify-email, /auth/resend | Create and verify an email account |
| POST | /auth/login, /auth/google | Return access and set refresh cookie |
| POST | /auth/refresh, /auth/logout | Rotate or invalidate cookie family |
| POST | /auth/forgot, /auth/reset | One-time reset link and password update |
| GET, PATCH | /me | Read and replace editable profile fields |
| POST | /contact | Store a public inquiry |
| GET | /programs | Published catalog with tasks and rubrics |
| POST | /enroll/{programId} | One enrollment per account and program |
| GET | /dashboard | Owned enrollments, reports, credentials, notifications and payments |
| POST | /notifications/read | Mark owned notifications as read |
| POST | /submit/{taskId} | Multipart submission. Returns attempt ID |
| GET | /files/{id} | Owner or staff only. Local bytes or short-lived R2 redirect |
| GET, POST | /staff/reviews, /staff/reviews/{id} | Read assessments or record a decision |
| GET | /letters/offer/{enrollmentId} | Owned program offer PDF. Generated at enrollment or on first download for older enrollments |
| GET | /letters/lor/{enrollmentId} | Owned recommendation PDF with a valid certificate and paid LOR |
| POST | /payments/order/{enrollmentId} | Send product CERTIFICATE (default) or LOR. Certificate orders use program pricing. LOR requires a verified certificate and costs 5000 paise. |
| POST | /payments/confirm | Check signature and provider capture |
| POST | /payments/webhook | Raw provider body, X-Razorpay-Signature and X-Razorpay-Event-Id |
| POST | /payments/local | Simulation only for local orders |
| GET | /payments/receipt/{paymentId} | Private receipt JSON |
| GET | /certificate/{credential} | Private PDF for current owner only |
| GET | /verify/{credential} | Public projection with VERIFIED, REVOKED or INVALID status |
| GET | /admin/overview, /admin/reports/{name} | Aggregate and allowlisted report data |
| GET, POST | /admin/programs | Manage catalog, publication, pricing and archiving |
| POST | /admin/tasks/{programId} | Create or edit by task ID |
| POST | /admin/students/{id}, /admin/settings, /admin/notifications | Student access, numeric settings and notifications |
| POST | /admin/revoke/{credential} | Required reason, permanent audit entry |

## Evidence
Every attempt includes description (20–2500 characters) and one or more output screenshots. Web programs also require url, authorized=on and terminal. Python requires terminal and source (.py) or repo. Data Science requires notebook (.ipynb), dataset and visualization. An explicit task repo flag makes a GitHub URL compulsory. Image types are PNG, JPEG and WebP. Maximum eight files, 5 MiB per image, 2 MB per text file. The API decodes and re-encodes images and checks notebook JSON structure.

## Internal evaluation
POST /evaluate on the private Python service requires the shared Bearer secret. The payload includes the policy snapshot, description, url, repo, dataset and base64 files. NDJSON events communicate stage index, checks, captures, a finding and usage, or review or retry information. The backend validates criteria and recomputes scores. The student application polls /dashboard while jobs are active.

## Launch controls
GET /api/config returns mode, mailEnabled, testPayments, billing, attempts and screenshot limits. Optional multipart aiConsent=on permits the configured AI path for this attempt only. Web authorized=on remains separate. POST /api/privacy/request queues an authenticated inquiry for staff. POST /api/admin/settings accepts enrollment_gate with value 1 to open or 2 to pause. Overview includes UTC month revenue, storage estimates, AI usage and admission limits.

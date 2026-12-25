# Database schema
The canonical schema is in apps/api/migrations. Users own student profiles, refresh sessions, notifications and enrollments. Domains group programs. A program owns ordered tasks, each with requirements and weighted criteria. Enrollment and task progress track deadlines and completion separately from immutable submission attempts.
Each submission owns private file references and a job. Reports retain individual scoring rows and review decisions. Payment orders relate to enrollments. Captured payments unlock one credential per enrollment. Verification logs, usage logs and administrative audit records are separate. Monetary amounts are integer paise and timestamps use UTC.

## Relations and key constraints
| Relation | Purpose and key rules |
| --- | --- |
| users, student_profiles | Unique canonical email, nullable Google subject, account role, session version and one profile per account |
| refresh_tokens | Hashed one-time secrets, family UUID, expiry, purpose and consumption flag |
| program_domains, programs | Domain code, unique slug, publication and enrollment toggles, price, duration, pass marks, outcomes and issuer |
| tasks, task_requirements, evaluation_rubrics | Ordered position unique per program. Label and criterion keys are unique per task. Weights total 100 at write time |
| enrollments, task_progress | One enrollment per student and program. Composite key per enrolled task, score and pass status |
| submissions, submission_files | Unique attempt number per task progress row. Partial index prevents overlapping open attempts. JSON policy is captured at submission time. Private object keys are unique |
| evaluation_jobs | One durable job per submission with stage, attempt count and heartbeat |
| ai_evaluations, evaluation_criteria_results | Original report and normalized marks, unique per submission and criterion |
| manual_reviews | Append-only reason, actor, marks and outcome. Latest decision drives progress |
| payment_orders, payments, payment_events | Unique order per enrollment and product, unique provider payment ID, at most one capture, webhook event ID deduplication and cumulative refund amount |
| program_letters | One private PDF per enrollment and letter kind. Offers have no payment. Recommendations have a unique payment reference. |
| certificates | Credential primary key, unique enrollment and payment foreign keys, issue-time snapshot, PDF bytes and revocation reason |
| certificate_verification_logs | Timestamp and status, nullable reference for invalid lookups |
| notifications, inquiries | Delivery and read flags, optional deduplication keys and contact inbox |
| companies, company_programs | Future partner authorization and program assignment |
| audit_logs, platform_settings, ai_usage_logs | Staff events, usage and retention settings, token estimates and optional costs |

## Change management
001_core.sql creates enums, tables and indexes. 002_pdf.sql adds credential binaries and queue indexes. 003_access.sql enables row-level security. 004_program_letters.sql introduces private letters and extends payment order uniqueness to include product. Existing orders remain certificate orders. The owner role is used by the API, and clients never query the database directly. The migrations table records applied filenames. Write a new numbered SQL file for every schema change. Each file is a series of simple semicolon-delimited SQL statements. The runner serializes application with an exclusive migration table lock. Do not place procedural bodies or semicolons inside string literals in these files.

## Free-tier additions
006 adds ai_daily_usage, nullable historical file bytes, enrollment_gate and operational indexes. 007 adds payment_orders.test_payment for environment separation and revenue reporting. Existing orders remain in place.

# Operations
Treat private submissions, mail links, provider identifiers, database backups and Playwright traces as confidential. The application does not need to receive a Razorpay secret from a student. Keep server-only configuration out of VITE variables.

## Typical application events
| Event | State or side effect |
| --- | --- |
| Verified account enrolls | Deadline and per-task progress inserted under a program lock |
| Files validated | Private objects stored, attempt and queued job committed together |
| AI response unavailable | Three attempts with backoff, then manual review |
| Evidence ambiguous | Manual review with no automatic failing grade |
| Staff decision | Actor and reason logged, original report preserved |
| Last task passes | Enrollment completed, paid certificate becomes optional |
| Failed checkout | Failure recorded, original order can be retried |
| Captured payment | Receipt, unique certificate and PDF saved transactionally |
| Full refund | Payment updated, certificate revoked |
| Public lookup | Verification log only, name subject to consent |

## Provider references
- [Razorpay checkout and signature verification](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)
- [Razorpay webhook validation and duplicate events](https://razorpay.com/docs/webhooks/validate-test/)
- [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)
- [Playwright container and sandbox setup](https://playwright.dev/python/docs/docker)

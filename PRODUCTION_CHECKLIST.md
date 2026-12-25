# Commercial release gate

Status is blocked pending external setup and acceptance. See [manual setup](MANUAL_SETUP.md), [deployment](DEPLOYMENT_GUIDE.md) and [operating limits](FREE_TIER_LIMITS.md).

- [ ] Verify business authorization, provider terms, payment data boundaries, domain, audience, costs, capacity, support contact and refund/privacy policies. No student data in unpaid AI without a suitable lawful arrangement. Leave AI disabled by default.
- [ ] Provision approved reliable HTTPS hosting, private Supabase database and bucket. Prove a backup restoration, RLS isolation, signed access expiry and evidence retention. Confirm no private keys or development data are in the repository or web bundle.
- [ ] Confirm external DNS, proxy IP handling, CORS, SPA reload, refresh rotation, logout, cookie attributes, throttling, logs, liveness, graceful restart and alerting. Track failed callbacks and undelivered mail.
- [ ] Verify OAuth audience or Resend sender, test registration and recovery. Promote only verified staff. Use a separate reviewer. Confirm students cannot access admin reports or one another's evidence.
- [ ] In staging, enroll, download the training offer, submit redacted evidence, preview it, reject with feedback, resubmit and pass three tasks. Check deadline, capacity gate, attempt caps, progress, reviewer audit and inaccessible expired evidence.
- [ ] Review submissions only in an isolated browsing environment. Never run uploaded code, enter credentials at submitted sites or perform purchases. Staff must independently verify mandatory criteria.
- [ ] Verify real Razorpay test-mode capture, failure, refund, replay and reconciliation. Check invoice/receipt requirements. Review legacy test-order classification. Review the ₹100 certificate fee and optional ₹50 recommendation fee. Verify PDF signatures, names, consent, QR, LinkedIn, revocation and protected downloads.
- [ ] Confirm institutional approval for any signature and accurate practical training language. Keep partnerships disabled.
- [ ] Assign a privacy operator. Review Admin → Inquiries for deletion requests. Verify identity independently, disable account access, document legal retention, remove eligible records and objects through a reviewed process and document completion. A request is not automatic erasure. Reapply deletions after restores.
- [ ] Verify sustainable human review throughput, before-deadline support, quotas and margin. Start with a small pilot. Test pause and resume. Keep optional workers off until isolated hosting and consent are validated.
- [ ] Obtain release authorization and Razorpay KYC approval before deploying live keys, enabling LIVE_PAYMENTS_ENABLED or accepting customers.

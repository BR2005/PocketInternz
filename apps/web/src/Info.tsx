import { useLocation } from "react-router-dom";
import { Go } from "./ui";
import { useConfig } from "./api";
export default function Info() {
  const path = useLocation().pathname.slice(1),
    config = useConfig().data;
  const pages: Record<string, string[]> = {
    about: [
      "About PocketInternz",
      "Learn by Doing. Prove with Projects.",
      "PocketInternz is a practical learning platform from ISQUARE TECH SOLUTIONS. Build a portfolio one project at a time, with a clear task brief, evidence-based reviews and opportunities to improve.",
      "Current programs are practical training and virtual job simulations. They do not constitute employment, a placement offer or a company internship.",
    ],
    companies: [
      "For companies",
      "Design a practical project with us.",
      "We welcome proposals for real industry briefs, mentorship and future sponsored internships. Tell us about your organization, the skills involved and how you can support learners.",
      "Company onboarding and sponsored internship credentials require a separate agreement and authorization.",
    ],
    privacy: [
      "Privacy policy",
      "Account and learning data",
      "ISQUARE TECH SOLUTIONS processes your email, name, optional profile, project evidence and learning records to provide PocketInternz. With your explicit permission, Gemini may process redacted evidence for evaluation. Restricted staff can review submissions and resolve issues. Redact all private information and secrets before submitting.",
      "Evidence is stored privately in Supabase Storage or Cloudflare R2. Deployed demos may be opened in an isolated browser. Razorpay handles checkout, Resend delivers email and Google sign-in is optional. We retain provider payment references and transaction status.",
      "Public verification includes program and credential information. Your certificate name appears publicly only when you opt in under Profile. The PDF contains your name. Keep your download private if you do not want to share it.",
      "We use a session cookie for sign-in and local storage for theme preferences. Evidence for assessed attempts is removed under the configured retention period. Review cases remain available until resolved. Contact us to request access, correction or deletion, subject to applicable recordkeeping requirements.",
    ],
    terms: [
      "Terms and conditions",
      "Participation",
      "Enroll for free and submit original work by your deadline. Only submit data and demonstration applications you have permission to share and authorize us to review. Do not submit confidential information, live transaction systems or other people’s work.",
      "Staff review is available. Optional AI feedback can contain errors. Uncertain work is referred to staff. Use Contact us to raise a grading concern. Up to " +
        (config?.limit ?? 5) +
        " submissions including retries are available each UTC day, with up to " +
        (config?.attempts ?? 3) +
        " attempts per task.",
      "The program offer letter confirms enrollment. After passing, you can claim the Python Programming certificate for free or purchase another program certificate at its displayed price and optionally add a project-based recommendation for ₹50. A credential confirms completion of the named program. It does not establish employment or guarantee placement. We may revoke credentials issued in error or based on misrepresented evidence.",
    ],
    refund: [
      "Refund policy",
      "Certificate payments",
      "Enrollment, feedback and submissions within the published limit are free. Offer letters are free. Payments cover the optional certificate and optional ₹50 letter of recommendation purchased separately.",
      "For duplicate charges, failed payments that were debited or problems receiving your certificate, send your payment reference and a description through Contact us. Never send card details, banking passwords or verification codes.",
      "We review payment records before confirming a refund. Approved refunds are tracked through Razorpay. A fully refunded certificate is revoked. Your project results remain available.",
    ],
  };
  const [title, subtitle, ...paragraphs] = pages[path] || [
    "Page unavailable",
    "This page could not be found.",
  ];
  return (
    <section className="wrap stack narrow">
      <h1>{title}</h1>
      <div className="card stack">
        <h3>{subtitle}</h3>
        {paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <Go to={pages[path] ? "/contact" : "/"}>
          {pages[path] ? "Contact us" : "Return home"}
        </Go>
      </div>
    </section>
  );
}

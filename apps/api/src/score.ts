import { Report, Task } from "@pocket/shared";
import { z } from "zod";
export type Policy = Task & { code: string; pass: number };
const strings = z.array(z.string().max(1000)).max(60);
const finding = z
  .object({
    breakdown: z.record(z.string(), z.number().int().min(0)),
    completedRequirements: strings,
    confidence: z.number().min(0).max(1),
    manualReviewRequired: z.boolean(),
    strengths: strings,
    improvements: strings,
    terminal: z.string().max(5000),
  })
  .strict();
export function grade(score: number, pass = true) {
  return !pass
    ? "Resubmission Required"
    : score >= 90
      ? "Distinction"
      : score >= 75
        ? "Excellent"
        : "Passed";
}
export function pending(reason: string): Report {
  return {
    status: "MANUAL_REVIEW",
    manualReviewRequired: true,
    score: null,
    grade: "Pending review",
    confidence: 0,
    breakdown: {},
    completedRequirements: [],
    missingRequirements: [],
    strengths: [],
    improvements: [reason],
    terminal: "Execution unverified",
    checks: {},
    source: "Review queue",
  };
}
export function score(
  p: Policy,
  data: unknown,
  checks: Record<string, boolean>,
  uncertain = false,
): Report {
  const r = finding.safeParse(data);
  if (!r.success)
    return pending(
      "The assessment was incomplete. A reviewer will check your work.",
    );
  const f = r.data,
    keys = Object.keys(p.rubric),
    labels = p.requirements.map((r) => r.label);
  if (
    keys.length !== Object.keys(f.breakdown).length ||
    keys.some(
      (k) => !Number.isInteger(f.breakdown[k]) || f.breakdown[k] > p.rubric[k],
    ) ||
    Object.values(p.rubric).reduce((a, b) => a + b, 0) !== 100 ||
    f.completedRequirements.some((x) => !labels.includes(x))
  )
    return pending("Invalid assessment criteria. Staff review required.");
  const completedRequirements = labels.filter(
      (l) => checks[l] ?? f.completedRequirements.includes(l),
    ),
    missingRequirements = labels.filter(
      (l) => !completedRequirements.includes(l),
    );
  const critical = p.requirements.some(
    (r) => r.mandatory && missingRequirements.includes(r.label),
  );
  const counts = Object.entries(checks).filter(([key]) => labels.includes(key));
  const breakdown = { ...f.breakdown };
  if (p.rubric.requirements)
    breakdown.requirements = Math.min(
      breakdown.requirements,
      Math.round(
        (p.rubric.requirements * completedRequirements.length) / labels.length,
      ),
    );
  if (p.rubric.functionality && counts.length)
    breakdown.functionality = Math.min(
      breakdown.functionality,
      Math.round(
        (p.rubric.functionality * counts.filter(([, v]) => v).length) /
          counts.length,
      ),
    );
  const score = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const manual =
    uncertain ||
    f.manualReviewRequired ||
    f.confidence < 0.75 ||
    checks["Task interactions verified"] === false ||
    checks["Cart interactions verified"] === false ||
    (p.code === "WD" && checks["Live deployment"] !== true);
  const pass = !critical && score >= p.pass;
  return {
    ...f,
    source: "Gemini",
    breakdown,
    score,
    completedRequirements,
    missingRequirements,
    checks,
    manualReviewRequired: manual,
    status: manual ? "MANUAL_REVIEW" : pass ? "PASSED" : "RESUBMIT",
    grade: manual ? "Pending review" : grade(score, pass),
  };
}

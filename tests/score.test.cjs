const { score, grade } = require("../apps/api/dist/score");
const test = require("node:test"),
  assert = require("node:assert/strict");
const policy = {
  code: "WD",
  pass: 60,
  requirements: [{ label: "Cart", mandatory: true }],
  rubric: { logic: 100 },
};
const valid = {
  breakdown: { logic: 93 },
  completedRequirements: ["Cart"],
  confidence: 0.9,
  manualReviewRequired: false,
  strengths: [],
  improvements: [],
  terminal: "Running",
};
const evaluate = (change = {}, checks = {}) =>
  score(
    policy,
    { ...valid, ...change },
    { "Live deployment": true, ...checks },
  );
test("grades, mandatory checks and score recomputation", () => {
  assert.equal(evaluate().score, 93);
  assert.equal(evaluate({}, { Cart: false }).status, "RESUBMIT");
  assert.equal(grade(75), "Excellent");
  assert.equal(grade(90), "Distinction");
  assert.equal(evaluate({ breakdown: { logic: 59 } }).status, "RESUBMIT");
});
test("unexpected totals, invalid marks, missing evidence and uncertainty go to a human", () => {
  for (const change of [
    { score: 100 },
    { confidence: 0.1 },
    { breakdown: { logic: 101 } },
    { manualReviewRequired: true },
    { breakdown: {} },
  ])
    assert.equal(evaluate(change).status, "MANUAL_REVIEW");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newInterview,
  questions,
  addFollowUp,
  setAnswer,
  inferAnswers,
} from "../src/interview.js";
import { createBrief } from "../src/briefs.js";
import { applyAnalysis } from "../src/analysis.js";

test("payment choices expose only the applicable descendants", () => {
  const tree = newInterview();
  const active = () => questions(tree).map((q) => q.id);
  setAnswer(tree, "features", ["Payments", "Sign-in"]);
  setAnswer(tree, "payment", "Both");
  setAnswer(tree, "offline", ["At pickup"]);
  setAnswer(tree, "methods", ["UPI", "Cards"]);
  setAnswer(tree, "fees", "Yes");
  setAnswer(tree, "feeType", "Percentage");
  assert.throws(() => setAnswer(tree, "feePercent", 101));
  setAnswer(tree, "feePercent", 2);
  setAnswer(tree, "refunds", "Yes");
  setAnswer(tree, "refundDays", 14);
  setAnswer(tree, "login", ["Phone code"]);
  assert.ok(active().includes("smsReady"));
  setAnswer(tree, "fees", "No");
  assert.equal(tree.answers.feePercent, undefined);
  assert.equal(tree.answers.refundDays, 14);
  setAnswer(tree, "payment", "Offline");
  assert.deepEqual(tree.answers.offline, ["At pickup"]);
  assert.equal(tree.answers.methods, undefined);
  assert.ok(!active().includes("refundDays"));
  assert.throws(() => setAnswer(tree, "gateway", "Stripe"));
  assert.throws(() =>
    setAnswer(tree, "features", ["Base build only", "Sign-in"]),
  );
});

test("nested AI questions disappear with their source answer", () => {
  const tree = newInterview();
  setAnswer(tree, "features", ["Other"]);
  setAnswer(tree, "other", "Cake printing");
  const a = addFollowUp(
    tree,
    "other",
    "Which file types should customers upload?",
  );
  setAnswer(tree, a, "PNG");
  const b = addFollowUp(tree, a, "What image size is acceptable?");
  setAnswer(tree, b, "1000px wide");
  assert.equal(questions(tree).find((q) => q.id === b).depth, 3);
  setAnswer(tree, a, "PDF");
  assert.equal(tree.answers[b], undefined);
  assert.equal(tree.extra.length, 1);
  setAnswer(tree, "features", ["Dashboard"]);
  assert.equal(tree.extra.length, 0);
});

test("source evidence skips known answers and preserves corrections", () => {
  const brief = createBrief();
  brief.text =
    "Build a dashboard. Take online payments by UPI and cards via Razorpay. No extra fees. Budget INR 25,000. Due in 5 days.";
  applyAnalysis(brief);
  const tree = inferAnswers(brief);
  assert.deepEqual(tree.answers.features, ["Payments", "Dashboard"]);
  assert.deepEqual(tree.answers.methods, ["Cards", "UPI"]);
  assert.equal(tree.answers.gateway, "Razorpay");
  assert.equal(tree.answers.budget, 25000);
  assert.equal(tree.answers.days, 5);
  assert.equal(tree.answers.fees, "No");
  setAnswer(tree, "payment", "Offline");
  inferAnswers(brief);
  assert.equal(tree.answers.payment, "Offline");
  assert.equal(tree.answers.gateway, undefined);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { assess } from "../src/assessment.js";
import { createBrief } from "../src/briefs.js";
import { inferAnswers, setAnswer } from "../src/interview.js";
import { report } from "../src/export.js";
test("offline-only conflicts with live sync, including later answers", () => {
  const brief = createBrief();
  brief.text = "Offline-only app. Real-time cloud syncing is required.";
  const tree = inferAnswers(brief);
  assert.match(assess(brief).clashes[0], /live syncing/);
  assert.match(report(brief), /Offline-only operation/);
  brief.text = "Offline only. No real-time cloud syncing.";
  assert.deepEqual(assess(brief).clashes, []);
  setAnswer(tree, "features", ["Dashboard"]);
  setAnswer(tree, "reports", ["Live updates"]);
  assert.equal(assess(brief).plan.status, "Needs changes");
  setAnswer(tree, "reports", ["Overview"]);
  assert.equal(assess(brief).clashes.length, 0);
});
test("coverage tracks active branches independently of cost and technical risk", () => {
  const brief = createBrief();
  for (const row of brief.review) row.status = "Confirmed";
  const tree = inferAnswers(brief);
  for (const [id, value] of Object.entries({
    features: ["Base build only"],
    baseHours: 40,
    people: 1,
    hours: 8,
    schedule: "Working days",
    days: 5,
    currency: "INR",
    budget: 400,
    rate: 10,
    overhead: 0,
  }))
    setAnswer(tree, id, value);
  assert.equal(assess(brief).percent, 100);
  assert.equal(assess(brief).ready, true);
  assert.match(
    assess(brief).plan.details.join(" "),
    /Exceeds the schedule and budget/,
  );
  setAnswer(tree, "budget", 300);
  assert.equal(assess(brief).ready, false);
  setAnswer(tree, "features", ["Payments", "Dashboard", "Notifications"]);
  setAnswer(tree, "payment", "Online");
  setAnswer(tree, "methods", ["UPI"]);
  setAnswer(tree, "gatewayReady", "No");
  setAnswer(tree, "reports", ["Live updates"]);
  setAnswer(tree, "alerts", ["Push"]);
  const result = assess(brief);
  assert.equal(result.plan.complexity, "High");
  assert.ok(result.remaining.includes("Gateway readiness"));
  assert.ok(result.percent < 100);
  setAnswer(tree, "features", ["Base build only"]);
  assert.equal(assess(brief).percent, 100);
});

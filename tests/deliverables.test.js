import { test } from "node:test";
import assert from "node:assert/strict";
import { createBrief } from "../src/briefs.js";
import { newInterview, setAnswer } from "../src/interview.js";
import { report } from "../src/export.js";
import { milestones } from "../src/deliverables.js";
import { feasibility } from "../src/feasibility.js";

function example() {
  const brief = createBrief();
  brief.interview = newInterview();
  for (const [key, value] of Object.entries({
    features: ["Payments"],
    payment: "Online",
    methods: ["UPI"],
    baseHours: 40,
    people: 1,
    hours: 8,
    schedule: "Start and deadline",
    start: "2027-01-01",
    deadline: "2027-01-06",
    rate: 789,
    overhead: 0,
    budget: 40000,
    currency: "INR",
  }))
    setAnswer(brief.interview, key, value);
  return brief;
}
test("client questions exclude internal estimates and decisions already made", () => {
  const brief = example();
  brief.review[0].note = "secret";
  brief.review[0].answer = "private draft";
  const output = report(brief, { kind: "questionnaire", includeNotes: true });
  assert.match(output, /gateway will process/);
  assert.doesNotMatch(
    output,
    /secret|private draft|789|40000|budget|delivery date|person-hour|How should customers pay/,
  );
  setAnswer(brief.interview, "payment", "Offline");
  assert.doesNotMatch(report(brief, { kind: "questionnaire" }), /gateway/);
});
test("requirements reference active decisions and matching acceptance checks", () => {
  const brief = example();
  const spec = report(brief, { kind: "srs" });
  assert.match(spec, /REQ-003 +Online methods - UPI/);
  assert.match(spec, /REQ-003 +Complete a test checkout/);
  assert.doesNotMatch(spec, /789/);
  setAnswer(brief.interview, "payment", "Offline");
  assert.doesNotMatch(report(brief, { kind: "srs" }), /UPI/);
});
test("milestones reconcile to total effort and skip weekends while exposing overruns", () => {
  const brief = example();
  const plan = feasibility(brief.interview);
  const stages = milestones(brief.interview, plan);
  assert.equal(
    stages.reduce((n, s) => n + s.hours, 0),
    plan.effort,
  );
  assert.equal(stages[0].window, "2027-01-01");
  assert.equal(stages.at(-1).window, "2027-01-11 to 2027-01-12");
  assert.match(report(brief, { kind: "milestones" }), /Short by 28/);
});
test("a pasted brief can generate documents without mutating saved answers", () => {
  const brief = createBrief();
  brief.text = "Create a responsive website. Budget INR 9000.";
  const before = structuredClone(brief);
  assert.match(report(brief, { kind: "questionnaire" }), /colours/);
  assert.deepEqual(brief, before);
});

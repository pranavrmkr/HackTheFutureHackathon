import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newInterview,
  setAnswer,
  addFollowUp,
  removeFollowUp,
} from "../src/interview.js";
import { feasibility } from "../src/feasibility.js";

function plan(overrides = {}) {
  const tree = newInterview();
  for (const [id, value] of Object.entries({
    features: ["Base build only"],
    baseHours: 40,
    people: 2,
    hours: 5,
    schedule: "Working days",
    days: 4,
    currency: "INR",
    budget: 4050,
    rate: 100,
    overhead: 50,
    ...overrides,
  }))
    setAnswer(tree, id, value);
  return tree;
}
test("incomplete plans cannot pass and tight time and money are checked independently", () => {
  assert.equal(feasibility(newInterview()).status, "Incomplete");
  assert.equal(feasibility(plan()).status, "Fits the plan");
  const result = feasibility(plan({ days: 1, budget: 10 }));
  assert.equal(result.capacity, 10);
  assert.equal(result.needed, 4);
  assert.equal(result.cost, 4050);
  assert.match(
    result.issues.join(" "),
    /Short by 30 .*Over budget by INR 4,040/,
  );
});
test("payment costs and dependency checks track reachable answers and estimates", () => {
  const tree = plan({
    features: ["Payments"],
    payment: "Online",
    methods: ["UPI", "Cards"],
    gateway: "Stripe",
    fees: "Yes",
    feeType: "Percentage",
    feePercent: 2,
    refunds: "No",
    gatewayReady: "No",
  });
  tree.estimates = { "Payment · Cards": 6 };
  const result = feasibility(tree);
  assert.equal(result.effort, 71);
  assert.equal(result.cost, 7150);
  assert.equal(result.issues.length, 3);
  setAnswer(tree, "fees", "No");
  assert.equal(tree.answers.gatewayReady, undefined);
  assert.equal(feasibility(tree).effort, 66);
  setAnswer(tree, "payment", "Offline");
  setAnswer(tree, "offline", ["In person"]);
  assert.equal(feasibility(tree).effort, 44);
  assert.equal(feasibility(tree).issues.length, 2);
});
test("date checks count weekdays, detect reversed dates and reject invalid days", () => {
  const tree = plan();
  setAnswer(tree, "schedule", "Start and deadline");
  assert.throws(() => setAnswer(tree, "start", "2026-02-29"));
  setAnswer(tree, "start", "2026-07-03");
  setAnswer(tree, "deadline", "2026-07-13");
  assert.equal(feasibility(tree).days, 7);
  setAnswer(tree, "deadline", "2026-07-01");
  assert.match(feasibility(tree).issues[0], /before/);
  setAnswer(tree, "start", "2026-07-04");
  setAnswer(tree, "deadline", "2026-07-05");
  assert.match(feasibility(tree).issues[0], /no weekdays/);
});
test("a custom rule requires an estimate and cannot leave hidden costs", () => {
  const tree = plan({
    features: ["Other"],
    other: "Cake photos",
    otherHours: 0,
  });
  const id = addFollowUp(tree, "other", "What happens to invalid uploads?");
  setAnswer(tree, id, "Ask for a replacement");
  assert.equal(feasibility(tree).status, "Incomplete");
  setAnswer(tree, id + "-hours", 8);
  assert.equal(feasibility(tree).effort, 48);
  removeFollowUp(tree, id);
  assert.equal(feasibility(tree).status, "Fits the plan");
});
test("missing provider access blocks otherwise affordable sign-in and notifications", () => {
  const tree = plan({
    features: ["Sign-in", "Notifications"],
    login: ["Phone code"],
    smsReady: "No",
    alerts: ["SMS"],
    alertSms: "No",
    events: "New order",
    days: 10,
    budget: 10000,
  });
  assert.equal(feasibility(tree).issues.length, 2);
  setAnswer(tree, "smsReady", "Yes");
  setAnswer(tree, "alertSms", "Yes");
  assert.equal(feasibility(tree).status, "Fits the plan");
});

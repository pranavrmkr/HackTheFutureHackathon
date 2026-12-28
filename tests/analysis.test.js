import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, applyAnalysis, invalidateAnalysis } from "../src/analysis.js";
import { createBrief, topics } from "../src/briefs.js";

const states = (text) => analyze(text, topics).map((s) => s.status);
test("editing the example clears its prefilled suggestions before the first analysis", () => {
  const example = createBrief(true);
  invalidateAnalysis(example);
  assert.ok(example.review.every((row) => row.status === "Unreviewed"));
});
test("costs and page counts are not dates, and alternatives need clarification", () => {
  assert.equal(states("Budget $19.95 for 3-5 pages.")[1], "Missing");
  assert.equal(states("We can pay $500 or $700.")[2], "Unclear");
  assert.equal(states("Launch on June 21st or June 30th.")[1], "Unclear");
  assert.equal(states("We are not building a website.")[0], "Unclear");
});
test("example identifies unclear timing and no budget, with exact source ranges", () => {
  const text = "📄 " + createBrief(true).text;
  assert.deepEqual(states(text), [
    "Confirmed",
    "Unclear",
    "Missing",
    "Confirmed",
  ]);
  const [, time, budget, approval] = analyze(text, topics);
  assert.match(text.slice(time.start, time.end), /^We’d like to launch/);
  assert.equal(budget.start, undefined);
  assert.equal(
    text.slice(approval.start, approval.end),
    "The café owner will sign off on the final designs.",
  );
});
test("recognizes concrete amounts, deadlines, roles and outputs", () => {
  for (const [amount, when] of [
    ["₹1,50,000", "30 June"],
    ["USD 1000", "2027-02-28"],
    ["€2,000.50", "in three weeks"],
    ["4500 GBP", "July 20"],
  ]) {
    assert.deepEqual(
      states(
        "Build a booking app.\nBudget: " +
          amount +
          "\nDue " +
          when +
          "\nApprover: Sam",
      ),
      Array(4).fill("Confirmed"),
    );
  }
});
test("does not confirm unresolved fields or treat a sign off as a deadline", () => {
  assert.deepEqual(
    states(
      "Scope TBD. Deadline: ASAP. Budget around $3000. Who will sign off?",
    ),
    Array(4).fill("Unclear"),
  );
  assert.deepEqual(states("Approved by the director."), [
    "Missing",
    "Missing",
    "Missing",
    "Confirmed",
  ]);
  assert.deepEqual(states("   \r\n"), Array(4).fill("Missing"));
  assert.equal(states("Deadline July 10. Deadline July 12.")[1], "Unclear");
  assert.equal(states("Cost $400. Cost $600.")[2], "Unclear");
});
test("custom requirements are literal and match whole words", () => {
  assert.deepEqual(
    analyze("Hosting: Cloudflare. We need translations. C++: 20.", [
      "Hosting",
      "translations",
      "C++",
      "host",
      "constructor",
    ]).map((s) => s.status),
    ["Confirmed", "Unclear", "Confirmed", "Missing", "Missing"],
  );
});
test("text changes clear calculated states and preserve decisions and notes", () => {
  const brief = createBrief();
  brief.text = "Create a dashboard. Deadline TBD.";
  Object.assign(brief.review[2], {
    note: "Agreed on the call",
    status: "Confirmed",
  });
  applyAnalysis(brief);
  assert.equal(brief.review[2].suggestion.status, "Missing");
  assert.equal(brief.review[2].status, "Confirmed");
  invalidateAnalysis(brief);
  assert.equal(brief.review[0].status, "Unreviewed");
  assert.equal(brief.review[2].note, "Agreed on the call");
  brief.text = "Ship by 12 May";
  applyAnalysis(brief);
  assert.deepEqual(
    brief.review.map((row) => row.status),
    ["Missing", "Confirmed", "Confirmed", "Missing"],
  );
});

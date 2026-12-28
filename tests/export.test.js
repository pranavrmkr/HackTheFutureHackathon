import { test } from "node:test";
import assert from "node:assert/strict";
import { createBrief } from "../src/briefs.js";
import { applyAnalysis } from "../src/analysis.js";
import { resolve } from "../src/questions.js";
import { report, filename } from "../src/export.js";

test("client export separates confirmed answers, suggestions and open questions from private notes", () => {
  const brief = createBrief(true);
  applyAnalysis(brief);
  brief.review[1].answer = "June 30";
  resolve(brief.review[1]);
  brief.review[2].note = "Internal estimate";
  brief.review[2].answer = "Draft only";
  brief.versions = [{ label: "Archive only" }];
  const client = report(brief);
  assert.match(client, /Confirmed decisions\n\n- Timeline — June 30/);
  assert.match(client, /Approval — Confirmed \(suggested\)/);
  assert.match(client, /1\. What total budget/);
  assert.doesNotMatch(
    client,
    /Internal estimate|Draft only|Archive only|final delivery date/,
  );
  const internal = report(brief, { includeNotes: true });
  assert.match(internal, /Internal estimate/);
  assert.match(internal, /Draft only/);
  assert.doesNotMatch(internal, /Archive only/);
});
test("markdown treats untrusted markup as content and filenames stay local", () => {
  const brief = createBrief();
  brief.title = "../../Café / Plan?";
  brief.text = "<script>alert(1)</script>\n![pixel](https://example.com)";
  const output = report(brief, { markdown: true });
  assert.match(output, /## Requirements/);
  assert.ok(!output.includes("<script>") && !output.includes("![pixel]"));
  assert.equal(filename(brief.title, true), "Café-Plan-brief.md");
  assert.equal(filename("", false), "project-brief.txt");
});

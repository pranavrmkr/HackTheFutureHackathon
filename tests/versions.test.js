import { test } from "node:test";
import assert from "node:assert/strict";
import { createBrief } from "../src/briefs.js";
import { restoreVersion, saveVersion } from "../src/versions.js";
import { applyAnalysis } from "../src/analysis.js";
import { newInterview, setAnswer } from "../src/interview.js";

test("restoring a plan keeps its branch answers and estimates together", () => {
  const brief = createBrief();
  const old = saveVersion(brief, "Before interview");
  brief.interview = newInterview();
  setAnswer(brief.interview, "features", ["Payments"]);
  setAnswer(brief.interview, "payment", "Online");
  brief.interview.estimates = { "Online checkout": 28 };
  const draft = saveVersion(brief, "Payments");
  setAnswer(draft.interview, "payment", "Offline");
  draft.interview.estimates["Online checkout"] = 16;
  const restored = restoreVersion(draft, draft.versions[0]);
  assert.equal(restored.interview.answers.payment, "Online");
  assert.equal(restored.interview.estimates["Online checkout"], 28);
  assert.equal(restoreVersion(restored, old.versions[0]).interview, undefined);
});

test("saving and restoring keeps notes, analysis and the intervening draft independent", () => {
  const brief = createBrief(true);
  applyAnalysis(brief);
  const draft = saveVersion(brief, "First pass");
  const original = draft.versions[0];
  assert.equal(saveVersion(draft, "Same").versions.length, 1);
  draft.review[0].note = "Revised";
  draft.text = "Shorter";
  const restored = restoreVersion(draft, original);
  assert.equal(restored.versions.length, 2);
  assert.equal(restored.versions[0].state.text, "Shorter");
  assert.equal(restored.versions[0].state.review[0].note, "Revised");
  assert.equal(restored.text, original.state.text);
  assert.equal(restored.analyzed, true);
  restored.review[0].note = "Another edit";
  assert.equal(original.state.review[0].note, "Home, menu, and contact pages");
  assert.equal(original.state.versions, undefined);
});

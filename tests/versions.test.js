import { test } from "node:test";
import assert from "node:assert/strict";
import { createBrief } from "../src/briefs.js";
import { restoreVersion, saveVersion } from "../src/versions.js";
import { applyAnalysis } from "../src/analysis.js";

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

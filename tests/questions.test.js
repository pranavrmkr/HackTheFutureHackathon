import { test } from "node:test";
import assert from "node:assert/strict";
import { createBrief } from "../src/briefs.js";
import { questionList, resolve, reopen } from "../src/questions.js";
import { applyAnalysis, invalidateAnalysis } from "../src/analysis.js";

test("questions omit notes and confirmed work, and include custom requirements", () => {
  const brief = createBrief(true);
  brief.review.push({
    topic: "Accessibility",
    status: "Missing",
    note: "Internal only",
  });
  brief.review[1].question = "Can we go live on Friday?";
  const list = questionList(brief);
  assert.match(list, /1. Can we go live/);
  assert.match(list, /2. What total budget/);
  assert.match(list, /3. .*Accessibility/);
  assert.doesNotMatch(list, /Internal only|pages|approval/);
});
test("confirming an answer is explicit, survives another check and can be reopened", () => {
  const brief = createBrief(true);
  const item = brief.review[2];
  item.answer = "  ";
  assert.equal(resolve(item), false);
  item.answer = "5000 EUR";
  assert.equal(resolve(item), true);
  applyAnalysis(brief);
  invalidateAnalysis(brief);
  applyAnalysis(brief);
  assert.equal(item.status, "Confirmed");
  assert.doesNotMatch(questionList(brief), /budget/);
  reopen(item);
  assert.match(questionList(brief), /budget/);
  assert.equal(item.answer, "5000 EUR");
});

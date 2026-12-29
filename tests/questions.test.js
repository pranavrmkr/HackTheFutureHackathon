import { test } from "node:test";
import assert from "node:assert/strict";
import { createBrief } from "../src/briefs.js";
import {
  questionList,
  resolve,
  reopen,
  answerQuestion,
  updateDecision,
} from "../src/questions.js";
import { demoBrief } from "../src/demo.js";
import { assess } from "../src/assessment.js";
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
test("revising a plan from either editor keeps the review and cost calculation in sync", () => {
  const brief = demoBrief();
  answerQuestion(brief, "budget", 100000);
  const budget = brief.review.find((r) => r.topic === "Budget");
  assert.equal(budget.answer, "INR 100000");
  assert.doesNotMatch(questionList(brief), /Over budget/);
  budget.answer = "INR 80000";
  updateDecision(brief, budget);
  assert.match(questionList(brief), /Over budget by INR 10,200/);
  budget.answer = "EUR 2000";
  updateDecision(brief, budget);
  assert.equal(brief.interview.answers.currency, "EUR");
  assert.equal(assess(brief).plan.cost, undefined);
});

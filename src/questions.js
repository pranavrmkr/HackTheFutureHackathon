import { assess } from "./assessment.js";
import { dependencyIssue } from "./feasibility.js";
import {
  questions,
  newInterview,
  setAnswer,
  inferAnswers,
} from "./interview.js";

const prompts = new Map([
  ["Deliverables", "Which deliverables and formats do you expect at handoff?"],
  [
    "Timeline",
    "What is the final delivery date, and are there intermediate milestones?",
  ],
  ["Budget", "What total budget and currency should we plan for?"],
  ["Approval", "Who has final sign-off, and how should we request approval?"],
]);

export function needsAnswer(item) {
  return item.status === "Unclear" || item.status === "Missing";
}

export function questionFor(item) {
  if (item.question?.trim()) return item.question.trim();
  return (
    prompts.get(item.topic) ??
    "What should we agree on for “" + item.topic + "”?"
  );
}

export function questionList(brief) {
  if (brief.interview && brief.analyzed !== false)
    return allQuestions(reviewIssues(brief));
  return brief.review
    .filter(needsAnswer)
    .map((item, index) => index + 1 + ". " + questionFor(item))
    .join("\n");
}

export function resolve(item) {
  if (!item.answer?.trim()) return false;
  item.question = questionFor(item);
  item.resolved = true;
  item.status = "Confirmed";
  item.automatic = false;
  return true;
}

export function reopen(item) {
  item.resolved = false;
  item.status = "Unclear";
  item.automatic = false;
}

// The clipboard may be unavailable in local or embedded previews.
export async function copyText(value, feedback) {
  try {
    await navigator.clipboard.writeText(value);
    feedback.textContent = "Copied to clipboard.";
  } catch {
    const fallback = document.createElement("textarea");
    fallback.value = value;
    fallback.readOnly = true;
    fallback.setAttribute("aria-label", "Text to copy");
    feedback.textContent = "Select and copy the text below.";
    feedback.append(fallback);
    fallback.select();
  }
}
const conflicts = [
  [
    "Offline-only",
    "Connectivity",
    "Should live syncing wait until the device reconnects, or will a connection be required?",
  ],
  [
    "Online checkout",
    "Payment policy",
    "When can customers pay online and when must they pay offline?",
  ],
  [
    "Required sign-in",
    "Account access",
    "Which actions require an account and which allow guest access?",
  ],
  [
    "Desktop-only",
    "Device support",
    "Which screen sizes must be supported at launch?",
  ],
  [
    "Form submissions",
    "Form destination",
    "Where should submissions go if a dashboard is out of scope?",
    "destination",
  ],
  [
    "The gateway",
    "Gateway approval",
    "Which payment gateway has been approved?",
    "gateway",
  ],
];
function correction(message, answers) {
  if (message.startsWith("Over budget"))
    return [
      "Budget overrun",
      "What is the revised budget for this scope?",
      "budget",
    ];
  if (message.startsWith("Short by"))
    return [
      "Timeline overrun",
      answers.days
        ? "How many working days can we allow for delivery?"
        : "What revised deadline can the team meet?",
      answers.days ? "days" : "deadline",
    ];
  if (
    message.startsWith("The deadline") ||
    message.startsWith("There are no weekdays")
  )
    return [
      "Delivery dates",
      "What deadline gives the team working days after the start?",
      "deadline",
    ];
  return (
    conflicts.find(([prefix]) => message.startsWith(prefix))?.slice(1) ?? [
      "Conflicting requirements",
      "Which requirement should take priority?",
    ]
  );
}

export function reviewIssues(brief, assessment = assess(brief)) {
  const tree = brief.interview ?? newInterview();
  const rows = questions(tree);
  const entries = [];
  const open = brief.review.filter((item) => item.status !== "Confirmed");
  const blockedConflicts = new Map();
  for (const message of assessment.plan.issues) {
    if (
      rows.some((q) => dependencyIssue(q) === message) ||
      open.some(
        (item) =>
          item.resolves === message ||
          (item.conflict && message === item.topic + " — " + item.question),
      )
    )
      continue;
    const [label, prompt, id] = correction(message, tree.answers);
    const q = rows.find((q) => q.id === id);
    if (q && dependencyIssue(q)) {
      blockedConflicts.set(q.id, message);
      continue;
    }
    entries.push({
      label,
      prompt,
      message,
      critical: true,
      q,
      state: assessment.clashes.includes(message) ? "Conflict" : "Infeasible",
      key: "issue-" + label,
    });
  }
  for (const item of open) {
    const critical =
      item.conflict ||
      item.resolves ||
      ["Budget", "Timeline"].includes(item.topic);
    entries.push({
      item,
      critical,
      label: item.topic,
      prompt: questionFor(item),
      state: item.conflict || item.resolves ? "Conflict" : item.status,
      key: "review-" + item.topic,
    });
  }
  for (const q of rows) {
    const conflict = blockedConflicts.get(q.id);
    const message = conflict ?? dependencyIssue(q);
    if (!message && q.answer !== undefined) continue;
    const internal =
      q.section === "Delivery plan" ||
      q.id === "otherHours" ||
      q.id.endsWith("-hours");
    const critical = !!message;
    const parent =
      q.id.endsWith("-hours") && rows.find((r) => r.id === q.parent);
    const prompt = parent ? parent.prompt + " " + q.prompt : q.prompt;
    entries.push({
      q,
      internal: internal && !critical,
      critical,
      message,
      label: q.id === "budget" ? "Budget amount" : q.label,
      prompt,
      state: conflict ? "Conflict" : message ? "Blocked" : "Missing",
      key: "tree-" + q.id,
    });
  }
  return entries.sort((a, b) => priority(a) - priority(b));
}
function priority(entry) {
  if (entry.state === "Infeasible") return 0;
  if (entry.state === "Conflict") return 1;
  if (entry.critical) return 2;
  if (entry.internal) return 5;
  if (entry.state === "Unclear") return 3;
  return 4;
}

function questionText(entry) {
  const options = entry.q?.options;
  return (
    (entry.message ? entry.message + " " : "") +
    entry.prompt +
    (options ? " (" + options.join(", ") + ")" : "")
  );
}
function allQuestions(entries) {
  return entries
    .map((entry, index) => index + 1 + ". " + questionText(entry))
    .join("\n");
}

// Keep explicit changes to the delivery plan in sync with the corresponding review decision.
export function answerQuestion(brief, id, value) {
  const tree = brief.interview;
  setAnswer(tree, id, value);
  const budget = ["currency", "currencyName", "budget"].includes(id);
  if (!budget && !["deadline", "days", "schedule"].includes(id)) return;
  const item = brief.review.find(
    (r) => r.topic === (budget ? "Budget" : "Timeline"),
  );
  const a = tree.answers;
  const currency = a.currency === "Other" ? a.currencyName : a.currency;
  const decision = budget
    ? currency && a.budget !== undefined
      ? currency + " " + a.budget
      : null
    : a.days
      ? a.days + " working days"
      : a.deadline;
  if (!decision) {
    if (item.fromPlan || (item.automatic && item.status === "Confirmed")) {
      reopen(item);
      delete item.answer;
    }
    return;
  }
  item.answer = decision;
  item.fromPlan = true;
  resolve(item);
}

// A revised review decision supersedes a previous numeric plan answer.
export function updateDecision(brief, item) {
  const tree = brief.interview;
  const a = tree.answers;
  if (item.resolved || item.fromPlan) {
    if (item.topic === "Timeline") {
      delete a.days;
      delete a.deadline;
      delete a.schedule;
    }
    if (item.topic === "Budget") {
      delete a.budget;
      const next = inferAnswers({ text: "", review: [item] }).answers.currency;
      if (next && a.currency && next !== a.currency)
        setAnswer(tree, "currency", next);
    }
    delete item.fromPlan;
  }
  inferAnswers(brief);
}

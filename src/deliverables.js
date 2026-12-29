import { questions, formatAnswer, newInterview } from "./interview.js";
import { assess } from "./assessment.js";
import { dependencyIssue } from "./feasibility.js";
import { questionFor, reviewIssues } from "./questions.js";

export const documents = {
  brief: "Brief review",
  srs: "Software requirements specification",
  questionnaire: "Client questionnaire",
  milestones: "Development milestones",
};

const round = (n) => Math.round(n * 100) / 100;
const effortOnly = (q) => q.id === "otherHours" || q.id.endsWith("-hours");
const planning = (q) => q.section === "Delivery plan";
const pad = (n) => String(n).padStart(2, "0");

function dayLabel(start, day) {
  if (!start) return "Day " + day;
  const date = new Date(start);
  if (date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() + 2);
  if (date.getUTCDay() === 0) date.setUTCDate(date.getUTCDate() + 1);
  const weekends = Math.floor((date.getUTCDay() - 1 + day - 1) / 5);
  date.setUTCDate(date.getUTCDate() + day - 1 + 2 * weekends);
  return date.toISOString().split("T")[0];
}

// Allocate the base estimate once. Feature hours always stay with the work they describe.
export function milestones(tree, plan) {
  const a = tree.answers;
  const base = a.baseHours ?? 0;
  const design = round(base * 0.15),
    testing = round(base * 0.2);
  const stages = [
    [
      "Scope and design",
      "Approve the scope, screens and dependencies.",
      design,
    ],
    [
      "Core build",
      "Demonstrate the main user journey with representative data.",
      round(base - design - testing),
    ],
    [
      "Features and integrations",
      "Verify each selected feature, including failure cases.",
      0,
    ],
    [
      "Acceptance and release",
      "Run acceptance checks, resolve blockers and record sign-off.",
      testing,
    ],
  ].map(([name, goal, hours]) => ({ name, goal, hours, items: [] }));
  for (const line of plan.lines) {
    if (line.label === "Base build") continue;
    const stage =
      stages[
        /^(Palette design|Logo design|Font selection)$/.test(line.label)
          ? 0
          : /^(Hosting setup|Domain setup)$/.test(line.label)
            ? 3
            : 2
      ];
    stage.hours = round(stage.hours + line.hours);
    stage.items.push(line.label + " (" + line.hours + " h)");
  }
  const daily = a.people * a.hours;
  let elapsed = 0;
  for (const stage of stages) {
    const first = Math.floor(elapsed / daily) + 1;
    elapsed = round(elapsed + stage.hours);
    if (daily && stage.hours && a.baseHours !== undefined) {
      const last = Math.ceil(elapsed / daily);
      const start = a.schedule === "Start and deadline" ? a.start : undefined;
      stage.window =
        dayLabel(start, first) +
        (last > first ? " to " + dayLabel(start, last) : "");
    }
  }
  return stages.filter((stage, i) => i !== 2 || stage.items.length);
}

function clientQuestions(brief, rows) {
  const groups = new Map();
  const seen = new Set();
  let index = 0;
  function add(group, prompt) {
    const key = prompt.trim().toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(++index + ". " + prompt);
  }
  const a = brief.interview?.answers ?? {};
  for (const r of brief.review) {
    if (r.status === "Confirmed") continue;
    if (
      r.topic === "Budget" &&
      a.budget !== undefined &&
      a.currency &&
      (a.currency !== "Other" || a.currencyName)
    )
      continue;
    if (r.topic === "Timeline" && (a.days || a.deadline)) continue;
    add("Project decisions", questionFor(r));
  }
  for (const q of rows) {
    if (planning(q) || effortOnly(q)) continue;
    if (dependencyIssue(q)) {
      add(
        q.section,
        "How should we resolve this dependency? " + dependencyIssue(q),
      );
    } else if (q.answer === undefined) {
      const choices = q.options?.filter((value) => value !== "Base build only");
      add(
        q.section,
        (q.id === "features" ? "Which features do you need?" : q.prompt) +
          (choices ? " (" + choices.join(", ") + ")" : ""),
      );
    }
  }
  for (const entry of reviewIssues(brief)) {
    if (entry.state === "Conflict" && !entry.item)
      add("Conflicting requirements", entry.prompt);
  }
  return groups;
}

export function deliverable(brief, kind) {
  const sections = [];
  const add = (heading, lines) => {
    if (lines.length) sections.push({ heading, lines });
  };
  if (brief.analyzed === false) {
    add("Update required", [
      "The brief has changed. Analyze it again before generating this document.",
    ]);
    return sections;
  }
  const tree = brief.interview ?? newInterview();
  const rows = questions(tree);
  const { plan, clashes, summary } = assess(brief);
  const open = clientQuestions(brief, rows);
  if (kind === "questionnaire") {
    for (const [heading, lines] of open) add(heading, lines);
    if (!sections.length)
      add("Review complete", ["There are no outstanding client questions."]);
    return sections;
  }
  if (kind === "milestones") {
    add("Delivery estimate", [
      plan.summary + " · " + plan.status,
      ...plan.details.filter((line) => !line.startsWith("Still needed")),
    ]);
    const a = tree.answers;
    const missing = ["baseHours", "people", "hours"].filter(
      (key) => a[key] === undefined,
    );
    add("Planning assumptions", [
      "Base hours are split between design (15%), core development (65%) and acceptance (20%). Feature estimates are added once. Milestones can share a working day.",
      ...(missing.length
        ? [
            "Enter " +
              missing
                .map((id) => rows.find((q) => q.id === id).label)
                .join(", ") +
              " to schedule the work.",
          ]
        : []),
      ...(a.deadline ? ["Requested deadline · " + a.deadline] : []),
    ]);
    for (const [i, stage] of milestones(tree, plan).entries()) {
      add(pad(i + 1) + "  " + stage.name, [
        (stage.window ? stage.window + " · " : "") +
          stage.hours +
          " estimated hours" +
          (!a.baseHours ? " (base effort pending)" : ""),
        stage.goal,
        ...stage.items,
      ]);
    }
    add("Delivery risks", plan.issues);
    add(
      "Estimate still needs",
      plan.pending.map((q) => (q.label === "Follow-up" ? q.prompt : q.label)),
    );
    return sections;
  }
  add("Purpose and scope", [
    summary,
    brief.text.trim() || "Project description pending.",
  ]);
  const decisions = brief.review
    .filter((r) => r.status === "Confirmed")
    .map((r) => {
      const s = r.suggestion;
      const evidence = r.resolved
        ? r.answer
        : s?.status === "Confirmed" && s.start !== undefined
          ? brief.text.slice(s.start, s.end)
          : "";
      return (
        r.topic +
        (r.automatic ? " (from brief)" : "") +
        (evidence ? " - " + evidence : " - Confirmed")
      );
    });
  add("Project decisions", decisions);
  const features = rows.filter(
    (q) => !planning(q) && !effortOnly(q) && q.answer !== undefined,
  );
  const grouped = new Map();
  const tests = [];
  for (const [i, q] of features.entries()) {
    if (!grouped.has(q.section)) grouped.set(q.section, []);
    const ref = "REQ-" + String(i + 1).padStart(3, "0");
    const answer = formatAnswer(q.answer);
    const label = q.label === "Follow-up" ? q.prompt : q.label;
    const origin = tree.inferred.includes(q.id) ? " (from brief)" : "";
    grouped.get(q.section).push(ref + "   " + label + " - " + answer + origin);
    const checks = {
      methods:
        "Complete a test checkout with each supported method (" +
        answer +
        ") and verify that failed attempts create no paid order.",
      offline: "Verify order collection for " + answer + ".",
      feePercent:
        "Check that an order of 100 adds a fee of " +
        answer +
        " in project currency.",
      fixedFee:
        "Verify that two orders of different values each add " +
        answer +
        " in project currency.",
      login: "Verify successful and failed sign-in for " + answer + ".",
      alerts:
        "Trigger a configured event and verify delivery through " +
        answer +
        ".",
      dashboard:
        "Verify dashboard access for " +
        answer +
        " and reject unauthorized users.",
      responsive:
        "Review the " +
        answer.toLowerCase() +
        " layout at the agreed screen sizes.",
      pages:
        "Navigate to every listed page and check its content (" + answer + ").",
      colours: "Check the approved palette against " + answer + ".",
      destination:
        "Submit a valid enquiry and verify receipt in " + answer + ".",
    };
    if (checks[q.id]) tests.push(ref + "   " + checks[q.id]);
  }
  for (const [section, lines] of grouped) add(section + " requirements", lines);
  add(
    "Delivery constraints",
    rows
      .filter(
        (q) =>
          planning(q) &&
          q.answer !== undefined &&
          !["rate", "baseHours", "overhead", "people", "hours"].includes(q.id),
      )
      .map((q) => q.label + " - " + formatAnswer(q.answer)),
  );
  add(
    "Proposed acceptance checks",
    tests.length
      ? tests
      : ["Agree on measurable acceptance criteria with the project approver."],
  );
  add("Conflicts and dependencies", [
    ...clashes,
    ...rows.map(dependencyIssue).filter(Boolean),
  ]);
  add("Open decisions", [...open.values()].flat());
  return sections;
}

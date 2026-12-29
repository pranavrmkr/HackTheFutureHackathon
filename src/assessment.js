import { questions, newInterview } from "./interview.js";
import { feasibility, dependencyIssue } from "./feasibility.js";

// Detect hard constraints in project language, excluding questions and negated requests.
export function conflicts(brief, rows) {
  const statements = [
    brief.text,
    ...brief.review.filter((r) => r.resolved).map((r) => r.answer),
    ...rows.filter((q) => q.type === "text" && q.answer).map((q) => q.answer),
  ]
    .join("\n")
    .split(/[\n.!;,]+|\s+(?:but|yet|and)\s+/i)
    .filter((s) => !/\?|\b(?:maybe|optional|possibly|tbd)\b/i.test(s));
  const requires = (re) =>
    statements.some(
      (s) =>
        re.test(s) &&
        !/\b(?:never|no|not|without|avoid|exclude|disable|don['’]t)\b/i.test(s),
    );
  const says = (re) => statements.some((s) => re.test(s));
  const a = Object.fromEntries(rows.map((q) => [q.id, q.answer]));
  const issues = [];
  const offline =
    requires(/\b(?:offline[ -]only|entirely offline|only offline)\b/i) ||
    says(
      /\b(?:no (?:network|internet)(?: access)? allowed|never connect to the internet)\b/i,
    );
  if (
    offline &&
    (requires(
      /\b(?:real[ -]?time|live|instant)\b.{0,40}\b(?:cloud|sync|server|updates)\w*/i,
    ) ||
      a.reports?.includes("Live updates"))
  )
    issues.push(
      "Offline-only operation conflicts with live syncing. Allow a connection or queue updates until the device reconnects.",
    );
  const online =
    ["Online", "Both"].includes(a.payment) ||
    requires(/\b(?:online payments?|pay online|upi|stripe|razorpay)\b/i);
  if (
    online &&
    (offline ||
      a.payment === "Offline" ||
      says(/\b(?:no online payments?|cash only|offline payments? only)\b/i))
  )
    issues.push(
      "Online checkout conflicts with an offline or cash-only requirement. Decide when customers can pay online.",
    );
  if (
    (a.login ||
      requires(
        /\b(?:must (?:log|sign) in|mandatory login|login required)\b/i,
      )) &&
    says(
      /\b(?:no (?:user )?accounts?|guest[ -]only|no (?:login|sign[ -]?in) allowed)\b/i,
    )
  )
    issues.push(
      "Required sign-in conflicts with guest-only access. Identify which actions require an account.",
    );
  if (
    (a.responsive === "Desktop only" || requires(/\bdesktop[ -]only\b/i)) &&
    (a.responsive === "Responsive" ||
      requires(/\b(?:mobile[ -]friendly|responsive|support phones)\b/i))
  )
    issues.push(
      "Desktop-only scope conflicts with mobile support. Agree on the supported layouts.",
    );
  if (
    a.destination === "Site dashboard" &&
    !a.dashboard &&
    !a.features?.includes("Dashboard")
  )
    issues.push(
      "Form submissions need a dashboard. Add Dashboard to scope or choose another destination.",
    );
  if (a.gateway === "Undecided" && a.gatewayReady === "Yes")
    issues.push(
      "The gateway is marked ready before a provider was chosen. Confirm the selected gateway.",
    );
  for (const row of brief.review) {
    if (row.conflict && row.status === "Unclear")
      issues.push(row.topic + " — " + row.question);
  }
  return issues.filter(
    (message) =>
      !brief.review.some((item) => item.resolved && item.resolves === message),
  );
}

export function assess(brief) {
  const tree = brief.interview ?? newInterview();
  const rows = questions(tree);
  const plan = feasibility(tree);
  const clashes = conflicts(brief, rows);
  if (clashes.length) {
    plan.issues.unshift(...clashes);
    plan.status = "Needs changes";
  }
  const openReview = brief.review.filter((r) => r.status !== "Confirmed");
  const openTree = rows.filter(
    (q) => q.answer === undefined || dependencyIssue(q),
  );
  const total = brief.review.length + rows.length;
  const completed = total - openReview.length - openTree.length;
  const percent = Math.floor((100 * completed) / total);
  const coverage = completed + " of " + total + " checks covered";
  const summary = percent + "% complete · " + coverage;
  const remaining = [
    ...openReview.map((r) => r.topic),
    ...openTree.map((q) => (q.label === "Follow-up" ? q.prompt : q.label)),
  ];
  return {
    plan,
    clashes,
    percent,
    coverage,
    summary,
    remaining,
    ready:
      percent === 100 &&
      plan.status === "Fits the plan" &&
      brief.analyzed !== false,
  };
}

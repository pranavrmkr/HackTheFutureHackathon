import { questions } from "./interview.js";

const round = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const display = (value) =>
  value.toLocaleString("en-US", { maximumFractionDigits: 2 });

// Inclusive calendar range in UTC, with five productive days per complete week.
function workingDays(start, end) {
  const first = new Date(start);
  const span = (Date.parse(end) - first.getTime()) / 86400000 + 1;
  if (span <= 0) return -1;
  let days = Math.floor(span / 7) * 5;
  for (let i = 0; i < span % 7; i++) {
    const day = (first.getUTCDay() + i) % 7;
    if (day > 0 && day < 6) days++;
  }
  return days;
}

// Illustrative person-hours. Overrides are per brief and keyed by work item.
function breakdown(tree, a) {
  const lines = [];
  function add(label, hours, editable = true) {
    if (hours === undefined) return;
    const override = editable ? tree.estimates?.[label] : undefined;
    lines.push({
      label,
      hours: override ?? hours,
      defaultHours: hours,
      editable,
    });
  }
  add("Base build", a.baseHours, false);
  if (a.palette === "Create a palette") add("Palette design", 3);
  if (a.logo === "Design a logo") add("Logo design", 8);
  if (a.typography === "Designer chooses") add("Font selection", 2);
  if (a.responsive === "Responsive") add("Responsive layouts and testing", 8);
  if (a.content === "Create content") add("Copy and image preparation", 8);
  if (a.cms === "Yes") add("Content management", 12);
  if (a.forms === "Yes") add("Contact form", 4);
  if (a.destination === "CRM") add("CRM integration", 8);
  if (a.seo === "Basic SEO" || a.seo === "Keyword research")
    add("Search optimisation", a.seo === "Basic SEO" ? 4 : 10);
  if (a.hosting === "Set up hosting") add("Hosting setup", 4);
  if (a.domain === "New domain") add("Domain setup", 2);
  if (["Online", "Both"].includes(a.payment)) add("Online checkout", 16);
  for (const method of a.methods ?? []) add("Payment · " + method, 4);
  for (const method of a.offline ?? []) add("Collection · " + method, 4);
  if (a.feeType) add(a.feeType + " fee", a.feeType === "Fixed" ? 3 : 5);
  if (a.refundType)
    add("Refunds · " + a.refundType, a.refundType === "Full only" ? 6 : 12);
  for (const method of a.login ?? [])
    add("Sign-in · " + method, method === "Social account" ? 6 : 10);
  for (const provider of a.providers ?? []) add("Connect " + provider, 4);
  for (const channel of a.alerts ?? []) add("Alerts · " + channel, 6);
  for (const platform of a.platforms ?? []) add("Push · " + platform, 5);
  if (a.dashboard) add("Dashboard", 12);
  if (a.roles === "Yes") add("Role permissions", 8);
  for (const report of a.reports ?? [])
    add("Reports · " + report, report === "Live updates" ? 16 : 6);
  add("Additional scope", a.otherHours, false);
  for (const q of tree.extra) add(q.prompt, a[q.id + "-hours"], false);
  return lines;
}

export function feasibility(tree) {
  const rows = questions(tree);
  const pending = rows.filter((q) => q.answer === undefined);
  const a = Object.fromEntries(rows.map((q) => [q.id, q.answer]));
  const lines = breakdown(tree, a);
  const effort = round(lines.reduce((sum, line) => sum + line.hours, 0));
  const issues = [];
  for (const q of rows) if (websiteIssue(q)) issues.push(websiteIssue(q));
  const details = [];
  let days = a.days;
  if (a.start && a.deadline) days = workingDays(a.start, a.deadline);
  const daily = a.people * a.hours;
  const needed = daily ? Math.ceil(round(effort) / daily) : undefined;
  const capacity = daily && days >= 0 ? round(daily * days) : undefined;
  if (days < 0)
    issues.push(
      "The deadline is before the start. Correct the delivery dates.",
    );
  else if (days === 0)
    issues.push(
      "There are no weekdays in this range. Change the dates or enter working days directly.",
    );
  else if (capacity !== undefined) {
    details.push(
      "Schedule · " +
        needed +
        " working days needed out of " +
        days +
        " (" +
        display(capacity) +
        " person-hours available).",
    );
    if (effort > capacity)
      issues.push(
        "Short by " +
          display(round(effort - capacity)) +
          " person-hours. Add " +
          (needed - days) +
          " working day(s) or reduce scope.",
      );
  }
  if (a.start || a.deadline)
    details.push(
      "Dates include both endpoints and exclude weekends. Holidays are counted as workdays.",
    );
  const currency = a.currency === "Other" ? a.currencyName : a.currency;
  const money = (n) => currency + " " + display(n);
  const cost =
    a.rate !== undefined && a.overhead !== undefined
      ? round(effort * a.rate + a.overhead)
      : undefined;
  if (cost !== undefined && currency) {
    details.push(
      "Cost · " +
        money(cost) +
        " (" +
        display(effort) +
        " h × " +
        money(a.rate) +
        " + " +
        money(a.overhead) +
        " fixed).",
    );
    if (a.budget !== undefined) {
      const delta = round(a.budget - cost);
      if (delta < 0)
        issues.push(
          "Over budget by " +
            money(-delta) +
            ". Reduce scope or increase funding.",
        );
      else details.push("Budget remaining · " + money(delta) + ".");
    }
  }
  if (a.gateway === "Undecided")
    issues.push(
      "Choose a payment gateway and verify support for the selected methods.",
    );
  else if (a.gatewayReady === "No")
    issues.push(
      "Confirm merchant approval and support for the payment rules before launch.",
    );
  if (a.smsReady === "No")
    issues.push(
      "Set up an SMS provider for phone sign-in or change the login method.",
    );
  if (a.alertSms === "No")
    issues.push("Arrange messaging access for SMS alerts or change channels.");
  const status = issues.length
    ? "Needs changes"
    : pending.length
      ? "Incomplete"
      : "Fits the plan";
  const summary =
    (pending.length ? "Partial estimate" : "Estimated work") +
    " · " +
    display(effort) +
    " person-hours";
  if (pending.length)
    details.push(
      "Still needed · " + pending.map((q) => q.label).join(", ") + ".",
    );
  return {
    status,
    summary,
    details,
    issues,
    lines,
    pending,
    effort,
    days,
    capacity,
    needed,
    cost,
  };
}

const dependencies = {
  palette: [
    "Decide later",
    "Agree on a colour scheme before approving the design.",
  ],
  logo: ["Waiting for files", "Request the logo files or choose a text logo."],
  content: [
    "Waiting on client",
    "Agree on a date for the client to supply copy and images.",
  ],
  hosting: ["Undecided", "Choose a hosting provider before deployment."],
  crmReady: ["No", "Arrange CRM access or choose another form destination."],
  hostReady: ["No", "Arrange deployment access with the hosting provider."],
  dnsReady: ["No", "Arrange permission to update the domain records."],
  registered: ["No", "Register the domain before scheduling launch."],
};
export function websiteIssue(q) {
  const rule = dependencies[q.id];
  return rule && q.answer === rule[0] ? rule[1] : undefined;
}

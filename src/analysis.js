// Suggestions are deliberately conservative. A topic mention alone is not a decision.
const unresolved =
  /\b(?:tbd|tbc|unknown|unsure|uncertain|undecided|unconfirmed|unspecified|pending|maybe|possibly|ideally|roughly|tentative|around|approximately|flexible|to be (?:decided|determined|confirmed)|not (?:yet )?(?:set|decided|confirmed|final|specified)|no (?:fixed )?(?:budget|deadline|timeline)|asap)\b|\?/i;
const date =
  /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}[.-]\d{1,2}[.-]\d{2,4}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:\d+|one|two|three|four|five|six|eight|ten|twelve)\s+(?:business )?(?:days?|weeks?|months?))\b/i;
const money =
  /(?:[$€£₹¥]|\b(?:usd|inr|gbp|eur|cad|aud|rs\.?))\s*\d[\d,.]*|\b\d[\d,.]*[km]?\s*(?:dollars?|pounds?|rupees?|euros?|usd|inr|gbp|eur|cad|aud)\b/i;
const deliverable =
  /\b(?:web\s?site|app|application|dashboard|logo|branding|prototype|report|campaign|brochure|video|illustrations?|pages?|portal|store|platform|wireframes?|api|integration|newsletter|redesign|mockups?)\b/i;
const rules = {
  Deliverables: {
    match:
      /\b(?:scope|deliverables?|build|create|design|develop|produce|redesign|implement|deliver)\b/i,
    evidence: deliverable,
    detail: "A specific output is named.",
    unclear: "The expected output needs a clearer description.",
  },
  Timeline: {
    match:
      /\b(?:deadline|timeline|schedule|due|launch|go live|go-live|milestone|delivery|turnaround|asap|finish|release|ship|complete)\b/i,
    evidence: date,
    detail: "The brief gives a date or duration.",
    unclear: "Ask for a firm deadline or duration.",
  },
  Budget: {
    match:
      /\b(?:budget|funding|costs?|price|spend|fee|payment|pricing|quote|estimate)\b/i,
    evidence: money,
    detail: "The brief names an amount and currency.",
    unclear: "The amount or currency needs confirmation.",
  },
  Approval: {
    match:
      /\b(?:approv(?:e|er|ers|es|al|ed|als|ing)|sign[ -]?off|signs off|decision[ -]maker|final say|stakeholders?|reviewer)\b/i,
    evidence:
      /\b(?:[a-z][\w'-]* (?:will |must |can |shall )?(?:approve[s]?|signs? off|has final say)|(?:approved|signed off|approval|sign[ -]?off) (?:by|from|with) [a-z]|(?:approver|approval|sign[ -]?off|decision[ -]maker)\s*[:=-]\s*[a-z])/i,
    detail: "A person or role appears to own approval.",
    unclear: "Identify who has final approval.",
  },
};

function classify(topic, line) {
  const rule = Object.hasOwn(rules, topic) ? rules[topic] : null;
  let clear = false;
  let detail = "The brief specifies a value for this requirement.";
  let unclear = "The requirement is mentioned but needs a decision.";
  if (rule) {
    const evidence = rule.evidence.test(line);
    const mentioned = rule.match.test(line);
    if (!mentioned && !evidence) return;
    if (topic === "Approval" && !mentioned) return;
    clear = evidence;
    if (
      topic === "Approval" &&
      /\b(?:who|someone|somebody|they|we|to|need)\s+(?:will\s+)?(?:approve|sign off)|\b(?:needs?|requires?|awaiting|pending|for|to)\s+sign[ -]?off\b/i.test(
        line,
      )
    )
      clear = false;
    // Customer payment terms and return windows are not project constraints.
    if (
      topic === "Timeline" &&
      !mentioned &&
      /\b(?:refunds?|returns?|trial|retention|warranty)\b/i.test(line)
    )
      return;
    if (
      topic === "Budget" &&
      !/\b(?:budget|funding|project cost)\b/i.test(line) &&
      /\b(?:per (?:month|item|hour|order|transaction)|subscription|ticket|revenue|retail|surcharges?|processing fees?|extra fees?|refunds?)\b/i.test(
        line,
      )
    )
      return;
    detail = rule.detail;
    unclear = rule.unclear;
  } else {
    const lower = line.toLowerCase();
    const key = topic.toLowerCase();
    const at = lower.indexOf(key);
    if (at < 0) return;
    const rest = lower.slice(at + key.length);
    if (
      /[\p{L}\p{N}]/u.test(lower[at - 1] ?? "") ||
      /^[\p{L}\p{N}]/u.test(rest)
    )
      return;
    clear =
      /^\s*(?:[:=-]|is\b|will be\b|must be\b|on\b|via\b)\s*[\p{L}\p{N}]/u.test(
        rest,
      );
  }
  if (
    unresolved.test(line) ||
    /\b(?:not|never|cancelled|excluded|out of scope)\b/i.test(line)
  )
    clear = false;
  return {
    status: clear ? "Confirmed" : "Unclear",
    reason: clear ? detail : unclear,
  };
}

// Keep UTF-16 offsets so the editor can select the exact source, including emoji.
export function analyze(text, topics) {
  const lines = Array.from(
    text.matchAll(/\S.*?(?:(?<=[.!?;])(?=\s)|(?=\r?\n|$))/gm),
    (match) => ({ line: match[0].trimEnd(), start: match.index }),
  );
  return topics.map((topic) => {
    const hits = [];
    for (const { line, start } of lines) {
      const verdict = classify(topic, line);
      if (verdict) hits.push({ ...verdict, start, end: start + line.length });
    }
    if (!hits.length)
      return {
        status: "Missing",
        reason: "No matching detail found in the brief.",
      };
    const definite = hits.filter((hit) => hit.status === "Confirmed");
    if ((topic === "Budget" || topic === "Timeline") && definite.length) {
      const pattern = new RegExp(rules[topic].evidence, "gi");
      const values = new Set(
        definite.flatMap((hit) =>
          text
            .slice(hit.start, hit.end)
            .match(pattern)
            .map((value) => value.toLowerCase().replace(/[.,]+$/, "")),
        ),
      );
      if (values.size > 1)
        return {
          ...definite[0],
          status: "Unclear",
          reason:
            topic === "Budget"
              ? "Several amounts appear. Check the total budget."
              : "Several dates or durations appear. Check the final deadline.",
        };
    }
    return definite[0] ?? hits[0];
  });
}

export function applyAnalysis(brief) {
  const suggestions = analyze(
    brief.text,
    brief.review.map((row) => row.topic),
  );
  brief.review.forEach((row, index) => {
    if (row.gemini && row.suggestion) return;
    row.suggestion = suggestions[index];
    if (row.status === "Unreviewed" || row.automatic) {
      row.status = row.suggestion.status;
      row.automatic = true;
    }
  });
  brief.analyzed = true;
}

export function invalidateAnalysis(brief) {
  for (const row of brief.review) {
    if (row.resolves) delete row.resolves;
    if (row.gemini) {
      delete row.gemini;
      delete row.conflict;
      if (!row.resolved && row.status === "Unclear") row.status = "Unreviewed";
    }
    if (row.automatic) row.status = "Unreviewed";
    delete row.suggestion;
    delete row.automatic;
  }
  brief.analyzed = false;
}

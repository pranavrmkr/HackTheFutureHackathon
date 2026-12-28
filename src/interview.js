// Children are reachable only while their parent's saved answer enables them.
const choose = (id, label, prompt, options, children = []) => ({
  id,
  label,
  prompt,
  options,
  children,
  type: "choice",
});
const many = (...args) => ({ ...choose(...args), type: "multi" });
const number = (id, label, prompt, min = 0, max = 1000000000, step = 0.01) => ({
  id,
  label,
  prompt,
  type: "number",
  min,
  max,
  step,
});
const free = (id, label, prompt) => ({ id, label, prompt, type: "text" });
const yesNo = (id, label, prompt, children = []) =>
  choose(id, label, prompt, ["Yes", "No"], children);
const when = (value, node) => ({ ...node, when: value });
const online = (node) => when(["Online", "Both"], node);

const payments = choose(
  "payment",
  "Payment type",
  "How should customers pay?",
  ["Online", "Offline", "Both"],
  [
    online(
      many(
        "methods",
        "Online methods",
        "Which online payment methods should customers be able to use?",
        ["Cards", "UPI", "Net banking", "Wallets", "Bank transfer", "Other"],
        [
          when(
            "Other",
            free(
              "otherMethod",
              "Other method",
              "Which other payment method should we support?",
            ),
          ),
        ],
      ),
    ),
    online(
      choose(
        "gateway",
        "Payment gateway",
        "Which gateway will process payments?",
        ["Razorpay", "Stripe", "Other", "Undecided"],
        [
          when(
            "Other",
            free(
              "gatewayName",
              "Gateway name",
              "Which provider do you plan to use?",
            ),
          ),
        ],
      ),
    ),
    online(
      yesNo("fees", "Extra fees", "Should customers pay an extra fee?", [
        when(
          "Yes",
          choose(
            "feeType",
            "Fee calculation",
            "How should we calculate the fee?",
            ["Fixed", "Percentage"],
            [
              when(
                "Fixed",
                number(
                  "fixedFee",
                  "Fee per order",
                  "How much per order in the project currency?",
                  0.01,
                ),
              ),
              when(
                "Percentage",
                number(
                  "feePercent",
                  "Fee percentage",
                  "What percentage of the order should we charge?",
                  0.01,
                  100,
                ),
              ),
            ],
          ),
        ),
      ]),
    ),
    online(
      yesNo("refunds", "Refunds", "Will the system handle refunds?", [
        when(
          "Yes",
          choose(
            "refundType",
            "Refund type",
            "Which refunds should be possible?",
            ["Full only", "Full and partial"],
          ),
        ),
        when(
          "Yes",
          number(
            "refundDays",
            "Refund window",
            "How many days after purchase can a refund be requested?",
            0,
            3650,
            1,
          ),
        ),
      ]),
    ),
    online(
      yesNo(
        "gatewayReady",
        "Gateway readiness",
        "Is the merchant account approved for the selected methods, fees and refund policy?",
      ),
    ),
    when(
      ["Offline", "Both"],
      many(
        "offline",
        "Offline methods",
        "How will offline payments be collected?",
        ["Cash on delivery", "At pickup", "In person"],
      ),
    ),
  ],
);

const accounts = many(
  "login",
  "Sign-in methods",
  "How will users sign in?",
  ["Email and password", "Phone code", "Social account"],
  [
    when(
      "Social account",
      many(
        "providers",
        "Social providers",
        "Which providers should users be able to choose?",
        ["Google", "Apple", "Microsoft"],
      ),
    ),
    when(
      "Phone code",
      yesNo("smsReady", "SMS provider", "Is an SMS provider account ready?"),
    ),
  ],
);
const alerts = many(
  "alerts",
  "Channels",
  "Where should notifications arrive?",
  ["Email", "SMS", "Push", "In app"],
  [
    when(
      "Push",
      many(
        "platforms",
        "Push targets",
        "Which devices should receive push notifications?",
        ["Web browser", "Android", "iOS"],
      ),
    ),
    when(
      "SMS",
      yesNo(
        "alertSms",
        "Messaging account",
        "Is a messaging provider available for SMS alerts?",
      ),
    ),
  ],
);
const dashboard = many(
  "dashboard",
  "Dashboard access",
  "Who uses the dashboard?",
  ["Customers", "Staff", "Administrators"],
  [
    when(
      ["Staff", "Administrators"],
      yesNo(
        "roles",
        "Access control",
        "Should staff have different permissions?",
      ),
    ),
  ],
);

const website = [
  choose(
    "palette",
    "Colour scheme",
    "How should we choose the website colours?",
    ["Use existing colours", "Create a palette", "Decide later"],
    [
      when(
        "Use existing colours",
        free(
          "colours",
          "Brand colours",
          "Which colour names or hex codes should we use?",
        ),
      ),
      when(
        "Create a palette",
        free(
          "mood",
          "Visual direction",
          "What mood, colours or reference sites should guide the design?",
        ),
      ),
    ],
  ),
  choose("logo", "Logo", "What logo should the site use?", [
    "Provided",
    "Design a logo",
    "Text only",
    "Waiting for files",
  ]),
  choose(
    "typography",
    "Typography",
    "Who chooses the fonts?",
    ["Use brand fonts", "Designer chooses"],
    [
      when(
        "Use brand fonts",
        free(
          "fonts",
          "Brand fonts",
          "Which fonts are approved for headings and body text?",
        ),
      ),
    ],
  ),
  free("pages", "Pages", "Which pages should be ready at launch?"),
  choose("responsive", "Mobile layout", "Which layouts should we support?", [
    "Responsive",
    "Desktop only",
    "Mobile only",
  ]),
  choose("content", "Copy and images", "Who supplies the copy and images?", [
    "Materials ready",
    "Waiting on client",
    "Create content",
  ]),
  yesNo(
    "cms",
    "Content management",
    "Should the client edit content without code?",
    [
      when(
        "Yes",
        free(
          "editable",
          "Editable sections",
          "Which pages or sections should be editable?",
        ),
      ),
    ],
  ),
  yesNo(
    "forms",
    "Contact forms",
    "Do visitors need a contact or enquiry form?",
    [
      when(
        "Yes",
        choose(
          "destination",
          "Form destination",
          "Where should submissions go?",
          ["Email inbox", "CRM", "Site dashboard"],
          [
            when(
              "CRM",
              yesNo(
                "crmReady",
                "CRM access",
                "Is integration access to the CRM available?",
              ),
            ),
          ],
        ),
      ),
    ],
  ),
  choose(
    "seo",
    "Search visibility",
    "How much search optimisation is needed?",
    ["Basic SEO", "Keyword research", "Keep private"],
  ),
  choose(
    "hosting",
    "Hosting",
    "Where will the website run?",
    ["Existing hosting", "Set up hosting", "Undecided"],
    [
      when(
        "Existing hosting",
        yesNo(
          "hostReady",
          "Hosting access",
          "Does the team have deployment access?",
        ),
      ),
    ],
  ),
  choose(
    "domain",
    "Domain",
    "What is the plan for the web address?",
    ["Existing domain", "New domain", "Use host address"],
    [
      when(
        "Existing domain",
        yesNo(
          "dnsReady",
          "Domain access",
          "Can the team update the domain records?",
        ),
      ),
      when(
        "New domain",
        yesNo(
          "registered",
          "Domain registration",
          "Has the new domain been registered?",
        ),
      ),
    ],
  ),
];

export const scope = many(
  "features",
  "Scope",
  "Which areas should we cover beyond the base build?",
  [
    "Website",
    "Payments",
    "Sign-in",
    "Notifications",
    "Dashboard",
    "Other",
    "Base build only",
  ],
  [
    ...website.map((node) => when("Website", node)),
    when("Payments", payments),
    when("Sign-in", accounts),
    when("Notifications", alerts),
    when(
      "Notifications",
      free(
        "events",
        "Notification triggers",
        "Which events should trigger a notification?",
      ),
    ),
    when("Dashboard", dashboard),
    when(
      "Dashboard",
      many(
        "reports",
        "Reporting",
        "Which reporting tools should be included?",
        ["Overview", "Charts", "CSV export", "Live updates"],
      ),
    ),
    when(
      "Other",
      free("other", "Additional scope", "What else should the system do?"),
    ),
    when(
      "Other",
      number(
        "otherHours",
        "Other work",
        "How many additional person-hours should we allow for this scope?",
      ),
    ),
  ],
);

export const planning = [
  number(
    "baseHours",
    "Base build",
    "How many person-hours will the base build take, excluding the extras listed here?",
    1,
    1000000,
  ),
  number(
    "people",
    "Team size",
    "How many people are available for delivery?",
    1,
    10000,
    1,
  ),
  number(
    "hours",
    "Daily capacity",
    "How many productive hours per person per working day?",
    0.25,
    24,
    0.25,
  ),
  choose(
    "schedule",
    "Schedule",
    "How should we measure the time available?",
    ["Working days", "Start and deadline"],
    [
      when(
        "Working days",
        number(
          "days",
          "Working days",
          "How many working days do you have?",
          1,
          10000,
          1,
        ),
      ),
      when("Start and deadline", {
        id: "start",
        label: "Start date",
        prompt: "When can work start?",
        type: "date",
      }),
      when("Start and deadline", {
        id: "deadline",
        label: "Deadline",
        prompt: "When must delivery be complete?",
        type: "date",
      }),
    ],
  ),
  choose(
    "currency",
    "Currency",
    "Which currency applies to the project budget and hourly rate?",
    ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "Other"],
    [
      when(
        "Other",
        free(
          "currencyName",
          "Currency code",
          "What currency code should we use?",
        ),
      ),
    ],
  ),
  number("budget", "Budget", "What is the total available budget?"),
  number(
    "rate",
    "Hourly rate",
    "What is the blended cost per person-hour in that currency?",
    0.01,
  ),
  number(
    "overhead",
    "Other costs",
    "What fixed costs should we include for licenses, hosting or vendors? Enter 0 if none.",
  ),
];

export function newInterview() {
  return { answers: {}, inferred: [], extra: [] };
}

// Validate the saved structure before traversing user-defined parent links.
export function validInterview(tree) {
  if (
    !tree?.answers ||
    typeof tree.answers !== "object" ||
    Array.isArray(tree.answers) ||
    !Array.isArray(tree.inferred) ||
    !Array.isArray(tree.extra) ||
    tree.extra.length > 24
  )
    return false;
  const ids = new Set();
  for (const q of tree.extra) {
    if (
      typeof q?.id !== "string" ||
      !/^ai-[a-f0-9-]{36}$/.test(q.id) ||
      ids.has(q.id) ||
      typeof q.prompt !== "string" ||
      typeof q.parent !== "string" ||
      (q.parent.startsWith("ai-") && !ids.has(q.parent))
    )
      return false;
    ids.add(q.id);
  }
  const rows = questions(tree);
  return (
    rows.every((q) => q.answer === undefined || validAnswer(q, q.answer)) &&
    tree.extra.every((q) => rows.some((row) => q.id === row.id)) &&
    Object.values(tree.estimates ?? {}).every(
      (n) => Number.isFinite(n) && n >= 0 && n <= 1000000,
    )
  );
}
function enabled(when, value) {
  if (!when) return true;
  return [when].flat().some((v) => [value].flat().includes(v));
}

export function questions(tree) {
  const rows = [];
  function visit(node, section, parent = null, depth = 0) {
    const answer = tree.answers[node.id];
    rows.push({ ...node, section, parent, depth, answer });
    if (answer === undefined) return;
    for (const child of node.children ?? []) {
      if (enabled(child.when, answer))
        visit(
          child,
          node.id === "features" ? child.when : section,
          node.id,
          depth + 1,
        );
    }
    for (const follow of tree.extra.filter((q) => q.parent === node.id)) {
      visit(
        {
          ...free(follow.id, "Follow-up", follow.prompt),
          children: [
            number(
              follow.id + "-hours",
              "Follow-up effort",
              "How many extra person-hours does this answer add? Enter 0 if already covered.",
            ),
          ],
        },
        section,
        node.id,
        depth + 1,
      );
    }
  }
  visit(scope, "Scope");
  for (const node of planning) visit(node, "Delivery plan");
  return rows;
}

export function validAnswer(node, value) {
  switch (node.type) {
    case "multi":
      return (
        Array.isArray(value) &&
        value.length > 0 &&
        new Set(value).size === value.length &&
        value.every((v) => node.options.includes(v)) &&
        (!value.includes("Base build only") || value.length === 1)
      );
    case "choice":
      return node.options.includes(value);
    case "number":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= node.min &&
        value <= node.max &&
        Math.abs(value / node.step - Math.round(value / node.step)) < 0.0001
      );
    case "date":
      return (
        typeof value === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(value) &&
        !isNaN(Date.parse(value)) &&
        new Date(value).toISOString().slice(0, 10) === value
      );
    case "text":
      return typeof value === "string" && !!value.trim() && value.length <= 500;
  }
  return false;
}

export function setAnswer(tree, id, value) {
  const before = questions(tree);
  const node = before.find((q) => q.id === id);
  if (!node || !validAnswer(node, value))
    throw Error("Choose a valid answer before continuing.");
  if (JSON.stringify(node.answer) !== JSON.stringify(value)) {
    if (
      ["currency", "currencyName"].includes(id) &&
      node.answer !== undefined
    ) {
      for (const key of ["budget", "rate", "overhead", "fixedFee"])
        delete tree.answers[key];
      if (tree.answers.feeType === "Fixed") delete tree.answers.gatewayReady;
    }
    // Generated prompts are tied to a particular answer, even if their parent stays visible.
    tree.extra = tree.extra.filter((q) => q.parent !== id);
    if (id.startsWith("ai-")) delete tree.answers[id + "-hours"];
    if (
      node.section === "Payments" &&
      !["gatewayReady", "offline", "payment"].includes(id)
    )
      delete tree.answers.gatewayReady;
  }
  tree.answers[id] = value;
  if (["budget", "rate", "overhead", "fixedFee"].includes(id))
    tree.inferred = tree.inferred.filter((key) => key !== "currency");
  // A saved child confirms the inferred choices that made it reachable.
  for (let q = node; q; q = before.find((row) => row.id === q.parent))
    tree.inferred = tree.inferred.filter((key) => key !== q.id);
  prune(tree);
}

function prune(tree) {
  const visible = new Set(questions(tree).map((q) => q.id));
  for (const key of Object.keys(tree.answers))
    if (!visible.has(key)) delete tree.answers[key];
  tree.extra = tree.extra.filter((q) => visible.has(q.id));
  tree.inferred = tree.inferred.filter((key) => visible.has(key));
}

export function removeFollowUp(tree, id) {
  tree.extra = tree.extra.filter((q) => q.id !== id);
  prune(tree);
}

export function addFollowUp(tree, parent, prompt) {
  const rows = questions(tree);
  const target = rows.find((q) => q.id === parent && q.answer !== undefined);
  if (!target || target.depth >= 8 || tree.extra.length >= 24)
    throw Error(
      "Choose another answered requirement or finish the current branch.",
    );
  const cleaned = prompt.trim();
  if (
    !/^[^?\r\n]+\?$/.test(cleaned) ||
    cleaned.length < 10 ||
    cleaned.length > 220 ||
    rows.some((q) => q.prompt.toLowerCase() === cleaned.toLowerCase())
  )
    throw Error("Enter one new question ending in a question mark.");
  const id = "ai-" + crypto.randomUUID();
  setAnswer(tree, parent, target.answer);
  tree.extra.push({ id, parent, prompt: cleaned });
  return id;
}

export function formatAnswer(value) {
  return Array.isArray(value) ? value.join(", ") : String(value);
}

// Recompute only values inferred from the source. Explicit interview answers win.
export function inferAnswers(brief) {
  const tree = (brief.interview ??= newInterview());
  const old = { ...tree.answers };
  for (const id of tree.inferred) delete tree.answers[id];
  tree.inferred = [];
  const source = [
    brief.text,
    ...brief.review
      .filter((row) => row.resolved)
      .map((row) => row.topic + ": " + row.answer),
  ].join("\n");
  const positive = source
    .split(/[\n!?;,]+|\.(?!\d)|\s+(?:but|and)\s+(?=no\b)/i)
    .filter(
      (s) =>
        !/\b(no|not|never|without|exclude|maybe|tbd|undecided|possibly|unsure)\b/i.test(
          s,
        ),
    )
    .join("\n");
  const matches = (pairs) =>
    pairs.filter(([, re]) => re.test(positive)).map(([key]) => key);
  const detected = matches([
    [
      "Website",
      /\b(web\s?sites?|landing pages?|online stores?|web pages?|e-?commerce sites?|portfolio sites?|site redesign|build (?:a |the )?site)\b/i,
    ],
    [
      "Payments",
      /\b(payments?|checkout|upi|stripe|razorpay|cash on delivery)\b/i,
    ],
    ["Sign-in", /\b(sign[ -]?in|log[ -]?in|authentication)\b/i],
    ["Notifications", /\b(notifications?|alerts?)\b/i],
    ["Dashboard", /\bdashboards?\b/i],
  ]);
  const methods = matches([
    ["Cards", /\bcards?\b/i],
    ["UPI", /\bupi\b/i],
    ["Net banking", /net banking/i],
    ["Wallets", /\bwallets?\b/i],
  ]);
  const gateways = matches([
    ["Stripe", /\bstripe\b/i],
    ["Razorpay", /\brazorpay\b/i],
  ]);
  const online =
    methods.length ||
    gateways.length ||
    /online payments?|pay online/i.test(positive);
  const offline = /cash on delivery|offline payments?|pay offline/i.test(
    positive,
  );
  const values = {
    features: detected.length ? detected : undefined,
    ...websiteAnswers(source, positive),
    payment:
      online && offline
        ? "Both"
        : online
          ? "Online"
          : offline
            ? "Offline"
            : undefined,
    gateway: gateways.length === 1 ? gateways[0] : undefined,
    methods: methods.length ? methods : undefined,
    offline: /cash on delivery/i.test(positive)
      ? ["Cash on delivery"]
      : undefined,
    fees: /\bno (?:extra |additional )?(?:fees?|surcharge)\b/i.test(source)
      ? "No"
      : undefined,
    refunds: /\bno refunds?\b/i.test(source) ? "No" : undefined,
  };
  const timeline = brief.review.find((r) => r.topic === "Timeline");
  const budget = brief.review.find((r) => r.topic === "Budget");
  const percentage = positive.match(
    /\b(\d+(?:\.\d{1,2})?)\s*%\s+(?:(?:extra|additional|processing|convenience)\s+)?(?:fee|surcharge)\b/i,
  );
  if (
    percentage &&
    !values.fees &&
    !positive.includes(" or ") &&
    Number(percentage[1]) > 0 &&
    Number(percentage[1]) <= 100
  ) {
    values.fees = "Yes";
    values.feeType = "Percentage";
    values.feePercent = Number(percentage[1]);
  }
  const window = positive.match(
    /\brefunds?\s+(?:allowed\s+)?within\s+(\d+)\s+days?\b/i,
  );
  if (window && !values.refunds) {
    values.refunds = "Yes";
    values.refundDays = Number(window[1]);
  }
  function evidence(row) {
    if (row?.status !== "Confirmed") return "";
    if (row.resolved) return row.answer;
    const s = row.suggestion;
    return s?.status === "Confirmed" ? brief.text.slice(s.start, s.end) : "";
  }
  const days = evidence(timeline).match(
    /\b(\d+)\s+(?:working |business )?days?\b/i,
  );
  const deadline = evidence(timeline).match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (
    deadline &&
    validAnswer({ type: "date" }, deadline[1]) &&
    !/\bstart/i.test(evidence(timeline))
  ) {
    values.schedule = "Start and deadline";
    values.deadline = deadline[1];
  } else if (days) {
    values.schedule = "Working days";
    values.days = Number(days[1]);
  }
  const amount = evidence(budget).match(
    /(USD|INR|GBP|EUR|CAD|AUD|[$₹£€])\s*([\d,]+(?:\.\d+)?)([km])?\b|\b([\d,]+(?:\.\d+)?)([km])?\s*(USD|INR|GBP|EUR|CAD|AUD)\b/i,
  );
  if (amount) {
    const currency = (amount[1] || amount[6]).toUpperCase();
    values.currency =
      { "₹": "INR", "£": "GBP", "€": "EUR", $: "USD" }[currency] ?? currency;
    if (!tree.answers.currency || tree.answers.currency === values.currency)
      values.budget =
        Number((amount[2] || amount[4]).replaceAll(",", "")) *
        ({ k: 1000, m: 1000000 }[
          (amount[3] || amount[5] || "").toLowerCase()
        ] ?? 1);
  }
  for (const [id, value] of Object.entries(values)) {
    const node = questions(tree).find((q) => q.id === id);
    if (node && node.answer === undefined && validAnswer(node, value)) {
      tree.answers[id] = value;
      tree.inferred.push(id);
    }
  }
  prune(tree);
  if (
    [
      "methods",
      "fees",
      "feeType",
      "feePercent",
      "refunds",
      "refundDays",
      "gateway",
    ].some((id) => JSON.stringify(old[id]) !== JSON.stringify(tree.answers[id]))
  )
    delete tree.answers.gatewayReady;
  return tree;
}

function websiteAnswers(source, positive) {
  const values = {};
  const colours =
    positive.match(/#[\da-f]{6}\b|#[\da-f]{3}\b/gi) ??
    positive.match(
      /\b(?:navy|blue|black|white|teal|green|red|orange|yellow|purple|pink|grey|gray|ivory|beige|gold)\b/gi,
    );
  if (
    colours &&
    (colours[0].startsWith("#") ||
      /\b(?:colou?rs?|palette|theme|scheme)\b/i.test(positive))
  ) {
    values.palette = "Use existing colours";
    values.colours = [...new Set(colours)].join(", ");
  }
  if (
    /\b(?:responsive|mobile[ -]friendly|work well on phones)\b/i.test(positive)
  )
    values.responsive = "Responsive";
  if (/\bdesktop only\b/i.test(positive)) values.responsive = "Desktop only";
  if (/\b(?:contact|enquiry|inquiry) forms?\b/i.test(positive))
    values.forms = "Yes";
  if (/\bno (?:contact )?forms?\b/i.test(source)) values.forms = "No";
  if (/\b(?:cms|wordpress)\b/i.test(positive)) values.cms = "Yes";
  if (/\bno cms\b/i.test(source)) values.cms = "No";
  if (/\bbasic seo\b/i.test(positive)) values.seo = "Basic SEO";
  if (/\b(?:existing|own|our) hosting\b/i.test(positive))
    values.hosting = "Existing hosting";
  if (/\b(?:existing|own|our) domain\b/i.test(positive))
    values.domain = "Existing domain";
  if (
    /\b(?:logo (?:is )?(?:ready|provided)|provide (?:the |a )?logo)\b/i.test(
      positive,
    )
  )
    values.logo = "Provided";
  const pages = source.match(/\bpages?\s*:\s*([^.!?\r\n]{2,300})/i);
  if (pages && !/\b(?:tbd|unsure|unknown)\b/i.test(pages[1]))
    values.pages = pages[1].trim();
  return values;
}

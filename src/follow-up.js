import { addFollowUp, formatAnswer, questions } from "./interview.js";

export function contextFor(brief, id) {
  const rows = questions(brief.interview);
  const focus = rows.find((q) => q.id === id);
  const known = rows.filter(
    (q) =>
      q !== focus &&
      q.answer !== undefined &&
      q.section !== "Delivery plan" &&
      q.type !== "number",
  );
  const describe = (q) => q.prompt + " " + formatAnswer(q.answer);
  const pending = rows
    .filter((q) => q.section === focus.section && q.answer === undefined)
    .map((q) => q.prompt);
  const decisions = brief.review
    .filter((row) => row.resolved)
    .map((row) => row.topic + " — " + row.answer);
  return [
    "Brief: " + brief.text.slice(0, 480),
    "Known answers: " +
      [...decisions, ...known.map(describe)].join("\n").slice(-500),
    "Already queued: " + pending.join(" ").slice(0, 300),
    "Last requirement: " + describe(focus).slice(-600),
  ].join("\n");
}

// Local prompts cover common exceptions even with no API key.
export function localQuestion(tree, id) {
  const a = tree.answers;
  const value = formatAnswer(a[id]);
  let prompt;
  if (id === "methods")
    prompt =
      "What should happen if a " +
      value.split(", ")[0] +
      " payment fails or is submitted twice?";
  if (id === "fees" && value === "Yes")
    prompt = "When should the extra fee be shown to customers?";
  if (id === "refundType")
    prompt = "Who can approve refunds and how will customers be notified?";
  if (id === "login")
    prompt =
      "How should users recover access if their sign-in method stops working?";
  if (id === "alerts")
    prompt =
      "Can users opt out of these notifications and which ones are mandatory?";
  if (id === "colours")
    prompt = "Which of these colours should be used for primary actions?";
  if (id === "destination")
    prompt =
      "Who follows up if a contact form submission fails to reach its destination?";
  if (id === "cms" && value === "Yes")
    prompt =
      "Should content changes be published immediately or reviewed first?";
  if (id === "reports" && a.reports.includes("Live updates"))
    prompt = "How long can displayed data lag behind the source?";
  if (id === "other" || id.startsWith("ai-")) {
    if (/upload|attachment|image|photo/i.test(value))
      prompt = "Which file types and upload sizes should be accepted?";
    else if (/book|reserv|rent|appointment/i.test(value))
      prompt =
        "How should simultaneous requests for the same time slot be handled?";
    else if (/search|filter/i.test(value))
      prompt = "What should users see if their search returns no results?";
  }
  return tree.extra.some((q) => q.prompt === prompt) ? undefined : prompt;
}

export function suggestion(text) {
  const question = text.trim().split("?")[0].trim() + "?";
  if (
    !text.includes("?") ||
    question.length < 10 ||
    question.length > 220 ||
    /\b(?:passwords?|login details|credentials?|secrets?|api keys?|card numbers?|cvv|social security|address|e-?mail address|phone numbers?)\b|https?:|www\./i.test(
      question,
    )
  )
    return "";
  return question;
}

export function followUpEditor(brief, preferred, added, afterSave, automatic) {
  const tree = brief.interview;
  const parents = questions(tree).filter(
    (q) =>
      q.answer !== undefined &&
      q.section !== "Delivery plan" &&
      q.depth < 8 &&
      !q.id.endsWith("-hours"),
  );
  if (!parents.length || tree.extra.length >= 24)
    return document.createDocumentFragment();
  const editor = document
    .getElementById("extra-question")
    .content.cloneNode(true)
    .querySelector("details");
  const select = editor.querySelector("select");
  const prompt = editor.querySelector("textarea");
  const status = editor.querySelector("[role=status]");
  const generateButton = editor.querySelector("button");
  const dialog = document.getElementById("panel");
  for (const node of parents) {
    const label = node.id.startsWith("ai-") ? node.prompt : node.label;
    select.add(new Option(label + " — " + formatAnswer(node.answer), node.id));
  }
  select.value =
    parents.find((q) => q.id === preferred)?.id ?? parents.at(-1).id;
  let controller;
  function stop() {
    controller?.abort();
  }
  editor.addEventListener("cancel", stop);
  editor.ontoggle = () => {
    if (!editor.open) stop();
  };
  select.onchange = () => {
    stop();
    status.textContent = "";
    prompt.value = "";
  };
  generateButton.onclick = async () => {
    const request = new AbortController();
    controller = request;
    const signal = request.signal;
    dialog.addEventListener("close", stop, { once: true, signal });
    generateButton.disabled = true;
    prompt.readOnly = true;
    const progress = (message) => {
      if (editor.isConnected && !signal.aborted) status.textContent = message;
    };
    try {
      progress("Asking Gemini Flash…");
      const response = await fetch("/api/question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: contextFor(brief, select.value) }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      });
      const result = await response.json();
      if (signal.aborted || !editor.isConnected) return;
      if (result.error === "missing_key")
        return progress(
          "Gemini needs GEMINI_API_KEY on the server. You can still write your own question.",
        );
      if (response.status === 429)
        return progress(
          "Gemini request limit reached. Try again later or write your own question.",
        );
      if (!response.ok) throw Error();
      const candidate = suggestion(result.question);
      const question = questions(tree).some(
        (q) => q.prompt.toLowerCase() === candidate.toLowerCase(),
      )
        ? ""
        : candidate;
      if (question) prompt.value = question;
      progress(
        question
          ? "Check and edit the suggestion before adding it."
          : "No usable question this time. Try again or write your own.",
      );
    } catch {
      progress(
        "Gemini unavailable. Write your own question or try again later.",
      );
    } finally {
      if (signal.aborted) status.textContent = "";
      request.abort();
      generateButton.disabled = false;
      prompt.readOnly = false;
    }
  };
  editor.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    try {
      const id = addFollowUp(tree, select.value, prompt.value);
      stop();
      added(id);
    } catch (error) {
      status.textContent = error.message;
    }
  };
  if (afterSave && select.value === preferred) {
    const fallback = localQuestion(tree, preferred);
    if (fallback) {
      prompt.value = fallback;
      editor.querySelector("summary").textContent =
        "Suggested follow-up · " + fallback;
    }
    if (automatic) {
      editor.open = true;
      editor.querySelector("summary").textContent =
        "Follow-up for " + select.selectedOptions[0].text;
      queueMicrotask(() => {
        if (editor.isConnected && dialog.open && editor.open)
          generateButton.click();
      });
    }
  }
  return editor;
}

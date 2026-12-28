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
  const decisions = brief.review
    .filter((row) => row.resolved)
    .map((row) => row.topic + " — " + row.answer);
  return [
    "Brief: " + brief.text.slice(0, 480),
    "Known answers: " +
      [...decisions, ...known.map(describe)].join("\n").slice(-500),
    "Last requirement: " + describe(focus).slice(-600),
  ].join("\n");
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

export function followUpEditor(brief, preferred, added) {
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
  const dialog = document.querySelector("dialog");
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
      progress("Starting local AI…");
      const { generate } = await import("./local-model.js");
      const result = await generate(
        contextFor(brief, select.value),
        signal,
        progress,
      );
      if (signal.aborted || !editor.isConnected) return;
      const question = suggestion(result);
      if (question) prompt.value = question;
      progress(
        question
          ? "Check and edit the suggestion before adding it."
          : "No usable question this time. Try again or write your own.",
      );
    } catch {
      progress(
        "Local AI unavailable. Write your own question or try again later.",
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
  return editor;
}

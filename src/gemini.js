import { suggestion } from "./follow-up.js";
import { questions, newInterview } from "./interview.js";

export function proposals(brief, items) {
  const known = new Set(brief.review.map((r) => r.topic.toLowerCase()));
  const asked = new Set(
    [
      ...questions(brief.interview ?? newInterview()).map((q) => q.prompt),
      ...brief.review.map((r) => r.question ?? ""),
    ].map((q) => q.toLowerCase()),
  );
  const results = [];
  for (const item of items) {
    const { topic, question, quote, conflict } = item;
    const start = brief.text.indexOf(quote);
    if (
      !topic.trim() ||
      !quote.trim() ||
      start < 0 ||
      !suggestion(question) ||
      known.has(topic.toLowerCase()) ||
      asked.has(question.toLowerCase())
    )
      continue;
    known.add(topic.toLowerCase());
    asked.add(question.toLowerCase());
    results.push({
      topic,
      question,
      conflict,
      note: "",
      status: "Unclear",
      gemini: true,
      suggestion: {
        start,
        end: start + quote.length,
        status: "Unclear",
        reason: conflict
          ? "Gemini flagged a possible conflict."
          : "Gemini suggested a clarification.",
      },
    });
  }
  return results;
}

export function showAnalysis(body, brief, accept) {
  const panel = body.closest("dialog");
  body.append(document.getElementById("gemini-review").content.cloneNode(true));
  const status = body.querySelector("[role=status]");
  const send = body.querySelector("button");
  const form = body.querySelector("form");
  const list = form.querySelector("div");
  const submit = form.querySelector("button");
  const context = brief.text.slice(0, 16000);
  if (brief.text.length > context.length)
    status.textContent = "Only the first 16,000 characters will be sent.";
  send.onclick = async () => {
    send.disabled = true;
    const controller = new AbortController();
    panel.addEventListener("close", () => controller.abort(), {
      once: true,
      signal: controller.signal,
    });
    status.textContent =
      "Checking for unanswered requirements and conflicting decisions…";
    try {
      const response = await fetch("/api/question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "analysis", context }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(35000),
        ]),
      });
      const result = await response.json();
      if (!send.isConnected || controller.signal.aborted) return;
      if (result.error === "missing_key") {
        status.textContent =
          "Gemini needs GEMINI_API_KEY in .env.local or on the server. Local checks are still available.";
        return;
      }
      if (response.status === 429) {
        status.textContent = "Gemini request limit reached. Try again later.";
        return;
      }
      if (!response.ok) throw Error();
      const rows = proposals(brief, result.requirements);
      if (!rows.length) {
        status.textContent =
          "No new suggestions matched the brief. Review the local checks too.";
        return;
      }
      send.hidden = true;
      form.hidden = false;
      status.textContent =
        "Choose what to add. Each selection stays open until you confirm it.";
      const choices = rows.map((row) => {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = true;
        const text = document.createElement("span");
        const name = document.createElement("strong");
        name.textContent =
          (row.conflict ? "Potential conflict · " : "") + row.topic;
        const evidence = document.createElement("small");
        const { start, end } = row.suggestion;
        evidence.textContent = "“" + brief.text.slice(start, end) + "”";
        text.append(name, evidence, row.question);
        label.className = "include";
        label.append(input, text);
        list.append(label);
        return input;
      });
      form.onchange = () =>
        (submit.disabled = !choices.some((input) => input.checked));
      form.onsubmit = (event) => {
        event.preventDefault();
        accept(rows.filter((_, i) => choices[i].checked));
      };
      choices[0].focus();
    } catch {
      if (!controller.signal.aborted)
        status.textContent =
          "Gemini unavailable. Your local analysis is still available.";
    } finally {
      controller.abort();
      send.disabled = false;
    }
  };
}

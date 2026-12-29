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

export async function analyseWithGemini(brief, signal) {
  try {
    const response = await fetch("/api/question", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "analysis",
        context: brief.text.slice(0, 16000),
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
    });
    const result = await response.json();
    if (!response.ok)
      return result.error === "missing_key"
        ? "Local analysis · Gemini key missing"
        : response.status === 429
          ? "Local analysis · Gemini request limit reached"
          : "Local analysis · Gemini unavailable";
    const additions = proposals(brief, result.requirements);
    brief.review.push(...additions);
    return (
      "Gemini Flash · " +
      additions.length +
      " new " +
      (additions.length === 1 ? "suggestion" : "suggestions") +
      (brief.text.length > 16000 ? " from first 16,000 characters" : "")
    );
  } catch {
    return "Local analysis · Gemini unavailable";
  }
}

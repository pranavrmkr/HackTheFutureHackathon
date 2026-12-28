import { questionFor, needsAnswer, copyText } from "./questions.js";
import { questions, formatAnswer } from "./interview.js";
import { feasibility } from "./feasibility.js";

export function report(brief, { markdown = false, includeNotes = false } = {}) {
  const sections = [];
  const paragraph = (value) =>
    markdown ? value.replace(/[\\\x60*_{}[\]()<>#+!|~&-]/g, "\\$&") : value;
  const section = (name, content) => {
    if (content.length)
      sections.push(
        (markdown ? "## " : "") + name + "\n\n" + content.join("\n"),
      );
  };
  const title = brief.title.trim() || "Untitled project";
  sections.push((markdown ? "# " : "") + paragraph(title));
  const decisions = brief.review.filter((item) => item.resolved);
  section(
    "Confirmed decisions",
    decisions.map(
      (item) => "- " + paragraph(item.topic + " — " + item.answer.trim()),
    ),
  );
  section(
    "Project brief",
    brief.text.trim() ? [paragraph(brief.text.trim())] : [],
  );
  section(
    "Requirements",
    brief.review.map((item) => {
      const label = item.status + (item.automatic ? " (suggested)" : "");
      return "- " + paragraph(item.topic + " — " + label);
    }),
  );
  section(
    "Open questions",
    brief.review
      .filter(needsAnswer)
      .map((item, index) => index + 1 + ". " + paragraph(questionFor(item))),
  );
  const tree = brief.interview;
  if (tree && Object.keys(tree.answers).length) {
    const rows = questions(tree);
    const result = feasibility(tree);
    section(
      "Guided answers",
      rows
        .filter(
          (q) =>
            q.answer !== undefined &&
            !(brief.analyzed === false && tree.inferred.includes(q.id)),
        )
        .map(
          (q) =>
            "- " +
            paragraph(
              q.prompt +
                " — " +
                formatAnswer(q.answer) +
                (tree.inferred.includes(q.id) ? " (from brief)" : ""),
            ),
        ),
    );
    section(
      "Remaining questions",
      brief.analyzed === false
        ? []
        : result.pending.map((q) => "- " + paragraph(q.prompt)),
    );
    section(
      "Feasibility",
      brief.analyzed === false
        ? ["Brief changed. Review the answers and recalculate before sharing."]
        : [
            result.status,
            result.summary,
            ...result.issues,
            ...result.details,
            "Assumes shared work and self-reported provider access. Feature hours are planning estimates.",
            ...result.lines.map(
              (line) => line.label + " — " + line.hours + " h",
            ),
          ].map((line) => "- " + paragraph(line)),
    );
  }
  if (includeNotes) {
    const notes = [];
    for (const item of brief.review) {
      if (item.note.trim())
        notes.push("- " + paragraph(item.topic + " — " + item.note.trim()));
      if (!item.resolved && item.answer?.trim())
        notes.push(
          "- " +
            paragraph(item.topic + " (draft answer) — " + item.answer.trim()),
        );
    }
    section("Internal notes", notes);
  }
  return sections.join("\n\n") + "\n";
}

export function filename(title, markdown) {
  const stem = title
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
  return (stem || "project") + "-brief." + (markdown ? "md" : "txt");
}

function download(title, markdown, value) {
  const file = new Blob([value], {
    type: (markdown ? "text/markdown" : "text/plain") + ";charset=utf-8",
  });
  const link = document.createElement("a");
  link.download = filename(title, markdown);
  link.href = URL.createObjectURL(file);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function showExport(body, brief) {
  body.replaceChildren(
    document.getElementById("export-options").content.cloneNode(true),
  );
  const format = body.querySelector("select");
  const notes = body.querySelector("input");
  const preview = body.querySelector("pre");
  const feedback = body.querySelector("[role=status]");
  function update() {
    feedback.replaceChildren();
    preview.textContent = report(brief, {
      markdown: format.value === "md",
      includeNotes: notes.checked,
    });
  }
  format.onchange = notes.onchange = update;
  update();
  body.querySelector("#copy").onclick = () =>
    copyText(preview.textContent, feedback);
  body.querySelector("#download").onclick = () =>
    download(brief.title, format.value === "md", preview.textContent);
}

import { questionFor, needsAnswer, copyText } from "./questions.js";
import { questions, formatAnswer, inferAnswers } from "./interview.js";
import { applyAnalysis } from "./analysis.js";
import { deliverable, documents } from "./deliverables.js";
import { assess } from "./assessment.js";

function reviewSections(brief, includeNotes) {
  const sections = [];
  const section = (name, content) => {
    if (content.length) sections.push({ heading: name, lines: content });
  };
  const decisions = brief.review.filter((item) => item.resolved);
  section(
    "Confirmed decisions",
    decisions.map((item) => "- " + item.topic + " — " + item.answer.trim()),
  );
  section("Project brief", brief.text.trim() ? [brief.text.trim()] : []);
  section(
    "Requirements",
    brief.review.map((item) => {
      const label = item.status + (item.automatic ? " (suggested)" : "");
      return "- " + item.topic + " — " + label;
    }),
  );
  section(
    "Open questions",
    brief.review
      .filter(needsAnswer)
      .map((item, index) => index + 1 + ". " + questionFor(item)),
  );
  const tree = brief.interview;
  if (tree) {
    const rows = questions(tree);
    const { plan: result, summary } = assess(brief);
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
            q.prompt +
            " — " +
            formatAnswer(q.answer) +
            (tree.inferred.includes(q.id) ? " (from brief)" : ""),
        ),
    );
    section(
      "Remaining questions",
      brief.analyzed === false
        ? []
        : result.pending.map((q) => "- " + q.prompt),
    );
    section(
      "Feasibility",
      brief.analyzed === false
        ? ["Brief changed. Review the answers and recalculate before sharing."]
        : [
            summary,
            result.status,
            result.summary,
            ...result.issues,
            ...result.details,
            "Assumes shared work and self-reported provider access. Feature hours are planning estimates.",
            ...result.lines.map(
              (line) => line.label + " — " + line.hours + " h",
            ),
          ].map((line) => "- " + line),
    );
  }
  if (includeNotes) {
    const notes = [];
    for (const item of brief.review) {
      if (item.note.trim())
        notes.push("- " + item.topic + " — " + item.note.trim());
      if (!item.resolved && item.answer?.trim())
        notes.push(
          "- " + item.topic + " (draft answer) — " + item.answer.trim(),
        );
    }
    section("Internal notes", notes);
  }
  return sections;
}

export function documentData(brief, kind = "brief", includeNotes = false) {
  const title = brief.title.trim() || "Untitled project";
  if (kind === "brief")
    return { title, kind, sections: reviewSections(brief, includeNotes) };
  // A new report can analyze a pasted brief without changing the saved draft.
  const copy = structuredClone({ ...brief, versions: undefined });
  if (!copy.analyzed && copy.text.trim()) applyAnalysis(copy);
  if (copy.analyzed === false && !copy.text.trim()) delete copy.analyzed;
  inferAnswers(copy);
  return { title, kind, sections: deliverable(copy, kind) };
}

function renderText({ title, kind, sections }, markdown) {
  const escape = (value) =>
    markdown ? value.replace(/[\\\x60*_{}[\]()<>#+!|~&-]/g, "\\$&") : value;
  const heading = kind === "brief" ? title : title + " - " + documents[kind];
  const blocks = [(markdown ? "# " : "") + escape(heading)];
  for (const { heading, lines } of sections) {
    const content = lines.map((line) => {
      const marker = line.match(/^(?:- |\d+\. )/)?.[0] ?? "";
      return marker + escape(line.slice(marker.length));
    });
    blocks.push(
      (markdown ? "## " : "") +
        escape(heading) +
        "\n\n" +
        content.join(markdown ? "  \n" : "\n"),
    );
  }
  return blocks.join("\n\n") + "\n";
}
export function report(
  brief,
  { markdown = false, includeNotes = false, kind = "brief" } = {},
) {
  return renderText(documentData(brief, kind, includeNotes), markdown);
}

export function filename(title, markdown, kind = "brief") {
  const stem = title
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
  return (stem || "project") + "-" + kind + "." + (markdown ? "md" : "txt");
}

function download(name, file) {
  const link = document.createElement("a");
  link.download = name;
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
  const kind = body.querySelector("#document-kind");
  const button = body.querySelector("#download");
  const notes = body.querySelector("input");
  const preview = body.querySelector("pre");
  const feedback = body.querySelector("[role=status]");
  let data;
  function update() {
    feedback.replaceChildren();
    notes.parentElement.hidden = kind.value !== "brief";
    data = documentData(brief, kind.value, notes.checked);
    preview.textContent = renderText(data, format.value === "md");
    button.textContent =
      format.value === "pdf" ? "Download PDF" : "Download file";
  }
  kind.onchange = format.onchange = notes.onchange = update;
  update();
  body.querySelector("#copy").onclick = () =>
    copyText(preview.textContent, feedback);
  button.onclick = async () => {
    const markdown = format.value === "md";
    const name = filename(brief.title, markdown, kind.value);
    if (format.value !== "pdf") {
      download(
        name,
        new Blob([preview.textContent], {
          type: (markdown ? "text/markdown" : "text/plain") + ";charset=utf-8",
        }),
      );
      return;
    }
    button.disabled = true;
    feedback.textContent = "Preparing PDF…";
    const selected = data;
    try {
      const { createPDF } = await import("./pdf.js");
      const file = await createPDF(selected);
      if (
        !button.isConnected ||
        !body.closest("dialog").open ||
        selected !== data
      )
        return;
      download(name.replace(/\.txt$/, ".pdf"), file);
      feedback.textContent = "PDF ready.";
    } catch {
      feedback.textContent =
        "Could not create the PDF. Try a text download or a shorter brief.";
    } finally {
      button.disabled = false;
    }
  };
}

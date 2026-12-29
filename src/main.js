import {
  ArrowRight,
  CircleHelp,
  Copy,
  FilePenLine,
  Folder,
  History,
  MessagesSquare,
  Paperclip,
  Plus,
  Trash2,
  TriangleAlert,
  X,
  createIcons,
} from "lucide";
import {
  createBrief,
  DraftConflict,
  notebook,
  readText,
  statuses,
  hasContent,
} from "./briefs.js";
import { applyAnalysis, invalidateAnalysis } from "./analysis.js";
import { showVersions } from "./versions.js";
import { showExport } from "./export.js";
import { inferAnswers, questions, setAnswer } from "./interview.js";
import { showInterview } from "./interview-ui.js";
import { analyseWithGemini } from "./gemini.js";
import { demoBrief } from "./demo.js";
import { renderResults } from "./results.js";
import { reviewIssues } from "./questions.js";

const icons = {
  ArrowRight,
  CircleHelp,
  Copy,
  FilePenLine,
  Folder,
  History,
  MessagesSquare,
  Paperclip,
  Plus,
  Trash2,
  TriangleAlert,
  X,
};
function renderIcons() {
  createIcons({ icons, attrs: { "aria-hidden": "true" } });
}
const get = (id) => document.getElementById(id);
const title = get("title");
const text = get("text");
const panel = get("panel");
const guideButton = document.querySelector(
  '.question-actions [data-action="interview"]',
);
const body = get("panel-body");
const file = get("file");
let current = createBrief();
let dirty = false;
let book;
try {
  book = notebook(window.localStorage);
  current = book.list()[0] ?? current;
} catch {
  showError(
    "Storage is unavailable. Changes will only last until you leave this page.",
  );
}

function showError(message) {
  get("error").textContent = message;
}
function persist(brief) {
  if (!book) throw Error("Storage unavailable");
  try {
    return book.save(brief);
  } catch (error) {
    if (!(error instanceof DraftConflict)) throw error;
    const name =
      (brief.title.trim() || "Untitled project").slice(0, 130) + " (copy)";
    const copy = book.save({ ...brief, id: undefined, title: name });
    title.value = name;
    get("notice").textContent =
      "Another tab changed this brief. Your edits are saved in a separate copy.";
    return copy;
  }
}
function wordCount() {
  const count = text.value.match(/\S+/gu)?.length ?? 0;
  get("count").textContent = count + (count === 1 ? " word" : " words");
}

function announce(id, message) {
  if (get(id).textContent !== message) get(id).textContent = message;
}

const drawer = get("drawer");
const form = get("brief-form");
let pending;
function updateProgress() {
  get("history").disabled =
    !!pending || (!hasContent(current) && !current.versions?.length);
  get("analyze").disabled = !!pending || !text.value.trim();
}
function save() {
  current.title = title.value;
  current.text = text.value;
  wordCount();
  updateProgress();
  if (!current.id && !hasContent(current)) return;
  try {
    current = persist(current);
    showError("");
    dirty = false;
    announce("saved", "Saved in this browser");
  } catch {
    dirty = true;
    announce("saved", "Unsaved");
    showError(
      "Couldn’t save to browser storage. Copy your work before leaving.",
    );
  }
}

function screen(name) {
  const stages = ["input-stage", "results", "final"];
  for (const stage of stages) get(stage).hidden = stage !== name;
  document.querySelectorAll(".steps li").forEach((li, i) => {
    if (stages[i] === name) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
    li.classList.toggle("past", i < stages.indexOf(name));
  });
  document.querySelector(".skip-link").href =
    "#" +
    { "input-stage": "text", results: "review-title", final: "final-heading" }[
      name
    ];
  document.body.dataset.stage = name;
}
function refresh() {
  renderResults(current, { save, refresh, drawer: showDrawer });
}
function renderBrief() {
  title.value = current.title;
  text.value = current.text;
  get("topic").setCustomValidity("");
  get("add-topic").reset();
  get("file-status").textContent = "";
  get("analysis-status").textContent = "";
  get("export-body").replaceChildren();
  wordCount();
  updateProgress();
  get("saved").textContent = dirty
    ? "Unsaved"
    : !book
      ? "Local saving unavailable"
      : current.id
        ? "Saved in this browser"
        : "Saves as you type";
  if (current.analyzed) {
    if (!current.interview) inferAnswers(current);
    screen("results");
    refresh();
  } else screen("input-stage");
  renderIcons();
}

function showDrawer(finding) {
  get("drawer-slot").append(form);
  get("example").hidden = true;
  get("analyse-label").textContent = "Reanalyse Brief";
  drawer.showModal();
  text.focus();
  if (finding) text.setSelectionRange(finding.start, finding.end);
}
function hideDrawer() {
  if (!drawer.open) return;
  cancelAnalysis();
  drawer.close();
  get("input-slot").append(form);
  get("example").hidden = false;
  get("analyse-label").textContent = "Analyse Brief";
  title.value = current.title;
  text.value = current.text;
  get("file-status").textContent = "";
  wordCount();
  updateProgress();
}
get("close-drawer").onclick = hideDrawer;
drawer.oncancel = (e) => {
  e.preventDefault();
  hideDrawer();
};
function cancelAnalysis() {
  pending?.abort();
  pending = null;
  for (const field of [
    title,
    text,
    get("upload"),
    get("use-ai"),
    get("example"),
  ])
    field.disabled = false;
  get("busy").textContent = "";
  updateProgress();
}
form.onsubmit = async (e) => {
  e.preventDefault();
  if (!text.value.trim() || pending) return;
  const run = new AbortController();
  pending = run;
  const next = structuredClone({ ...current, versions: undefined });
  next.versions = current.versions;
  if (next.text !== text.value) invalidateAnalysis(next);
  next.title = title.value;
  next.text = text.value;
  for (const field of [
    title,
    text,
    get("upload"),
    get("use-ai"),
    get("example"),
  ])
    field.disabled = true;
  updateProgress();
  get("busy").textContent = "Analysing your brief…";
  applyAnalysis(next);
  inferAnswers(next);
  const status = get("use-ai").checked
    ? await analyseWithGemini(next, run.signal)
    : "Local analysis";
  if (pending !== run) return;
  current = next;
  cancelAnalysis();
  hideDrawer();
  save();
  renderBrief();
  get("analysis-status").textContent = status;
  get("review-title").focus({ preventScroll: true });
  window.scrollTo(0, 0);
};
const topic = get("topic");
topic.oninput = () => topic.setCustomValidity("");
get("add-topic").onsubmit = (event) => {
  event.preventDefault();
  const value = topic.value.trim();
  if (
    !value ||
    current.review.some(
      (row) => row.topic.toLowerCase() === value.toLowerCase(),
    )
  ) {
    topic.setCustomValidity(
      value
        ? "This requirement is already on the list."
        : "Enter a requirement.",
    );
    topic.reportValidity();
    return;
  }
  current.review.push({ topic: value, status: statuses[0], note: "" });
  applyAnalysis(current);
  inferAnswers(current);
  save();
  topic.value = "";
  get("add-section").open = false;
  refresh();
  const target = [...document.querySelectorAll("[data-entry]")].find(
    (node) => node.dataset.entry === "review-" + value,
  );
  if (target?.closest("details")) target.closest("details").open = true;
  target?.querySelector("button")?.focus();
};
function openBrief(next) {
  if (dirty && !window.confirm("Discard changes that couldn’t be saved?"))
    return;
  cancelAnalysis();
  dirty = false;
  panel.close();
  showError("");
  get("notice").textContent = "";
  current = next;
  guideButton.classList.remove("guide-opened");
  for (const group of get("results").querySelectorAll("details"))
    group.open = false;
  renderBrief();
  window.scrollTo(0, 0);
  if (current.analyzed) get("review-title").focus({ preventScroll: true });
  else title.focus({ preventScroll: true });
}
function dialog(name) {
  get("panel-title").textContent = name;
  body.replaceChildren();
  if (!panel.open) panel.showModal();
  get("close").focus();
}

function library() {
  dialog("My briefs");
  let entries;
  try {
    entries = book.list();
  } catch {
    body.textContent = "Browser storage is unavailable.";
    return;
  }
  if (!entries.length)
    body.textContent =
      "Your first brief will appear here as soon as you start typing.";
  for (const entry of entries) {
    const row = document.createElement("div");
    row.className = "line entry";
    const name =
      entry.title.trim() ||
      entry.text.trim().slice(0, 48) ||
      "Untitled project";
    const open = document.createElement("button");
    open.textContent = name;
    const date = document.createElement("small");
    date.textContent = new Date(entry.updated).toLocaleString();
    open.append(date);
    open.onclick = () => openBrief(entry);
    const remove = document.createElement("button");
    remove.setAttribute("aria-label", "Delete " + name);
    const icon = document.createElement("i");
    icon.dataset.lucide = "trash-2";
    remove.append(icon);
    remove.onclick = () => {
      if (
        !window.confirm(
          "Delete “" +
            name +
            "” and all its notes and versions from this browser?",
        )
      )
        return;
      try {
        book.remove(entry);
      } catch (error) {
        body.textContent =
          error instanceof DraftConflict
            ? "This brief changed in another tab. Reopen My briefs to see the latest version."
            : "Couldn’t delete this brief. Please try again.";
        return;
      }
      if (entry.id === current.id) {
        dirty = false;
        cancelAnalysis();
        current = createBrief();
        get("notice").textContent = "";
        renderBrief();
        showError("");
      }
      library();
    };
    row.append(open, remove);
    body.append(row);
  }
  const add = document.createElement("button");
  add.className = "btn";
  add.dataset.action = "new";
  add.textContent = "New brief";
  body.append(add);
  renderIcons();
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-action]");
  if (!trigger) return;
  const { action, question, feature } = trigger.dataset;
  if (action === "drawer") showDrawer();
  if (action === "new") openBrief(createBrief());
  if (action === "examples" || action === "help") {
    dialog(action === "help" ? "How it works" : "Try an example");
    body.append(get(action).content.cloneNode(true));
  }
  if (action === "demo" || action === "example") {
    const next = action === "demo" ? demoBrief() : createBrief(true);
    if (action === "demo") delete next.analyzed;
    openBrief(next);
  }
  if (action === "library") library();
  if (action === "results") {
    screen("results");
    refresh();
    get("review-title").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  if (action === "export") {
    screen("final");
    const count = reviewIssues(current).length;
    get("final-status").textContent = count
      ? count +
        (count === 1 ? " open question remains" : " open questions remain") +
        ". Review this draft before sharing."
      : "All questions resolved. Review the document before sharing.";
    showExport(get("export-body"), current);
    get("final-heading").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  if (action === "versions") {
    dialog("Version history");
    showVersions(
      body,
      current,
      (next) => {
        try {
          current = persist(next);
        } catch {
          return null;
        }
        dirty = false;
        showError("");
        renderBrief();
        return current;
      },
      () => panel.close(),
    );
  }

  if (action === "interview") {
    guideButton.classList.add("guide-opened");
    const tree = current.interview;
    if (feature && !tree.answers.features) {
      setAnswer(tree, "features", [feature]);
      save();
      refresh();
    }
    dialog("Guided questions");
    showInterview(
      body,
      current,
      () => {
        save();
        refresh();
      },
      false,
      question ?? questions(tree).find((q) => q.section === feature)?.id,
    );
  }
});
get("close").onclick = () => panel.close();
panel.onclose = () => {
  if (!panel.open) body.replaceChildren();
};
get("use-ai").onchange = () => {
  get("privacy").textContent = get("use-ai").checked
    ? "With Gemini enabled, up to 16,000 characters of your brief are sent to Google."
    : "Analysis runs entirely in this browser.";
};
title.oninput = text.oninput = () => {
  if (drawer.open) {
    wordCount();
    updateProgress();
    return;
  }
  if (
    current.text !== text.value &&
    (current.analyzed || current.review.some((item) => item.automatic))
  )
    invalidateAnalysis(current);
  save();
};
get("upload").onclick = () => file.click();
file.onchange = async () => {
  const selected = file.files[0];
  if (!selected) return;
  file.value = "";
  const status = get("file-status");
  try {
    if (selected.size > 512 * 1024) throw Error("Choose a file up to 512 KB.");
    const initial = current;
    const inDrawer = drawer.open;
    const content = readText(selected.name, await selected.arrayBuffer());
    if (initial !== current || pending || inDrawer !== drawer.open) return;
    if (!inDrawer) {
      const next = createBrief();
      next.text = content;
      next.title = selected.name.replace(/\.[^.]+$/, "").slice(0, 140);
      openBrief(next);
      if (current !== next) return;
      save();
    } else {
      text.value = content;
      wordCount();
      updateProgress();
    }
    status.textContent = selected.name + " imported.";
  } catch (err) {
    status.textContent = err.message;
  }
};
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
renderBrief();

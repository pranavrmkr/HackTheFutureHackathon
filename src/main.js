import {
  Bike,
  Sparkles,
  Download,
  ListTree,
  History,
  ScanText,
  createIcons,
  ArrowRight,
  FileText,
  Folder,
  CircleHelp,
  Plus,
  Upload,
  X,
  Trash2,
} from "lucide";
import {
  createBrief,
  DraftConflict,
  notebook,
  readText,
  statuses,
  hasContent,
  topics,
} from "./briefs.js";
import { applyAnalysis, invalidateAnalysis } from "./analysis.js";
import { showVersions } from "./versions.js";
import { showExport } from "./export.js";
import { needsAnswer, showQuestions } from "./questions.js";
import {
  inferAnswers,
  questions as interviewQuestions,
  setAnswer,
} from "./interview.js";
import { renderTree } from "./tree.js";
import { showInterview } from "./interview-ui.js";
import { assess } from "./assessment.js";
import { showAnalysis } from "./gemini.js";
import { demoBrief } from "./demo.js";

const icons = {
  Bike,
  Sparkles,
  Download,
  ListTree,
  History,
  ScanText,
  ArrowRight,
  FileText,
  Folder,
  CircleHelp,
  Plus,
  Upload,
  X,
  Trash2,
};
function renderIcons() {
  createIcons({ icons, attrs: { "aria-hidden": "true" } });
}
const get = (id) => document.getElementById(id);
const title = get("title");
const text = get("text");
const panel = get("panel");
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
function updateProgress() {
  const tree = current.interview;
  const assessment =
    tree && current.analyzed !== false ? assess(current) : null;
  const readiness = get("readiness");
  readiness.hidden = !assessment;
  if (assessment) {
    const { summary, remaining, percent, clashes, plan, ready } = assessment;
    get("coverage").textContent = summary;
    get("completion").value = percent;
    get("remaining").textContent = remaining.length
      ? "Next decisions · " +
        remaining.slice(0, 4).join(", ") +
        (remaining.length > 4
          ? " and " + (remaining.length - 4) + " more."
          : ".")
      : ready
        ? "All checks covered and the estimate fits."
        : "Review feasibility before starting work.";
    const alerts = clashes.length ? clashes : plan.issues.slice(0, 2);
    get("conflicts").replaceChildren(
      ...alerts.map((message) => {
        const item = document.createElement("p");
        item.textContent =
          (clashes.length ? "Potential conflict · " : "Plan issue · ") +
          message;
        return item;
      }),
    );
  }
  let message = "Explore features, effort, delivery dates and cost.";
  if (assessment) {
    const result = assessment.plan;
    const count = interviewQuestions(tree).length;
    message =
      count -
      result.pending.length +
      " of " +
      count +
      " answered · " +
      result.status;
  }
  get("plan-status").textContent = message;
  renderTree(
    get("question-tree"),
    get("feature-checks"),
    assessment ? tree : undefined,
  );
  get("export").disabled = !hasContent(current);
  get("demo").hidden = hasContent(current);
  get("history").disabled = !hasContent(current) && !current.versions?.length;
  get("analyze").disabled = !text.value.trim();
  get("gemini").disabled = get("analyze").disabled;
  announce(
    "analysis-status",
    current.analyzed
      ? "Check suggestions against the source text."
      : current.analyzed === false
        ? "Brief changed. Run the checks again."
        : "Checks run in this browser.",
  );
  const checked = current.review.filter(
    (item) => item.status !== statuses[0],
  ).length;
  const questions = current.review.filter(needsAnswer).length;
  get("question-count").textContent = questions ? "(" + questions + ")" : "";
  announce(
    "progress",
    checked +
      " of " +
      current.review.length +
      " reviewed · " +
      questions +
      (questions === 1 ? " needs clarification" : " need clarification"),
  );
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

function renderBrief() {
  title.value = current.title;
  text.value = current.text;
  get("add-topic").reset();
  get("topic").setCustomValidity("");
  wordCount();
  updateProgress();
  get("saved").textContent = dirty
    ? "Unsaved"
    : !book
      ? "Local saving unavailable"
      : current.id
        ? "Saved in this browser"
        : "Saves as you type";
  renderItems();
}

function renderItems() {
  get("items").replaceChildren();
  for (const item of current.review) {
    const row = document.createElement("div");
    row.className = "item";
    const label = document.createElement("div");
    label.className = "line";
    const name = document.createElement("strong");
    name.textContent = item.topic;
    label.append(name);
    const select = document.createElement("select");
    select.setAttribute("aria-label", item.topic + " status");
    for (const status of statuses) select.add(new Option(status, status));
    select.value = select.dataset.state = item.status;
    select.addEventListener("change", () => {
      item.status = select.dataset.state = select.value;
      item.resolved = false;
      item.automatic = false;
      if (current.interview) inferAnswers(current);
      showSuggestion();
      save();
    });
    label.append(select);
    if (!topics.includes(item.topic)) {
      const remove = document.createElement("button");
      remove.setAttribute("aria-label", "Remove " + item.topic);
      const icon = document.createElement("i");
      icon.dataset.lucide = "x";
      remove.append(icon);
      remove.onclick = () => {
        if (!window.confirm("Remove “" + item.topic + "” and its note?"))
          return;
        current.review = current.review.filter((row) => row !== item);
        if (current.interview) inferAnswers(current);
        row.remove();
        save();
        get("topic").focus();
      };
      label.append(remove);
    }
    const note = document.createElement("textarea");
    note.rows = 1;
    note.placeholder = "Add a note or question…";
    note.value = item.note;
    note.setAttribute("aria-label", item.topic + " note");
    note.addEventListener("input", () => {
      item.note = note.value;
      save();
    });
    const result = document.createElement("div");
    result.className = "finding";
    result.id = "finding-" + get("items").childElementCount;
    select.setAttribute("aria-describedby", result.id);
    function showSuggestion() {
      result.replaceChildren();
      if (item.resolved) {
        const reply = document.createElement("strong");
        reply.textContent = "Agreed · " + item.answer;
        result.append(reply);
        return;
      }
      const finding = item.suggestion;
      if (!finding) return;
      const reason = document.createElement("span");
      reason.textContent = item.gemini
        ? finding.reason + " " + item.question
        : (item.automatic ? "" : "Suggested " + finding.status + ". ") +
          finding.reason;
      result.append(reason);
      if (finding.start !== undefined) {
        const quote = document.createElement("button");
        const excerpt = current.text.slice(finding.start, finding.end);
        quote.textContent =
          "“" +
          (excerpt.length > 125 ? excerpt.slice(0, 122) + "…" : excerpt) +
          "”";
        quote.title = "Select source in brief";
        quote.setAttribute(
          "aria-label",
          quote.textContent + " — Select source in brief",
        );
        quote.onclick = () => {
          text.focus();
          text.setSelectionRange(finding.start, finding.end);
          text.scrollIntoView({ block: "center" });
        };
        result.append(quote);
      }
    }
    showSuggestion();
    row.append(label, result, note);
    get("items").append(row);
  }
  renderIcons();
}

const topic = get("topic");
get("view-tree").onclick = () => {
  get("tree-title").focus({ preventScroll: true });
  get("tree-title").scrollIntoView({ block: "start" });
};
get("analyze").onclick = () => {
  if (!text.value.trim()) return;
  applyAnalysis(current);
  inferAnswers(current);
  save();
  renderItems();
  get("review-title").focus({ preventScroll: true });
  get("review-title").scrollIntoView({ block: "nearest" });
};
topic.oninput = () => topic.setCustomValidity("");
get("add-topic").onsubmit = (event) => {
  event.preventDefault();
  const value = topic.value.trim();
  if (
    !value ||
    current.review.some(
      (item) => item.topic.toLowerCase() === value.toLowerCase(),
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
  if (current.analyzed) applyAnalysis(current);
  save();
  renderBrief();
  get("items").lastElementChild.querySelector("select").focus();
};

function openBrief(next) {
  if (dirty && !window.confirm("Discard changes that couldn’t be saved?"))
    return;
  dirty = false;
  panel.close();
  showError("");
  get("notice").textContent = "";
  current = next;
  renderBrief();

  document.body.scrollIntoView();
  title.focus({ preventScroll: true });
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
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "new" || action === "example")
    openBrief(createBrief(action === "example"));
  if (action === "demo") {
    const demo = demoBrief();
    openBrief(demo);
    if (current === demo) {
      save();
      get("notice").textContent =
        "Demo project · Try changing the dashboard reports, then check feasibility.";
      get("review-title").focus({ preventScroll: true });
    }
  }
  if (action === "library") library();
  if (action === "gemini") {
    if (!current.analyzed) {
      applyAnalysis(current);
      inferAnswers(current);
      save();
      renderItems();
    }
    dialog("Gemini review");
    showAnalysis(body, current, (rows) => {
      current.review.push(...rows);
      save();
      renderItems();
      panel.close();
      get("items")
        .children[current.review.length - rows.length]?.querySelector("select")
        .focus();
    });
  }
  if (action === "export") {
    dialog("Export brief");
    showExport(body, current);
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
  if (action === "questions") {
    dialog("Follow-up questions");
    showQuestions(body, current, save, () => {
      if (current.interview) {
        inferAnswers(current);
        save();
      }
      renderItems();
    });
  }
  if (action === "interview" || action === "feasibility") {
    if (!current.text.trim()) delete current.analyzed;
    if (current.text.trim() && !current.analyzed) {
      applyAnalysis(current);
      renderItems();
    }
    const tree = inferAnswers(current);
    const { question, feature } = event.target.closest("[data-action]").dataset;
    if (feature && !tree.answers.features?.includes(feature)) {
      const existing =
        feature === "Base build only" ? [] : (tree.answers.features ?? []);
      setAnswer(tree, "features", [...existing, feature]);
    }
    const rows = interviewQuestions(tree);
    const start =
      rows.find((q) => q.id === question)?.id ??
      rows.find((q) => q.section === feature)?.id;
    save();
    dialog("Guided questions");
    showInterview(body, current, save, action === "feasibility", start);
  }
  if (action === "help") {
    dialog("How it works");
    body.append(get(action).content.cloneNode(true));
    renderIcons();
  }
});
get("close").onclick = () => panel.close();
title.oninput = save;
text.oninput = () => {
  if (current.analyzed || current.review.some((item) => item.automatic)) {
    invalidateAnalysis(current);
    renderItems();
  }
  save();
};
get("upload").onclick = () => file.click();
file.onchange = async () => {
  const selected = file.files[0];
  if (!selected) return;
  file.value = "";
  showError("");
  try {
    if (selected.size > 512 * 1024) throw Error("Choose a file up to 512 KB.");
    const imported = createBrief();
    imported.text = readText(selected.name, await selected.arrayBuffer());
    imported.title = selected.name.replace(/\.[^.]+$/, "").slice(0, 140);
    openBrief(imported);
    if (current === imported) save();
  } catch (error) {
    showError(error.message);
  }
};
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
renderBrief();

import { assess } from "./assessment.js";

import { questions, formatAnswer } from "./interview.js";
import { editor, report } from "./interview-ui.js";
import { renderTree } from "./tree.js";
import {
  answerQuestion,
  updateDecision,
  reviewIssues,
  questionList,
  copyText,
  questionFor,
  resolve,
  reopen,
} from "./questions.js";
import { statuses, topics } from "./briefs.js";
import { dependencyIssue } from "./feasibility.js";

const get = (id) => document.getElementById(id);
function el(tag, text, style) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (style) node.className = style;
  return node;
}
function button(label, click, style) {
  const b = el("button", label, style);
  b.type = "button";
  b.onclick = click;
  return b;
}
function field(label, value, oninput) {
  const wrapper = el("label", label);
  const input = el("textarea");
  input.setAttribute("aria-label", label);
  input.rows = 2;
  input.value = value ?? "";
  input.oninput = () => oninput(input.value);
  wrapper.append(input);
  return wrapper;
}

export function renderResults(brief, { save, refresh, drawer }) {
  const tree = brief.interview;
  const assessment = assess(brief);
  const entries = reviewIssues(brief, assessment);
  const { plan, percent } = assessment;
  const rows = questions(tree);

  const confirmed = rows.filter(
    (q) => q.answer !== undefined && !dependencyIssue(q),
  );
  get("review-title").textContent = brief.title.trim() || "Untitled project";
  get("completion").value = percent;
  get("percentage").textContent = percent + "%";
  get("coverage").textContent = assessment.coverage;
  get("plan-status").textContent =
    "Feasibility · " + plan.status + (plan.effort ? " · " + plan.summary : "");
  get("plan-status").dataset.status = plan.status;
  get("question-count").textContent = entries.length;
  get("outstanding").textContent = entries.length
    ? entries.length +
      " open " +
      (entries.length === 1 ? "question" : "questions") +
      " will be included."
    : "All questions resolved.";
  get("copy-all").disabled = !entries.length;
  get("copy-all").onclick = () => copyText(questionList(brief), get("copied"));
  get("copied").replaceChildren();
  for (const id of ["open-items", "planning", "confirmed", "critical"])
    get(id).replaceChildren();
  const planning = entries.filter((e) => e.internal);
  get("planning-count").textContent = planning.length;
  get("plan-section").hidden = !planning.length;
  get("urgent").hidden = !entries.some((e) => e.critical);
  get("confirmed-count").textContent =
    confirmed.length +
    brief.review.length -
    entries.filter((e) => e.item).length;

  function changed(next) {
    save();
    refresh();
    const target = [...document.querySelectorAll("[data-entry]")].find(
      (node) => node.dataset.entry === next,
    );
    if (target && !target.closest("#confirmed-section:not([open])")) {
      const group = target.closest("details");
      if (group) group.open = true;
      target.querySelector(".answer")?.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest" });
    } else if (next) get("follow-heading").focus({ preventScroll: true });
  }
  function updateReview(item) {
    updateDecision(brief, item);
    changed("review-" + item.topic);
  }
  function itemControls(item) {
    const options = el("details", null, "item-settings");
    options.append(el("summary", "Status and notes"));
    const select = el("select");
    select.setAttribute("aria-label", item.topic + " status");
    for (const state of statuses) select.add(new Option(state, state));
    select.value = item.status;
    select.onchange = () => {
      item.status = select.value;
      item.automatic = false;
      item.resolved = false;
      updateReview(item);
    };
    options.append(
      select,
      field(item.topic + " note", item.note, (value) => {
        item.note = value;
        save();
      }),
    );
    if (!topics.includes(item.topic))
      options.append(
        button(
          "Remove requirement",
          () => {
            if (!window.confirm("Remove this requirement and its notes?"))
              return;
            brief.review.splice(brief.review.indexOf(item), 1);
            updateReview(item);
          },
          "error",
        ),
      );
    return options;
  }
  function entryRow(entry, done = false) {
    const { q, item, key, prompt, label, message, state } = entry;
    const wrap = el("article", null, "issue");
    wrap.dataset.entry = key;
    wrap.dataset.issue = state;
    const meta = el("div", null, "issue-meta");
    meta.append(el("strong", label), el("span", state, "tone"));
    const text = el("div", null, "issue-copy");
    if (message) text.append(el("strong", message));
    if (q && q.label === "Follow-up" && done) text.append(el("p", q.prompt));
    text.append(el("p", prompt));
    const finding = item?.suggestion;
    if (finding?.start !== undefined && !item.resolved) {
      const quote = brief.text.slice(finding.start, finding.end);
      const excerpt = quote.length > 96 ? quote.slice(0, 95) + "…" : quote;
      text.append(
        button("“" + excerpt + "”", () => drawer(finding), "excerpt"),
      );
    } else if (finding && !done && item.status === "Unclear")
      text.append(el("small", finding.reason));
    if (item?.gemini) text.append(el("small", "Gemini suggestion"));
    const children = el("div", null, "inline");
    const action = button(done ? "Edit" : "Answer", toggle, "answer");
    action.setAttribute("aria-label", (done ? "Edit " : "Answer ") + label);
    action.setAttribute("aria-expanded", "false");
    function close() {
      children.replaceChildren();
      action.setAttribute("aria-expanded", "false");
      action.textContent = done ? "Edit" : "Answer";
      action.setAttribute("aria-label", action.textContent + " " + label);
    }
    function toggle() {
      if (children.childElementCount) {
        close();
        action.focus();
        return;
      }
      const cancel = () => {
        close();
        action.focus();
      };
      action.setAttribute("aria-expanded", "true");
      action.textContent = "Close";
      action.setAttribute("aria-label", "Close " + label);
      if (q) {
        const form = editor(
          q,
          (value) => {
            answerQuestion(brief, q.id, value);
            const child = questions(tree).find(
              (node) => node.parent === q.id && node.answer === undefined,
            );
            changed(child ? "tree-" + child.id : "tree-" + q.id);
          },
          cancel,
          null,
          true,
        );
        form.querySelector("h3").id =
          "inline-" + q.id + "-" + (done ? "edit" : state);
        for (const n of [form, ...form.querySelectorAll("[aria-labelledby]")])
          n.setAttribute("aria-labelledby", form.querySelector("h3").id);
        children.append(form);
      } else {
        const form = el("form", null, "stack");
        const target = item ?? {
          topic: label,
          question: prompt,
          note: "",
          resolves: message,
        };
        if (item && !done)
          form.append(
            field("Question for " + label, questionFor(item), (value) => {
              item.question = value;
              text.querySelector("p").textContent = questionFor(item);
              save();
            }),
          );
        const reply = field("Answer for " + label, target.answer, (value) => {
          if (!done && item) {
            item.answer = value;
            save();
          }
        });
        const input = reply.querySelector("textarea");
        input.required = true;
        const actions = el("div", null, "line");
        const submit = el("button", "Save answer", "btn primary");
        actions.append(button("Cancel", cancel), submit);
        if (done)
          actions.prepend(
            button("Reopen question", () => {
              reopen(item);
              updateReview(item);
            }),
          );
        if (!item)
          form.append(
            el(
              "small",
              "Your decision will supersede the conflicting statements in this review.",
            ),
          );
        input.classList.add("reply");
        form.append(reply, actions);
        form.onsubmit = (e) => {
          e.preventDefault();
          if (!input.value.trim()) {
            input.focus();
            return;
          }
          target.answer = input.value.trim();
          if (!item) brief.review.push(target);
          resolve(target);
          updateReview(target);
        };
        children.append(form);
        if (item) children.append(itemControls(target));
      }
      children
        .querySelector(q ? "textarea,input,select" : ".reply")
        ?.focus({ preventScroll: true });
      children.scrollIntoView({ block: "nearest" });
    }
    wrap.append(meta, text, action, children);
    return wrap;
  }
  for (const entry of entries)
    get(
      entry.critical ? "critical" : entry.internal ? "planning" : "open-items",
    ).append(entryRow(entry));
  if (!entries.length)
    get("open-items").append(
      el("p", "All requirements have been addressed.", "quiet"),
    );
  for (const item of brief.review.filter((r) => r.status === "Confirmed")) {
    get("confirmed").append(
      entryRow(
        {
          item,
          key: "review-" + item.topic,
          label: item.topic,
          state: item.automatic ? "From brief" : "Confirmed",
          prompt: item.resolved
            ? item.answer
            : item.suggestion?.reason || "Confirmed during review.",
        },
        true,
      ),
    );
  }
  for (const q of confirmed)
    get("confirmed").append(
      entryRow(
        {
          q,
          key: "tree-" + q.id,
          label: q.id === "budget" ? "Budget amount" : q.label,
          state: tree.inferred.includes(q.id) ? "From brief" : "Confirmed",
          prompt: formatAnswer(q.answer),
        },
        true,
      ),
    );
  get("calculations").replaceChildren(report(tree, plan, changed));
  renderTree(get("question-tree"), tree);
}

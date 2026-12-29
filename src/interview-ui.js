import { formatAnswer, questions, removeFollowUp } from "./interview.js";
import { answerQuestion } from "./questions.js";
import { assess } from "./assessment.js";
import { followUpEditor } from "./follow-up.js";

function el(tag, text, style) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (style) element.className = style;
  return element;
}
function button(text, click, style) {
  const b = el("button", text, style);
  b.type = "button";
  b.onclick = click;
  return b;
}
function heading(text) {
  const h = el("h3", text);
  h.tabIndex = -1;
  return h;
}

export function editor(q, submit, skip, back, inline = false) {
  const form = el("form", undefined, "stack");
  const title = heading(q.prompt);
  title.id = inline ? "inline-prompt" : "question-prompt";
  if (inline) title.className = "sr-only";
  form.append(title);
  if (["currency", "currencyName"].includes(q.id) && q.answer !== undefined)
    form.append(
      el("p", "Changing currency clears the amounts in the previous currency."),
    );
  form.setAttribute("aria-labelledby", title.id);
  let read;
  if (q.options) {
    const multi = q.type === "multi";
    if (multi) form.append(el("p", "Choose all that apply."));
    const inputs = [];
    for (const option of q.options) {
      const label = el("label", option, "include");
      const input = el("input");
      input.type = multi ? "checkbox" : "radio";
      input.name = "answer";
      input.checked = [q.answer].flat().includes(option);
      input.value = option;
      input.onchange = () => {
        if (input.checked && q.id === "features") {
          for (const other of inputs)
            if (
              other !== input &&
              [option, other.value].includes("Base build only")
            )
              other.checked = false;
        }
      };
      label.prepend(input);
      inputs.push(input);
      form.append(label);
    }
    read = () => {
      const values = inputs.filter((i) => i.checked).map((i) => i.value);
      return multi ? values : values[0];
    };
  } else {
    const input = el(q.type === "text" ? "textarea" : "input");
    input.setAttribute("aria-labelledby", title.id);
    input.required = true;
    if (q.type === "text") {
      input.rows = 3;
      input.maxLength = 500;
    } else input.type = q.type;
    if (q.type === "number")
      Object.assign(input, { min: q.min, max: q.max, step: q.step });
    input.value = q.answer ?? "";
    form.append(input);
    read = () =>
      q.type === "number" ? input.valueAsNumber : input.value.trim();
  }
  const error = el("p", "", "error");
  error.setAttribute("role", "alert");
  const actions = el("div", undefined, "line");
  if (back) actions.append(button("Back", back));
  actions.append(
    button(!inline && q.answer === undefined ? "Skip for now" : "Cancel", skip),
    el("button", inline ? "Save answer" : "Save and next", "btn primary"),
  );
  form.append(error, actions);
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      submit(read());
    } catch (err) {
      error.textContent = err.message;
    }
  };
  return form;
}

export function report(tree, result, redraw) {
  const area = el("section", undefined, "stack");
  area.append(heading(result.status), el("strong", result.summary));
  for (const issue of result.issues) area.append(el("p", issue, "error"));
  for (const detail of result.details) area.append(el("p", detail));
  area.append(
    el(
      "p",
      "Estimates assume the work can be shared across the team. Provider readiness is based on your answers.",
    ),
  );
  if (!result.lines.length) return area;
  const form = el("form", undefined, "stack estimates");
  form.append(el("strong", "Work breakdown · person-hours"));
  const estimates = [];
  for (const line of result.lines) {
    if (!line.editable) {
      form.append(el("p", line.label + " · " + line.hours + " h"));
      continue;
    }
    const label = el("label", line.label, "line");
    const input = el("input");
    Object.assign(input, {
      type: "number",
      min: 0,
      max: 1000000,
      step: 0.01,
      value: line.hours,
      required: true,
    });
    estimates.push({ line, input });
    label.append(input);
    form.append(label);
  }
  if (estimates.length) {
    form.prepend(
      el("p", "Feature hours are sample estimates. Adjust them for your team."),
    );
    const actions = el("div", undefined, "line");
    actions.append(
      button("Reset estimates", () => {
        delete tree.estimates;
        redraw();
      }),
      el("button", "Recalculate", "btn"),
    );
    form.append(actions);
    form.onsubmit = (e) => {
      e.preventDefault();
      tree.estimates = Object.fromEntries(
        estimates
          .filter(
            ({ line, input }) => line.defaultHours !== input.valueAsNumber,
          )
          .map(({ line, input }) => [line.label, input.valueAsNumber]),
      );
      redraw();
    };
  }
  area.append(form);
  return area;
}

export function showInterview(body, brief, save, showReport, start) {
  const tree = brief.interview;
  const dialog = body.closest("dialog");
  let last;
  let automatic = false;
  function render(id, afterSave = false) {
    body.querySelector("details")?.dispatchEvent(new Event("cancel"));
    const rows = questions(tree);
    const result = assess(brief).plan;
    const node = rows.find((q) => q.id === id);
    const answered = rows.length - result.pending.length;
    const view = el("div", undefined, "interview");
    const outline = el("div", undefined, "outline");
    const content = el("div", undefined, "stack");
    const nav = el("div", undefined, "line");
    const first = result.pending[0]?.id;
    nav.append(el("span", answered + " of " + rows.length + " answered"));
    if (node) nav.append(button("View feasibility", () => render()));
    else
      nav.append(
        button(
          first ? "Continue questions" : "Review answers",
          () => render(first ?? "features"),
          "btn primary",
        ),
      );
    content.append(nav);
    if (node) {
      const index = rows.indexOf(node);
      const next = () =>
        rows.slice(index + 1).find((q) => q.answer === undefined)?.id;
      const section = el(
        "p",
        node.section + (tree.inferred.includes(id) ? " · From brief" : ""),
        "section-label",
      );
      content.append(section);
      if (node.parent && node.parent !== "features") {
        const parent = rows.find((q) => q.id === node.parent);
        content.append(
          el("p", parent.label + " — " + formatAnswer(parent.answer)),
        );
      }
      content.append(
        editor(
          node,
          (value) => {
            answerQuestion(brief, id, value);
            save();
            const feature =
              node.section !== "Delivery plan" &&
              !id.endsWith("-hours") &&
              node.depth < 8;
            if (feature) last = id;
            const updated = questions(tree);
            const pending = (q) => q.answer === undefined;
            render(
              updated.slice(index + 1).find(pending)?.id ??
                updated.find(pending)?.id,
              feature && JSON.stringify(node.answer) !== JSON.stringify(value),
            );
          },
          () => render(next()),
          index ? () => render(rows[index - 1].id) : null,
        ),
      );
      if (tree.extra.some((q) => q.id === id))
        content.append(
          button("Remove this follow-up", () => {
            if (!window.confirm("Remove this question and its follow-ups?"))
              return;
            removeFollowUp(tree, id);
            save();
            render(node.parent);
          }),
        );
      content.append(el("p", result.summary + " · " + result.status));
    } else {
      content.append(
        report(tree, result, () => {
          save();
          render();
        }),
      );
    }
    if (
      node &&
      node.section !== "Delivery plan" &&
      !node.id.endsWith("-hours")
    ) {
      const label = el(
        "label",
        "Automatically suggest follow-ups with Gemini during this interview",
        "include",
      );
      const toggle = el("input");
      toggle.type = "checkbox";
      toggle.checked = automatic;
      toggle.onchange = () => {
        automatic = toggle.checked;
        if (!automatic)
          content.querySelector("details")?.dispatchEvent(new Event("cancel"));
      };
      label.prepend(toggle);
      content.append(
        label,
        el(
          "p",
          "When enabled, saving a feature answer sends it, a brief excerpt and related decisions to Google.",
        ),
      );
    }
    content.append(
      followUpEditor(
        brief,
        node?.answer !== undefined ? id : last,
        (child) => {
          save();
          render(child);
        },
        afterSave,
        automatic,
      ),
    );
    outline.append(
      el("strong", "Question tree"),
      el(
        "p",
        "Select an answer to edit it. Changing a branch removes answers that no longer apply.",
      ),
    );
    let section;
    for (const q of rows) {
      if (section !== q.section) {
        section = q.section;
        if (section !== "Scope")
          outline.append(el("p", section, "section-label"));
      }
      const item = button(
        q.id.startsWith("ai-") && !q.id.endsWith("-hours") ? q.prompt : q.label,
        () => render(q.id),
      );
      item.style.paddingLeft = 8 + Math.min(5, q.depth) * 9 + "px";
      if (q.id === id) item.setAttribute("aria-current", "step");
      item.append(
        el(
          "small",
          q.answer === undefined
            ? "Unanswered"
            : formatAnswer(q.answer) +
                (tree.inferred.includes(q.id) ? " · From brief" : ""),
        ),
      );
      outline.append(item);
    }
    view.append(content, outline);
    document.getElementById("panel-title").textContent = node
      ? "Guided questions"
      : "Feasibility";
    body.replaceChildren(view);
    dialog.scrollTop = 0;
    const active = outline.querySelector("[aria-current]");
    if (active && active.offsetTop > outline.clientHeight - 60)
      outline.scrollTop = Math.max(
        0,
        active.offsetTop - outline.clientHeight / 2,
      );
    content.querySelector("h3").focus({ preventScroll: true });
  }
  render(
    showReport
      ? undefined
      : (start ??
          questions(tree).find((q) => q.answer === undefined)?.id ??
          "features"),
  );
}

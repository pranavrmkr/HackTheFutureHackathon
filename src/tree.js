import { questions, newInterview, formatAnswer, scope } from "./interview.js";
import { dependencyIssue } from "./feasibility.js";

const collapsed = new WeakMap();
function expandable(item, key, hidden) {
  const list = item.querySelector(":scope > ul");
  if (!list) return;
  const toggle = element("button");
  toggle.className = "branch-toggle";
  const name = item.firstElementChild.firstChild.textContent;
  function update() {
    list.hidden = hidden.has(key);
    toggle.textContent = list.hidden ? "›" : "⌄";
    toggle.setAttribute(
      "aria-label",
      (list.hidden ? "Expand " : "Collapse ") + name,
    );
    toggle.setAttribute("aria-expanded", String(!list.hidden));
  }
  toggle.onclick = () => {
    if (hidden.has(key)) hidden.delete(key);
    else hidden.add(key);
    update();
  };
  item.classList.add("branch");
  item.prepend(toggle);
  update();
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function link(label, id, value) {
  const node = element("button", label);
  node.dataset.action = "interview";
  if (id) node.dataset.question = id;
  if (value) node.append(element("small", value));
  return node;
}
function branch(list, child) {
  const item = element("li");
  item.append(child);
  list.append(item);
  return item;
}
function children(item) {
  let list = item.querySelector(":scope > ul");
  if (!list) {
    list = element("ul");
    item.append(list);
  }
  return list;
}
export function renderTree(container, checks, tree = newInterview()) {
  const rows = questions(tree);
  const roots = element("ul");
  const nodes = new Map();
  const scopeNode = branch(
    roots,
    link(
      "Scope",
      "features",
      tree.answers.features ? "Edit features" : "Select a starting point",
    ),
  );
  nodes.set("features", scopeNode);
  if (!tree.answers.features) {
    for (const name of scope.options) {
      const button = link(name);
      button.dataset.feature = name;
      branch(children(scopeNode), button);
    }
  }
  const groups = new Map();
  for (const q of rows.slice(1)) {
    let parent = nodes.get(q.parent);
    if ((!q.parent || q.parent === "features") && !q.id.startsWith("ai-")) {
      if (!groups.has(q.section)) {
        const group = branch(
          parent ? children(parent) : roots,
          element("strong", q.section),
        );
        groups.set(q.section, group);
      }
      parent = groups.get(q.section);
    }
    const label = q.label === "Follow-up" ? q.prompt : q.label;
    const issue = dependencyIssue(q);
    const inferred = tree.inferred.includes(q.id);
    const text =
      q.answer === undefined
        ? "Open"
        : (issue ? "Check · " : inferred ? "From brief · " : "") +
          formatAnswer(q.answer);
    const button = link(label, q.id, text);
    button.dataset.state =
      issue || inferred
        ? "Unclear"
        : q.answer === undefined
          ? "Missing"
          : "Confirmed";
    button.title = issue ?? q.prompt;
    nodes.set(q.id, branch(children(parent), button));
  }
  const hidden = collapsed.get(tree) ?? new Set();
  collapsed.set(tree, hidden);
  for (const [key, item] of [...nodes, ...groups])
    expandable(item, key, hidden);
  container.replaceChildren(roots);
  checks.replaceChildren();
  for (const section of groups.keys()) {
    if (section === "Delivery plan") continue;
    const items = rows.filter(
      (q) => q.section === section && !q.id.startsWith("ai-"),
    );
    const count = items.filter(
      (q) => q.answer !== undefined && !dependencyIssue(q),
    ).length;
    checks.append(
      element(
        "strong",
        section + " checks · " + count + " of " + items.length + " ready",
      ),
    );
    for (const q of items) {
      const issue = dependencyIssue(q);
      const state = issue
        ? "Unclear"
        : q.answer === undefined
          ? "Missing"
          : tree.inferred.includes(q.id)
            ? "From brief"
            : "Confirmed";
      const button = link(q.label, q.id, issue ? "Needs action" : state);
      button.dataset.state = state;
      button.title = issue ?? q.prompt;
      checks.append(button);
    }
  }
}

import { questions, newInterview, formatAnswer, scope } from "./interview.js";
import { websiteIssue } from "./feasibility.js";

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
    const text = q.answer === undefined ? "Open" : formatAnswer(q.answer);
    const button = link(label, q.id, text);
    button.title = q.prompt;
    nodes.set(q.id, branch(children(parent), button));
  }
  container.replaceChildren(roots);
  const site = rows.filter(
    (q) => q.section === "Website" && !q.id.startsWith("ai-"),
  );
  checks.replaceChildren();
  if (!site.length) return;
  const count = site.filter(
    (q) => q.answer !== undefined && !websiteIssue(q),
  ).length;
  checks.append(
    element(
      "strong",
      "Website checks · " + count + " of " + site.length + " ready",
    ),
  );
  for (const q of site) {
    const issue = websiteIssue(q);
    const state = issue
      ? "Unclear"
      : q.answer === undefined
        ? "Missing"
        : "Confirmed";
    const button = link(q.label, q.id, issue ? "Needs action" : state);
    button.dataset.state = state;
    button.title = issue ?? q.prompt;
    checks.append(button);
  }
}

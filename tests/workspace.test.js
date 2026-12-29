import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

test("a review survives switching drafts and the user can remove it", async (t) => {
  const html = await readFile(
    new URL("../index.html", import.meta.url),
    "utf8",
  );
  const { window } = new JSDOM(html, { url: "http://localhost/" });
  t.after(() => window.close());
  const { document } = window;
  Object.assign(globalThis, {
    window,
    document,
    location: window.location,
    Option: window.Option,
    Element: window.Element,
    Node: window.Node,
  });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.localStorage.setItem(
    "briefready:v1:draft",
    JSON.stringify({
      title: "Restored draft",
      text: "Previous brief",
      review: (await import("../src/briefs.js")).createBrief().review,
      updated: 1,
    }),
  );
  window.scrollTo = () => {};
  for (const panel of document.querySelectorAll("dialog")) {
    panel.showModal = () => {
      panel.open = true;
    };
    panel.close = () => {
      panel.open = false;
    };
  }
  await import("../src/main.js");
  const find = (selector) => document.querySelector(selector);
  const click = (selector) => find(selector).click();
  function edit(selector, value, event = "input") {
    const el = find(selector);
    el.value = value;
    el.dispatchEvent(new window.Event(event));
  }
  assert.equal(find("#title").value, "Restored draft");
  window.localStorage.clear();
  click("#use-ai");
  click("#example");
  click('[data-action="example"]');
  assert.ok(find("#results").hidden);
  click("#analyze");
  const row = (name) => '[data-entry="review-' + name + '"]';
  const expand = (name) => click(row(name) + " .answer");
  expand("Timeline");
  assert.equal(find("#title").value, "Website redesign");
  edit('[aria-label="Timeline status"]', "Confirmed", "change");
  expand("Timeline");
  edit('[aria-label="Timeline note"]', "July 10");
  edit("#topic", "Hosting");
  click("#add-topic button");
  expand("Hosting");
  edit('[aria-label="Hosting status"]', "Missing", "change");
  if (!find('[aria-label="Hosting note"]')) expand("Hosting");
  edit('[aria-label="Hosting note"]', "Who owns the domain?");
  assert.equal(find(row("Hosting")).dataset.issue, "Missing");
  edit("#topic", " hosting ");
  click("#add-topic button");
  assert.equal(document.querySelectorAll('[data-entry^="review-"]').length, 5);
  click('[data-action="new"]');
  assert.equal(find("#text").value, "");
  edit("#title", "<b>Proposal</b>");
  edit("#text", "Build a shop");
  assert.equal(find("#count").textContent, "3 words");
  click('[data-action="library"]');
  assert.equal(document.querySelectorAll(".entry").length, 2);
  assert.equal(find(".entry b"), null);
  const example = Array.from(
    document.querySelectorAll(".entry button:first-child"),
  ).find((el) => el.textContent.includes("Website redesign"));
  example.click();
  expand("Timeline");
  expand("Hosting");
  assert.equal(find('[aria-label="Timeline note"]').value, "July 10");
  assert.equal(find('[aria-label="Timeline status"]').value, "Confirmed");
  assert.equal(
    find('[aria-label="Hosting note"]').value,
    "Who owns the domain?",
  );
  window.confirm = () => true;
  click(row("Hosting") + " .error");
  assert.equal(document.querySelectorAll('[data-entry^="review-"]').length, 4);
  click('[data-action="library"]');
  click('[aria-label="Delete Website redesign"]');
  assert.equal(find("#title").value, "");
  assert.equal(document.querySelectorAll(".entry").length, 1);
  click(".entry button");
  assert.equal(find("#title").value, "<b>Proposal</b>");
  const file = find("#file");
  Object.defineProperty(file, "files", {
    value: [
      {
        name: "Overview.md",
        size: 10,
        arrayBuffer: async () => new TextEncoder().encode("Brief text").buffer,
      },
    ],
  });
  await file.onchange();
  assert.equal(find("#title").value, "Overview");
  assert.equal(find("#text").value, "Brief text");
  assert.equal(window.localStorage.length, 2);
  edit("#text", "Build an app. Deadline TBD. Approved by Morgan.");
  click("#analyze");
  assert.equal(find(row("Budget")).dataset.issue, "Missing");
  assert.equal(find(row("Timeline")).dataset.issue, "Unclear");
  click(row("Deliverables") + " .excerpt");
  const editor = find("#text");
  assert.equal(
    editor.value.slice(editor.selectionStart, editor.selectionEnd),
    "Build an app.",
  );
  click("#close-drawer");
  expand("Budget");
  edit('[aria-label="Budget status"]', "Confirmed", "change");
  click('[data-action="drawer"]');
  edit("#text", "Launch on June 21.");
  click("#analyze");
  assert.equal(find(row("Timeline")).dataset.issue, "From brief");
  assert.equal(find(row("Budget")).dataset.issue, "Confirmed");
  expand("Deliverables");
  edit(row("Deliverables") + " .reply", "Publish the menu as a PDF.");
  click(row("Deliverables") + " .btn");
  assert.match(find(row("Deliverables")).textContent, /menu as a PDF/);
  click("#history");
  edit("#panel-body input", "Client call");
  click("#panel-body form button");
  click("#close");
  click('[data-action="drawer"]');
  edit("#text", "Changed deadline");
  click("#analyze");
  click("#history");
  assert.match(find("#panel summary").textContent, /Client call/);
  click("#panel details .btn");
  assert.equal(find("#text").value, "Launch on June 21.");
  assert.match(find(row("Deliverables")).textContent, /menu as a PDF/);
  click("#history");
  assert.equal(document.querySelectorAll("#panel details").length, 2);
  click("#close");
  expand("Budget");
  edit('[aria-label="Budget note"]', "Internal quote");
  click("#export");
  assert.match(find("#final pre").textContent, /Publish the menu/);
  assert.doesNotMatch(find("#final pre").textContent, /Internal quote/);
  click("#export-body .include input");
  assert.match(find("#final pre").textContent, /Internal quote/);
  edit("#export-body select", "md", "change");
  assert.match(find("#final pre").textContent, /## Confirmed decisions/);
  let download;
  window.HTMLAnchorElement.prototype.click = function () {
    download = { name: this.download, url: this.href };
  };
  click("#download");
  assert.equal(download.name, "Overview-brief.md");
  const response = await fetch(download.url);
  assert.equal(await response.text(), find("#final pre").textContent);
});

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
  const panel = document.querySelector("dialog");
  panel.showModal = () => {
    panel.open = true;
  };
  panel.close = () => {
    panel.open = false;
  };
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
  click('[data-action="example"]');
  assert.equal(find("#title").value, "Website redesign");
  edit('[aria-label="Timeline status"]', "Confirmed", "change");
  edit('[aria-label="Timeline note"]', "July 10");
  edit("#topic", "Hosting");
  click("#add-topic button");
  edit('[aria-label="Hosting status"]', "Missing", "change");
  edit('[aria-label="Hosting note"]', "Who owns the domain?");
  assert.match(find("#progress").textContent, /4 of 5 reviewed/);
  edit("#topic", " hosting ");
  click("#add-topic button");
  assert.equal(document.querySelectorAll(".item").length, 5);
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
  assert.equal(find('[aria-label="Timeline note"]').value, "July 10");
  assert.equal(find('[aria-label="Timeline status"]').value, "Confirmed");
  assert.equal(
    find('[aria-label="Hosting note"]').value,
    "Who owns the domain?",
  );
  window.confirm = () => true;
  click('[aria-label="Remove Hosting"]');
  assert.equal(document.querySelectorAll(".item").length, 4);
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
  assert.equal(find('[aria-label="Budget status"]').value, "Missing");
  assert.equal(find('[aria-label="Timeline status"]').value, "Unclear");
  click(".finding button");
  const editor = find("#text");
  assert.equal(
    editor.value.slice(editor.selectionStart, editor.selectionEnd),
    "Build an app.",
  );
  edit('[aria-label="Budget status"]', "Confirmed", "change");
  edit("#text", "Launch on June 21.");
  assert.equal(find(".finding button"), null);
  assert.equal(find('[aria-label="Timeline status"]').value, "Unreviewed");
  click("#analyze");
  assert.equal(find('[aria-label="Timeline status"]').value, "Confirmed");
  assert.equal(find('[aria-label="Budget status"]').value, "Confirmed");
  click('[data-action="questions"]');
  assert.equal(find(".question strong").textContent, "Deliverables");
  const reply = ".question label:last-of-type textarea";
  edit(reply, "Publish the menu as a PDF.");
  click(".question button");
  click("#close");
  assert.equal(find('[aria-label="Deliverables status"]').value, "Confirmed");
  assert.match(find(".finding").textContent, /menu as a PDF/);
  click("#analyze");
  assert.equal(find('[aria-label="Deliverables status"]').value, "Confirmed");
  click("#history");
  edit("#panel-body input", "Client call");
  click("#panel-body form button");
  click("#close");
  edit("#text", "Changed deadline");
  click("#history");
  assert.match(find("summary").textContent, /Client call/);
  click("details .btn");
  assert.equal(find("#text").value, "Launch on June 21.");
  assert.match(find(".finding").textContent, /menu as a PDF/);
  click("#history");
  assert.equal(document.querySelectorAll("details").length, 2);
  click("#close");
  edit('[aria-label="Budget note"]', "Internal quote");
  click("#export");
  assert.match(find("pre").textContent, /Publish the menu/);
  assert.doesNotMatch(find("pre").textContent, /Internal quote/);
  click(".include input");
  assert.match(find("pre").textContent, /Internal quote/);
  edit("#panel-body select", "md", "change");
  assert.match(find("pre").textContent, /## Confirmed decisions/);
  let download;
  window.HTMLAnchorElement.prototype.click = function () {
    download = { name: this.download, url: this.href };
  };
  click("#download");
  assert.equal(download.name, "Overview-brief.md");
  const response = await fetch(download.url);
  assert.equal(await response.text(), find("pre").textContent);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  createBrief,
  hasContent,
  notebook,
  readText,
  DraftConflict,
} from "../src/briefs.js";

function memory() {
  const data = new Map();
  return {
    get length() {
      return data.size;
    },
    key: (index) => Array.from(data.keys())[index],
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

test("new briefs and copies of the example have independent reviews", () => {
  const one = createBrief(true);
  one.review[0].status = "Missing";
  assert.equal(createBrief(true).review[0].status, "Confirmed");
  assert.equal(hasContent(createBrief()), false);
  assert.equal(hasContent(one), true);
});

test("editing and deleting a draft preserves other briefs and unrelated data", () => {
  const storage = memory();
  storage.setItem("unrelated", "keep");
  storage.setItem("briefready:v1:broken", "{");
  const book = notebook(storage);
  const first = book.save(createBrief(true));
  const second = book.save({ ...createBrief(), text: "two" });
  first.review[1].note = "By July 10";
  book.save(first);
  assert.equal(book.list().length, 2);
  book.remove(second);
  assert.equal(notebook(storage).list()[0].review[1].note, "By July 10");
  assert.equal(storage.getItem("unrelated"), "keep");
});

test("failed writes are reported to the editor", () => {
  const book = notebook({
    setItem() {
      throw Error("Quota exceeded");
    },
  });
  assert.throws(() => book.save(createBrief(true)), /Quota/);
});

test("bad data in one draft or snapshot cannot hide the rest", () => {
  const storage = memory();
  storage.setItem("briefready:v1:bad", "null");
  storage.setItem(
    "briefready:v1:old",
    JSON.stringify({
      ...createBrief(true),
      versions: [null, { state: {} }],
      updated: 1,
    }),
  );
  const book = notebook(storage);
  const [old] = book.list();
  assert.deepEqual(old.versions, []);
  const revised = book.save(old);
  assert.equal(revised.id, "old");
  assert.ok(revised.revision);
});

test("stale tabs cannot overwrite, delete or resurrect a newer draft", () => {
  const book = notebook(memory());
  const first = book.save(createBrief(true));
  const newer = book.save({ ...first, title: "Updated" });
  assert.throws(() => book.save(first), DraftConflict);
  assert.throws(() => book.remove(first), DraftConflict);
  assert.equal(book.list()[0].title, "Updated");
  book.remove(newer);
  assert.throws(() => book.save(newer), DraftConflict);
});

test("imports keep formatting and reject invalid, empty or oversized files", () => {
  const encode = (value) => new TextEncoder().encode(value);
  const text = "# Café\n\nLaunch in July";
  assert.equal(readText("Brief.MD", encode(text)), text);
  assert.throws(() => readText("brief.pdf", encode(text)), /Choose/);
  assert.throws(() => readText("brief.txt", encode(" ")), /empty/);
  assert.throws(() => readText("brief.txt", new Uint8Array([255])), /UTF-8/);
  assert.throws(() => readText("brief.txt", new Uint8Array(524289)), /512 KB/);
});

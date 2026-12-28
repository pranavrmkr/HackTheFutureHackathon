import { validInterview } from "./interview.js";

export const topics = ["Deliverables", "Timeline", "Budget", "Approval"];
export const statuses = ["Unreviewed", "Confirmed", "Unclear", "Missing"];

export function createBrief(example = false) {
  const review = topics.map((topic) => ({
    topic,
    status: statuses[0],
    note: "",
  }));
  if (!example) return { title: "", text: "", review };
  review[0].status = "Confirmed";
  review[0].note = "Home, menu, and contact pages";
  review[1].status = "Unclear";
  review[1].note = "What date should the site go live?";
  review[2].status = "Missing";
  review[2].note = "How much can we spend on design and development?";
  for (const item of review.slice(0, 3)) item.automatic = true;
  return {
    title: "Website redesign",
    text: "Our café needs a new website with three pages: home, menu, and contact. It should work well on phones.\n\nWe’d like to launch early next month, before our summer menu comes out. The café owner will sign off on the final designs.",
    review,
  };
}

export function hasContent(brief) {
  return Boolean(
    brief.review.length > topics.length ||
    Object.keys(brief.interview?.answers ?? {}).length ||
    brief.title.trim() ||
    brief.text.trim() ||
    brief.review.some(
      (item) => item.note.trim() || item.status !== statuses[0],
    ),
  );
}

export function readText(name, bytes) {
  if (!/\.(txt|md)$/i.test(name)) throw Error("Choose a .txt or .md file.");
  if (bytes.byteLength > 512 * 1024)
    throw Error("Choose a file smaller than 512 KB.");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw Error("Save the file as UTF-8 text and try again.");
  }
  if (text.includes("\0")) throw Error("Choose a plain text file.");
  if (!text.trim())
    throw Error("This file is empty. Choose a different brief.");
  return text;
}

const prefix = "briefready:v1:";

function validState(entry) {
  return (
    typeof entry?.title === "string" &&
    typeof entry.text === "string" &&
    (entry.interview === undefined || validInterview(entry.interview)) &&
    Array.isArray(entry.review) &&
    entry.review.length >= topics.length &&
    entry.review.every(
      (row, index) =>
        typeof row?.topic === "string" &&
        (index >= topics.length || row.topic === topics[index]) &&
        statuses.includes(row.status) &&
        typeof row.note === "string" &&
        (row.question === undefined || typeof row.question === "string") &&
        (row.answer === undefined || typeof row.answer === "string") &&
        (!row.resolved || (row.status === "Confirmed" && row.answer?.trim())),
    )
  );
}

export class DraftConflict extends Error {}

export function notebook(storage) {
  function list() {
    const entries = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const entry = JSON.parse(storage.getItem(key));
        if (validState(entry)) {
          if (entry.versions !== undefined) {
            entry.versions = Array.isArray(entry.versions)
              ? entry.versions.filter(
                  (version) =>
                    validState(version?.state) &&
                    typeof version.label === "string",
                )
              : [];
          }
          entries.push({ ...entry, id: key.slice(prefix.length) });
        }
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
    }
    return entries.sort((a, b) => b.updated - a.updated);
  }

  // Older saved drafts predate revision IDs. Comparing timestamps keeps them editable.
  function assertCurrent(brief) {
    const stored = JSON.parse(storage.getItem(prefix + brief.id) ?? "null");
    if (
      !stored ||
      stored.revision !== brief.revision ||
      stored.updated !== brief.updated
    ) {
      throw new DraftConflict("This brief changed in another tab.");
    }
  }

  function save(brief) {
    if (brief.id) assertCurrent(brief);
    const id = brief.id ?? crypto.randomUUID();
    const entry = {
      ...brief,
      id,
      updated: Date.now(),
      revision: crypto.randomUUID(),
    };
    storage.setItem(prefix + id, JSON.stringify(entry));
    return entry;
  }

  return {
    list,
    save,
    remove(entry) {
      assertCurrent(entry);
      storage.removeItem(prefix + entry.id);
    },
  };
}

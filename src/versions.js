import { questions, formatAnswer } from "./interview.js";
function snapshot({ title, text, review, analyzed, interview }) {
  return {
    title,
    text,
    review: structuredClone(review),
    analyzed,
    interview: structuredClone(interview),
  };
}

function remember(brief, label) {
  const entries = brief.versions ?? [];
  const state = snapshot(brief);
  if (entries[0] && JSON.stringify(entries[0].state) === JSON.stringify(state))
    return entries;
  return [{ label, created: Date.now(), state }, ...entries];
}

export function saveVersion(brief, label) {
  return {
    ...brief,
    versions: remember(brief, label.trim() || "Saved version"),
  };
}

export function restoreVersion(brief, version) {
  return {
    ...brief,
    ...snapshot(version.state),
    versions: remember(brief, "Before restore"),
  };
}

export function showVersions(body, brief, persist, close) {
  body.replaceChildren(
    document.getElementById("versions").content.cloneNode(true),
  );
  const form = body.querySelector("form");
  const status = body.querySelector("[role=status]");
  const entries = brief.versions ?? [];
  function commit(next) {
    const saved = persist(next);
    if (!saved) {
      status.textContent =
        "Couldn’t save this change. Check storage space in this browser.";
      return;
    }
    showVersions(body, saved, persist, close);
    body.querySelector("input").focus();
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    const next = saveVersion(brief, form.querySelector("input").value);
    if (entries === next.versions) {
      status.textContent = "The latest version already matches this draft.";
      return;
    }
    commit(next);
  };
  for (const version of entries) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent =
      version.label + " · " + new Date(version.created).toLocaleString();
    const preview = document.createElement("pre");
    preview.tabIndex = 0;
    preview.setAttribute("aria-label", "Saved version preview");
    const { title, text, review } = version.state;
    preview.textContent = [
      title,
      text,
      ...(version.state.interview
        ? questions(version.state.interview)
            .filter((q) => q.answer !== undefined)
            .map((q) => q.prompt + " — " + formatAnswer(q.answer))
        : []),
      ...review.map((item) =>
        [
          item.topic + " — " + item.status,
          item.note,
          item.question,
          item.answer,
        ]
          .filter(Boolean)
          .join("\n"),
      ),
    ].join("\n\n");
    const buttons = document.createElement("div");
    buttons.className = "line";
    const remove = document.createElement("button");
    remove.textContent = "Delete version";
    remove.onclick = () => {
      if (
        window.confirm(
          "Delete this saved version? The current draft will stay as it is.",
        )
      )
        commit({
          ...brief,
          versions: entries.filter((entry) => entry !== version),
        });
    };
    const restore = document.createElement("button");
    restore.textContent = "Restore version";
    restore.className = "btn";
    restore.onclick = () => {
      if (
        !window.confirm(
          "Restore this version? Your latest changes will stay in version history.",
        )
      )
        return;
      if (persist(restoreVersion(brief, version))) close();
      else
        status.textContent =
          "Couldn’t restore this version. Check browser storage.";
    };
    buttons.append(remove, restore);
    details.append(summary, preview, buttons);
    body.append(details);
  }
  if (!entries.length) status.textContent = "No saved versions yet.";
}

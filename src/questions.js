const prompts = new Map([
  ["Deliverables", "Which deliverables and formats do you expect at handoff?"],
  [
    "Timeline",
    "What is the final delivery date, and are there intermediate milestones?",
  ],
  ["Budget", "What total budget and currency should we plan for?"],
  ["Approval", "Who has final sign-off, and how should we request approval?"],
]);

export function needsAnswer(item) {
  return item.status === "Unclear" || item.status === "Missing";
}

export function questionFor(item) {
  if (item.question?.trim()) return item.question.trim();
  return (
    prompts.get(item.topic) ??
    "What should we agree on for “" + item.topic + "”?"
  );
}

export function questionList(brief) {
  return brief.review
    .filter(needsAnswer)
    .map((item, index) => index + 1 + ". " + questionFor(item))
    .join("\n");
}

export function resolve(item) {
  if (!item.answer?.trim()) return false;
  item.question = questionFor(item);
  item.resolved = true;
  item.status = "Confirmed";
  item.automatic = false;
  return true;
}

export function reopen(item) {
  item.resolved = false;
  item.status = "Unclear";
  item.automatic = false;
}

// The clipboard may be unavailable in local or embedded previews.
export async function copyText(value, feedback) {
  try {
    await navigator.clipboard.writeText(value);
    feedback.textContent = "Copied to clipboard.";
  } catch {
    const fallback = document.createElement("textarea");
    fallback.value = value;
    fallback.readOnly = true;
    fallback.setAttribute("aria-label", "Text to copy");
    feedback.textContent = "Select and copy the text below.";
    feedback.append(fallback);
    fallback.select();
  }
}

export function showQuestions(body, brief, save, refresh) {
  const open = brief.review.filter(needsAnswer);
  const answered = brief.review.filter((item) => item.resolved);
  body.replaceChildren();
  const guide = document.createElement("button");
  guide.dataset.action = "interview";
  guide.textContent = "Explore features in guided questions";
  body.append(guide);
  if (!open.length) {
    const empty = document.createElement("p");
    empty.textContent = brief.review.some(
      (item) => item.status === "Unreviewed",
    )
      ? "Analyze the brief or mark a requirement unclear or missing to generate questions."
      : "No open questions.";
    body.append(empty);
  } else {
    const copy = document.createElement("button");
    copy.className = "btn";
    copy.textContent = "Copy open questions";
    const feedback = document.createElement("div");
    feedback.setAttribute("role", "status");
    copy.onclick = () => copyText(questionList(brief), feedback);
    body.append(copy, feedback);
  }
  for (const item of [...open, ...answered]) {
    const card = document.getElementById("follow-up").content.cloneNode(true);
    const heading = card.querySelector("strong");
    heading.textContent = item.topic;
    const [question, answer] = card.querySelectorAll("textarea");
    question.setAttribute("aria-label", "Question for " + item.topic);
    answer.setAttribute("aria-label", "Client answer for " + item.topic);
    const button = card.querySelector("button");
    question.value = questionFor(item);
    answer.value = item.answer ?? "";
    question.readOnly = answer.readOnly = !!item.resolved;
    button.textContent = item.resolved ? "Reopen question" : "Confirm answer";
    button.setAttribute(
      "aria-label",
      button.textContent + " for " + item.topic,
    );
    const sync = () => {
      button.disabled =
        !item.resolved && (!answer.value.trim() || !question.value.trim());
    };
    sync();
    question.oninput = () => {
      item.question = question.value;
      sync();
      save();
    };
    answer.oninput = () => {
      item.answer = answer.value;
      sync();
      save();
    };
    button.onclick = () => {
      if (item.resolved) reopen(item);
      else if (!resolve(item)) return;
      save();
      refresh();
      showQuestions(body, brief, save, refresh);
      body.querySelector("button")?.focus();
    };
    body.append(card);
  }
}

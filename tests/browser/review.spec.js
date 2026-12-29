import { analyse, example, guide, notes } from "./workflow.js";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

async function audit(page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const issues = violations.map(({ id, nodes }) => ({
    id,
    details: nodes.map((n) => [n.target, n.failureSummary]),
  }));
  expect.soft(issues).toEqual([]);
}

test("keyboard navigation, analysis and dialogs remain accessible", async ({
  page,
}) => {
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to brief" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#text")).toBeFocused();
  await audit(page);
  await example(page);
  await expect(page.locator("#review-title")).toBeFocused();
  for (const id of ["confirmed", "calculations", "question-tree"])
    await expect(page.locator("#" + id)).toBeHidden();
  await page.locator("[data-action=drawer]").click();
  await expect(page.locator("#text")).toBeFocused();
  await audit(page);
  await page.keyboard.press("Escape");
  await page.locator("#export").click();
  await audit(page);
  await page.locator("[data-action=results]").click();
  await audit(page);
  for (const name of [/Versions/, /My briefs/, /How it works/]) {
    const trigger = page.getByRole("button", { name });
    await trigger.press("Enter");
    const panel = page.getByRole("dialog");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name: "Close" })).toBeFocused();
    await audit(page);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
});

test("file import through revision and a real Markdown download", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.locator("#file").setInputFiles({
    name: "Launch.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Build a dashboard.\r\nDeadline TBD.\r\nBudget $4000. Approved by Sam.",
    ),
  });
  await analyse(page);
  await expect(page.locator('[data-entry="review-Timeline"]')).toHaveAttribute(
    "data-issue",
    "Unclear",
  );
  await page.getByRole("button", { name: /Deadline TBD/ }).click();
  const selected = await page
    .locator("#text")
    .evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd));
  expect(selected).toBe("Deadline TBD.");
  await page.keyboard.press("Escape");
  await notes(page, "Timeline", "Private note");
  const timeline = page.locator('[data-entry="review-Timeline"]');
  await timeline.getByLabel("Answer for Timeline").fill("July 20");
  await timeline.getByText("Save answer").click();
  await page.getByText("Versions").click();
  await page.getByLabel("Version name").fill("Reviewed");
  await page.getByText("Save version").click();
  await page.keyboard.press("Escape");
  await page.locator("[data-action=drawer]").click();
  await page.locator("#text").fill("Changed scope");
  await analyse(page);
  await page.reload();
  await expect(page.locator("#text")).toHaveValue("Changed scope");
  await page.getByText("Versions").click();
  await page.locator("#panel summary").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Restore version").click();
  await expect(timeline).toHaveAttribute("data-issue", "Confirmed");
  await page.locator("#export").click();
  await page.getByLabel("Format").selectOption("md");
  const downloading = page.waitForEvent("download");
  await page.getByText("Download file").click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("Launch-brief.md");
  const report = await readFile(await file.path(), "utf8");
  expect(report).toContain("July 20");
  expect(report).not.toContain("Private note");
  expect(report).toBe(await page.locator("pre").textContent());
  expect(errors).toEqual([]);
});

test("small screens keep actions and dialogs within reach", async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await page.locator("nav [data-action=new]").click();
    await example(page);
    const guided = page.getByRole("button", { name: "Guided questions" });
    const copy = page.locator("#copy-all");
    await expect(guided).toBeVisible();
    expect(await guided.evaluate((button) => button.offsetTop)).toBe(
      await copy.evaluate((button) => button.offsetTop),
    );
    await page.locator("#tree-section summary").click();
    await page.locator("#feasibility summary").click();
    await expect
      .soft(page.getByRole("button", { name: "How it works" }))
      .toBeVisible();
    expect
      .soft(await page.locator("html").evaluate((el) => el.scrollWidth))
      .toBeLessThanOrEqual(width);
    for (const name of [
      /View\/Edit Brief/,
      /Guided questions/,
      /Versions/,
      /My briefs/,
      /How it works/,
    ]) {
      await page.getByRole("button", { name }).click();
      const panel = page.getByRole("dialog");
      expect
        .soft(
          await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
          name.toString() + " at " + width,
        )
        .toBe(0);
      for (const button of await panel.getByRole("button").all()) {
        expect
          .soft(
            await button.evaluate((el) => el.scrollWidth - el.clientWidth),
            await button.textContent(),
          )
          .toBeLessThanOrEqual(1);
      }
      await page.keyboard.press("Escape");
    }
  }
});

test("two tabs keep independent copies when editing the same draft", async ({
  page,
  context,
}) => {
  await page.locator("#title").fill("Shared");
  await page.locator("#text").fill("First");
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.locator("#text")).toHaveValue("First");
  await page.locator("#text").fill("Newer change");
  await second.locator("#text").fill("Separate edit");
  await expect(
    second.getByRole("status").filter({ hasText: "separate copy" }),
  ).toBeVisible();
  await second.reload();
  await expect(second.locator("#text")).toHaveValue("Separate edit");
  await second.getByText("My briefs").click();
  await second
    .locator(".entry button:first-child")
    .filter({ hasNotText: "(copy)" })
    .click();
  await expect(second.locator("#text")).toHaveValue("Newer change");
});

test("a rejected import leaves the open draft intact", async ({ page }) => {
  await page.locator("#text").fill("Current work");
  await page.locator("#file").setInputFiles({
    name: "empty.md",
    mimeType: "text/markdown",
    buffer: Buffer.alloc(0),
  });
  await expect(page.locator("#file-status")).toContainText("empty");
  await expect(page.locator("#text")).toHaveValue("Current work");
  await page.reload();
  await expect(page.locator("#text")).toHaveValue("Current work");
});

test("storage failure warns before switching drafts and allows export", async ({
  page,
}) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await page.locator("#text").fill("Unsaved scope");
  await expect(page.getByRole("alert")).toContainText("Couldn’t save");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "New brief" }).click();
  await expect(page.locator("#text")).toHaveValue("Unsaved scope");
  await analyse(page);
  await page.locator("#export").click();
  await expect(page.locator("pre")).toContainText("Unsaved scope");
});

test("the guided interview updates time, cost and dependencies as the scope changes", async ({
  page,
}) => {
  const panel = page.getByRole("dialog");
  const next = () => panel.getByText("Save and next").click();
  const choose = async (...options) => {
    for (const name of options)
      await panel.getByLabel(name, { exact: true }).check();
    await next();
  };
  const number = async (value) => {
    await panel.getByRole("spinbutton").fill(String(value));
    await next();
  };
  await analyse(page, "A new project");
  await guide(page);
  await choose("Payments");
  await choose("Online");
  await choose("Cards", "UPI");
  await audit(page);
  await choose("Razorpay");
  await choose("Yes");
  await choose("Percentage");
  await number(2);
  await choose("No");
  await choose("Yes");
  await number(20);
  await number(1);
  await number(5);
  await choose("Working days");
  await number(10);
  await choose("INR");
  await number(5000);
  await number(100);
  await number(50);
  await expect(panel.locator("h3")).toHaveText("Fits the plan");
  await expect(panel).toContainText("Cost · INR 4,950");
  await audit(page);
  await panel.getByLabel("Online checkout").fill("25");
  await panel.getByText("Recalculate").click();
  await expect(panel).toContainText("Over budget by INR 850");
  await expect(panel).toContainText("Short by 8 person-hours");
  await page.reload();
  await expect(page.locator("#critical")).toContainText(
    "Over budget by INR 850",
  );
  await guide(page);
  await panel.getByText("View feasibility").click();
  await expect(panel).toContainText("Over budget by INR 850");
  await panel.getByRole("button", { name: /Payment type/ }).click();
  await choose("Offline");
  await choose("At pickup");
  await expect(panel.locator("h3")).toHaveText("Fits the plan");
  await expect(panel).toContainText("Cost · INR 2,450");
  await page.keyboard.press("Escape");
  await page.locator("#export").click();
  await expect(page.locator("#final pre")).toContainText("At pickup");
  await expect(page.locator("#final pre")).not.toContainText("Razorpay");
});

test("website checks open a specific branch directly from the editor", async ({
  page,
}) => {
  await page
    .locator("#text")
    .fill(
      "Build a responsive website with a contact form and existing hosting. Pages: Home, Gallery, Contact.",
    );
  await analyse(page);
  const tree = page.locator("#question-tree");
  const checks = page.locator("#open-items");
  await page.locator("#tree-section summary").click();
  await expect(tree).toBeVisible();
  await expect(tree).toContainText("Form destination");
  await expect(tree).toContainText("Responsive");
  await expect(checks).toContainText("Colour schemeMissing");
  await tree.getByRole("button", { name: /^Colour scheme/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Create a palette").check();
  await dialog.getByText("Save and next").click();
  await dialog.getByRole("textbox").fill("Warm neutrals with orange accents");
  await dialog.getByText("Save and next").click();
  await page.keyboard.press("Escape");
  await expect(tree).toContainText("Warm neutrals");
  await tree.getByRole("button", { name: /Hosting access/ }).click();
  await dialog.getByLabel("No", { exact: true }).check();
  await dialog.getByText("Save and next").click();
  await dialog.getByText("View feasibility").click();
  await expect(dialog).toContainText("Arrange deployment access");
});

test("inferred answers skip known steps and Gemini failure keeps manual follow-ups usable", async ({
  page,
}) => {
  const panel = page.getByRole("dialog");
  let requested = false;
  await page.route("**/api/question", (route) => {
    requested = true;
    return route.abort();
  });
  await page
    .locator("#text")
    .fill("Online payments with UPI via Razorpay. No extra fees.");
  await analyse(page);
  await guide(page);
  await expect(panel.locator("h3")).toContainText("refunds");
  await panel.locator("summary").click();
  await panel.getByLabel("Expand an answer").selectOption("methods");
  expect(requested).toBe(false);
  await panel.getByText("Ask Gemini Flash").click();
  await expect(panel).toContainText("Gemini unavailable");
  expect(requested).toBe(true);
  await panel
    .getByLabel("New question")
    .fill("How should failed transactions be retried?");
  await panel.getByText("Add question", { exact: true }).click();
  await panel.getByRole("textbox").fill("Retry once");
  await panel.getByText("Save and next").click();
  await expect(panel.locator("h3")).toContainText("extra person-hours");
  await page.reload();
  await guide(page);
  await expect(panel).toContainText("Retry once");
});

test("Gemini suggests a reviewable question for the selected website answer", async ({
  page,
}) => {
  const panel = page.getByRole("dialog");
  const prompt = "What should happen to the logo on dark backgrounds?";
  await page.route("**/api/question", (route) => {
    const data = route.request().postDataJSON();
    expect(Object.keys(data)).toEqual(["context"]);
    expect(data.context).toContain("#AABBCC");
    expect(data.context).not.toContain("private note");
    return route.fulfill({ json: { question: prompt } });
  });
  await page.locator("#text").fill("Website. Colours #AABBCC and #223344.");
  await analyse(page);
  await notes(page, "Timeline", "private note");
  await guide(page);
  await panel.locator("summary").click();
  await panel.getByLabel("Expand an answer").selectOption("colours");
  await panel.getByText("Ask Gemini Flash").click();
  await expect(panel.getByLabel("New question")).toHaveValue(prompt);
  await panel.getByText("Add question", { exact: true }).click();
  await expect(panel.locator("h3")).toHaveText(prompt);
});

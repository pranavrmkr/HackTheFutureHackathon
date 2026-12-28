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
  await page.getByText("Load example").click();
  await page.getByRole("button", { name: "Analyze brief" }).press("Enter");
  await expect(page.getByText("Review checklist")).toBeFocused();
  await audit(page);
  for (const name of [
    /Follow-ups/,
    /Versions/,
    /Export/,
    /My briefs/,
    /How it works/,
  ]) {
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
  await page.getByRole("button", { name: "Analyze brief" }).click();
  await expect(page.getByLabel("Timeline status")).toHaveValue("Unclear");
  await page.getByRole("button", { name: /Deadline TBD/ }).click();
  const selected = await page
    .locator("#text")
    .evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd));
  expect(selected).toBe("Deadline TBD.");
  await page.getByLabel("Timeline note").fill("Private note");
  await page.getByText("Follow-ups").click();
  await page.getByLabel("Client answer").fill("July 20");
  await page.getByText("Confirm answer").click();
  await page.keyboard.press("Escape");
  await page.getByText("Versions").click();
  await page.getByLabel("Version name").fill("Reviewed");
  await page.getByText("Save version").click();
  await page.keyboard.press("Escape");
  await page.locator("#text").fill("Changed scope");
  await page.reload();
  await expect(page.locator("#text")).toHaveValue("Changed scope");
  await page.getByText("Versions").click();
  await page.locator("summary").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Restore version").click();
  await expect(page.getByLabel("Timeline status")).toHaveValue("Confirmed");
  await page.getByText("Export").click();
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
    await page.getByText("Load example").click();
    await page.getByRole("button", { name: "Analyze brief" }).click();
    await expect
      .soft(page.getByRole("button", { name: "How it works" }))
      .toBeVisible();
    expect
      .soft(await page.locator("html").evaluate((el) => el.scrollWidth))
      .toBeLessThanOrEqual(width);
    for (const name of [
      /Follow-ups/,
      /Versions/,
      /Export/,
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
  await expect(page.getByRole("alert")).toContainText("empty");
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
  await page.getByRole("button", { name: "Export" }).click();
  await expect(page.locator("pre")).toContainText("Unsaved scope");
});

import { test, expect } from "@playwright/test";
import { analyse, example } from "./workflow.js";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("guided questions open beside copy without expanding the tree", async ({
  page,
}) => {
  await example(page);
  const actions = page.locator(".section-head");
  const guided = actions.getByRole("button", { name: "Guided questions" });
  const dialog = page.getByRole("dialog", { name: "Guided questions" });
  await expect(
    actions.getByRole("button", { name: "Copy all questions" }),
  ).toBeVisible();
  await expect(dialog).toBeHidden();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(guided).toHaveCSS("animation-name", "guide-glow");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(guided).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await guided.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guided).toBeFocused();
  await expect(guided).toHaveCSS("animation-name", "none");
  await expect(page.locator("#question-tree")).toBeHidden();
});

async function answer(page, key, ...values) {
  const row = page.locator('[data-entry="' + key + '"]');
  await row.locator(".answer").click();
  for (const value of values) {
    if (typeof value === "number")
      await row.getByRole("spinbutton").fill(String(value));
    else await row.getByLabel(value, { exact: true }).check();
  }
  await row.getByText("Save answer").click();
}

test("inline payment answers reveal dependent questions and remove obsolete fees", async ({
  page,
}) => {
  await analyse(page, "Build an app with payments.");
  await answer(page, "tree-payment", "Online");
  await answer(page, "tree-methods", "Cards", "UPI");
  await answer(page, "tree-fees", "Yes");
  await answer(page, "tree-feeType", "Percentage");
  await answer(page, "tree-feePercent", 2);
  await expect(page.locator("#confirmed")).toContainText("Cards, UPI");
  await page.locator("#confirmed-section summary").click();
  await answer(page, "tree-payment", "Offline");
  await expect(page.locator('[data-entry="tree-offline"]')).toBeVisible();
  await expect(page.locator('[data-entry="tree-fees"]')).toHaveCount(0);
  await page.locator("#export").click();
  await expect(page.locator("pre")).not.toContainText("Cards, UPI");
});

test("critical fixes update the estimate and copied questions match the final brief", async ({
  page,
}) => {
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copiedQuestions = text;
        },
      },
    }),
  );
  await example(page, "demo");
  const critical = page.locator("#critical");
  await expect(critical).toContainText("Over budget by INR 5,200");
  await page.locator("#copy-all").click();
  const copied = await page.evaluate(() => window.copiedQuestions);
  expect(copied).toContain("Short by 22 person-hours");
  expect(copied).toContain("merchant account");
  expect(copied).toContain("late return");
  expect(copied.split("\n")).toHaveLength(
    Number(await page.locator("#question-count").textContent()),
  );
  await page.locator("#export").click();
  expect(await page.locator("pre").textContent()).toContain(copied);
  await page.locator("#copy").click();
  expect(await page.evaluate(() => window.copiedQuestions)).toEqual(
    await page.locator("pre").textContent(),
  );
  await page.locator("[data-action=results]").click();
  await answer(page, "issue-Budget overrun", 100000);
  await expect(critical).not.toContainText("Over budget");
  await answer(page, "issue-Timeline overrun", 15);
  const score = await page.locator("#percentage").textContent();
  await answer(page, "tree-gatewayReady", "Yes");
  await expect(page.locator("#percentage")).not.toHaveText(score);
  await expect(page.locator("#urgent")).toBeHidden();
  await expect(page.locator("#confirmed")).toBeHidden();
  await expect(page.locator("#calculations")).toContainText(
    "Budget remaining · INR 9,800",
  );
  await page.reload();
  await expect(page.locator("#urgent")).toBeHidden();
});

test("local fallback, conflict resolution and drawer cancellation preserve the active review", async ({
  page,
}) => {
  await page.route("**/api/question", (route) =>
    route.fulfill({ status: 503, json: { error: "missing_key" } }),
  );
  const text = "Offline only. Real-time cloud sync is required.";
  await page.locator("#text").fill(text);
  await expect(page.locator("#results")).toBeHidden();
  await page.locator("#analyze").click();
  await expect(page.locator("#analysis-status")).toContainText(
    "Local analysis",
  );
  const conflict = page.locator('[data-entry="issue-Connectivity"]');
  await conflict.locator(".answer").click();
  await conflict
    .getByLabel("Answer for Connectivity")
    .fill("Queue updates until reconnected.");
  await conflict.getByText("Save answer").click();
  await expect(conflict).toHaveCount(0);
  await page.locator("[data-action=drawer]").click();
  await page.locator("#text").fill("Cancelled changes");
  await page.keyboard.press("Escape");
  await page.locator("#export").click();
  await expect(page.locator("pre")).toContainText(text);
  await expect(page.locator("pre")).toContainText(
    "Queue updates until reconnected.",
  );
});

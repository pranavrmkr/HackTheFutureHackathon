import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("local follow-ups branch from saved answers without sending the brief", async ({
  page,
}) => {
  let sent = false;
  await page.route("**/api/question", (route) => {
    sent = true;
    return route.abort();
  });
  const panel = page.getByRole("dialog");
  await page
    .locator("#question-tree")
    .getByRole("button", { name: "Other", exact: true })
    .click();
  await panel.getByRole("textbox").fill("Customers upload images");
  await panel.getByText("Save and next").click();
  await panel.locator("summary").click();
  await expect(panel.getByLabel("New question")).toHaveValue(/file types/);
  await panel.getByText("Add question", { exact: true }).click();
  await expect(panel.locator("h3")).toContainText("file types");
  expect(sent).toBe(false);
});

test("conflicts and collapsible tree update with the brief", async ({
  page,
}) => {
  await page
    .locator("#text")
    .fill(
      "Build a responsive website. Offline only. Real-time cloud sync is required.",
    );
  await page.locator("#analyze").click();
  await expect(page.locator("#conflicts")).toContainText("Offline-only");
  const tree = page.locator("#question-tree");
  await tree.getByRole("button", { name: "Collapse Website" }).click();
  await expect(tree.getByText("Colour scheme")).toBeHidden();
  await tree.getByRole("button", { name: "Expand Website" }).click();
  await expect(tree.getByText("Colour scheme")).toBeVisible();
  await page.locator("#text").fill("Build a responsive website.");
  await expect(page.locator("#readiness")).toBeHidden();
  await page.locator("#analyze").click();
  await expect(page.locator("#conflicts")).toBeEmpty();
  await expect(page.locator("#coverage")).toContainText("% complete");
});

test("only selected Gemini checks enter the checklist and survive a reload", async ({
  page,
}) => {
  const brief =
    "Customers rent bikes by the hour. They collect them at a station.";
  await page.locator("#text").fill(brief);
  await page.getByLabel("Timeline note").fill("private note");
  let count = 0;
  await page.route("**/api/question", (route) => {
    count++;
    expect(route.request().postDataJSON()).toEqual({
      mode: "analysis",
      context: brief,
    });
    return route.fulfill({
      json: {
        requirements: [
          {
            topic: "Late returns",
            quote: "rent bikes by the hour",
            question: "How are late returns billed?",
            conflict: false,
          },
          {
            topic: "Station hours",
            quote: "at a station",
            question: "Which hours are stations open?",
            conflict: false,
          },
        ],
      },
    });
  });
  await page.locator("#gemini").click();
  expect(count).toBe(0);
  await page.getByText("Send brief to Gemini").click();
  await page.getByRole("checkbox", { name: /Station hours/ }).uncheck();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.getByText("Add selected checks").click();
  await page.reload();
  await expect(page.getByLabel("Late returns status")).toHaveValue("Unclear");
  await expect(page.getByLabel("Station hours status")).toHaveCount(0);
  await page.getByText("Follow-ups").click();
  await expect(page.getByLabel("Question for Late returns")).toHaveValue(
    "How are late returns billed?",
  );
});

test("automatic questions use the saved answer only when enabled", async ({
  page,
}) => {
  const dialog = page.getByRole("dialog");
  const prompt = "How should a customer change their reservation?";
  let count = 0;
  await page.route("**/api/question", (route) => {
    count++;
    expect(route.request().postDataJSON().context).toContain(
      "Book bikes by the hour",
    );
    return route.fulfill({ json: { question: prompt } });
  });
  await page.getByText("Guided questions").click();
  await dialog.getByLabel("Other", { exact: true }).check();
  await dialog.getByText("Save and next").click();
  expect(count).toBe(0);
  await dialog.getByLabel(/Automatically suggest/).check();
  await dialog.getByRole("textbox").fill("Book bikes by the hour");
  await dialog.getByText("Save and next").click();
  await expect(dialog.getByLabel("New question")).toHaveValue(prompt);
  expect(count).toBe(1);
  await dialog.getByText("Add question", { exact: true }).click();
  await expect(dialog.locator("h3")).toHaveText(prompt);
  await page.keyboard.press("Escape");
  await page
    .locator("#question-tree")
    .getByRole("button", { name: /^Additional scope/ })
    .click();
  await expect(dialog.getByLabel(/Automatically suggest/)).not.toBeChecked();
});

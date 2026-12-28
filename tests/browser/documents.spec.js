import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("the demo produces all four downloadable PDF documents", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Explore a bike rental/ }).click();
  await expect(page.locator("#plan-status")).toContainText("Needs changes");
  await page.getByLabel("Budget note").fill("Never share this draft");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Format").selectOption("pdf");
  for (const [kind, expected] of [
    ["srs", "REQ-"],
    ["questionnaire", "late return"],
    ["milestones", "142 person-hours"],
    ["brief", "INR 5,200"],
  ]) {
    await panel.getByLabel("Document").selectOption(kind);
    await expect(panel.locator("pre")).toContainText(expected);
    await expect(panel.locator("pre")).not.toContainText(
      "Never share this draft",
    );
    const download = page.waitForEvent("download", { timeout: 15000 });
    await panel.getByText("Download PDF").click();
    const result = await download;
    expect(result.suggestedFilename()).toMatch(new RegExp(kind + "[.]pdf$"));
    const data = await readFile(await result.path());
    expect(data.subarray(0, 5).toString()).toBe("%PDF-");
    expect(data.length).toBeGreaterThan(5000);
  }
});

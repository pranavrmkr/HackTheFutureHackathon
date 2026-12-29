import { expect } from "@playwright/test";
export async function analyse(page, text) {
  if (text) await page.locator("#text").fill(text);
  await page.locator("#use-ai").uncheck();
  await page.locator("#analyze").click();
  await expect(page.locator("#results")).toBeVisible();
}
export async function example(page, id = "example") {
  await page.locator("#example").click();
  await page.locator('[data-action="' + id + '"]').click();
  await analyse(page);
}
export async function guide(page) {
  await page.locator("#tree-section summary").click();
  await page.locator("[data-action=interview]").first().click();
}
export async function notes(page, topic, content) {
  const row = page.locator('[data-entry="review-' + topic + '"]');
  if (await row.isHidden())
    await page.locator("#confirmed-section summary").click();
  await row.locator(".answer").click();
  await row.locator("summary").click();
  await row.getByLabel(topic + " note").fill(content);
}

import { expect, type Page } from "@playwright/test";

let n = 0;
export async function join(page: Page, habits: string[] = []) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Test Person");
  await page.getByLabel("Email").fill(`person-${Date.now()}-${++n}@example.com`);
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Three settings" })).toBeVisible();
  for (const h of habits) await page.getByLabel(h).check();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("heading", { name: "What is today for?" })).toBeVisible();
}

export async function add(page: Page, text: string) {
  // Right after a full load the page is visible slightly before it reacts to keys.
  await expect(async () => {
    await page.keyboard.press("q");
    await expect(page.getByRole("dialog", { name: "Add a task" })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.getByRole("textbox", { name: "Task" }).fill(text);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue("");
  await page.keyboard.press("Escape");
}

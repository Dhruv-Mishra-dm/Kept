import { createClient } from "@libsql/client";
import { expect, type Page } from "@playwright/test";

/** Opens the app as it is on the very first start: no data, and nothing to fill in. */
export async function open(page: Page, habits: string[] = []) {
  const db = createClient({ url: process.env.DATABASE_URL!, timeout: 5000 });
  await db.execute("delete from user"); // every other row hangs off this one
  db.close();
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "What is today for?" })).toBeVisible();
  for (const habit of habits) {
    await page.goto("/habits/new");
    await page.getByLabel("Habit", { exact: true }).fill(habit);
    await page.getByRole("button", { name: "Add habit" }).click();
    await expect(page).toHaveURL(/\/habits$/);
  }
  if (habits.length) await page.goto("/today");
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

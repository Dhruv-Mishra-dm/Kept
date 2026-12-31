import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { add, join } from "./helpers";

const row = (page: Page, text: string) => page.getByRole("listitem").filter({ hasText: text });

test("tasks: edit, steps, search, archive, delete", async ({ page }) => {
  await join(page);
  await add(page, "Write the essay 45m !high #Academics");
  await add(page, "Buy milk");
  await page.goto("/tasks");
  await expect(row(page, "Write the essay")).toContainText("Academics");
  await page.getByRole("link", { name: "Write the essay" }).click();

  await page.getByLabel("New step").fill("Outline it");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("checkbox", { name: "Outline it" }).check();
  await page.getByLabel("Title").fill("Write the long essay");
  await page.getByLabel("Estimate in minutes").fill("90");
  await page.getByLabel("Tags").fill("uni writing");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Write the long essay" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Tags")).toHaveValue("uni writing");
  await expect(page.getByRole("checkbox", { name: "Outline it" })).toBeChecked();

  await page.goto("/tasks");
  await expect(row(page, "Write the long essay")).toContainText("1 of 1 steps");
  await page.getByPlaceholder("Search titles").fill("essay");
  await page.getByPlaceholder("Search titles").press("Enter");
  await expect(page.getByRole("link", { name: "Buy milk" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Write the long essay" })).toBeVisible();

  await page.goto("/tasks");
  await page.getByRole("button", { name: 'More for "Buy milk"' }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.getByRole("link", { name: "Buy milk" })).toBeHidden();
  await page.getByRole("link", { name: "Archived" }).click();
  await page.getByRole("button", { name: 'More for "Buy milk"' }).click();
  await page.getByRole("menuitem", { name: "Delete for good" }).click();
  await expect(page.getByRole("link", { name: "Buy milk" })).toBeHidden();
});

test("a repeating task comes back after it is done", async ({ page }) => {
  await join(page);
  await add(page, "Review flashcards");
  await page.goto("/tasks");
  await page.getByRole("link", { name: "Review flashcards" }).click();
  await page.getByLabel("Repeat").selectOption({ label: "Every few days" });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: "Stop repeating" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByRole("button", { name: "Not done after all" })).toBeVisible();
  await expect(page.getByText("comes back tomorrow")).toBeVisible();
  await page.goto("/tasks?view=done");
  await expect(row(page, "Review flashcards")).toContainText("Finished");
});

test("habits: create with a reminder, log part of the target, reserve day", async ({ page }) => {
  await join(page);
  await page.goto("/habits/new");
  await page.getByLabel("Habit", { exact: true }).fill("Walk");
  await page.getByLabel("Count an amount").check();
  await page.getByLabel("Target").fill("20");
  await page.getByLabel("Unit").fill("minutes");
  await page.getByLabel("Reminder").fill(await page.evaluate(() => new Date().toTimeString().slice(0, 5)));
  await page.getByRole("button", { name: "Add habit" }).click();
  await expect(page).toHaveURL(/\/habits$/);
  await expect(page.getByText("Reminder: Walk")).toBeVisible();
  const grid = page.getByRole("region", { name: "Habits this month" });
  const today = grid.getByRole("button", { name: /^Walk, .*: not yet$/ });
  await expect(today).toHaveCount(1);
  await page.getByLabel("Walk: amount").fill("10");
  await page.getByLabel("Walk: amount").press("Enter");
  await expect(grid.getByRole("button", { name: /^Walk, .*: 50% kept$/ })).toHaveCount(1);
  await page.getByRole("button", { name: 'More for "Walk"' }).click();
  await page.getByRole("menuitem", { name: /Use a reserve day/ }).click();
  await expect(grid.getByRole("button", { name: /^Walk, .*: reserve day$/ })).toHaveCount(1);
  await page.reload();
  await expect(grid.getByRole("button", { name: /^Walk, .*: reserve day$/ })).toHaveCount(1);
});

test("focus: start from a task, pause, finish, and log a distraction", async ({ page }) => {
  await join(page);
  await add(page, "Read chapter four");
  await page.goto("/tasks");
  await page.getByRole("link", { name: "Read chapter four" }).click();
  await page.getByRole("link", { name: "Focus on it" }).click();
  await expect(page.getByLabel("Working on").locator("option:checked")).toHaveText("Read chapter four");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("timer")).toContainText(/^24:\d\d$/);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await page.reload(); // the timer lives on the server, not in the tab
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  await page.getByLabel("What did you get done?").fill("Half of it");
  await page.getByRole("button", { name: "Finish and log" }).click();
  await expect(page.getByText("Under a minute, so nothing was logged.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();

  await page.getByText("Log time you forgot to track").click();
  await page.getByLabel("Minutes", { exact: true }).last().fill("40");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByText("40m of 2h")).toBeVisible();
  await page.getByLabel("Distraction", { exact: true }).fill("Phone");
  await page.getByLabel("Minutes lost").fill("5");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Phone, 5 min")).toBeVisible();
});

test("goals: a number to reach and a milestone", async ({ page }) => {
  await join(page);
  await page.goto("/goals");
  await page.getByRole("button", { name: /goal/i }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Goal", { exact: true }).fill("Read 10 books");
  await dialog.getByRole("radio", { name: "A number" }).or(dialog.getByText("A number")).first().click();
  await dialog.getByLabel("Target", { exact: true }).fill("10");
  await dialog.getByLabel("Unit").fill("books");
  await dialog.getByRole("button", { name: "Add goal" }).click();
  await expect(page.getByRole("heading", { name: "Read 10 books" })).toBeVisible();
  await page.getByLabel("Amount in books").fill("4");
  await page.getByRole("button", { name: "Add books" }).click();
  await expect(page.locator("main").getByText("40%")).toBeVisible();
  await page.getByLabel("New milestone").fill("First three");
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await page.getByRole("checkbox", { name: "First three" }).check();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "First three" })).toBeChecked();
  await page.getByRole("button", { name: "Mark as reached" }).click();
  await expect(page.getByRole("button", { name: "Make active again" })).toBeVisible();
});

test("settings: theme, category, daily number, password, sign out", async ({ page }) => {
  await join(page);
  await page.goto("/settings");
  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByLabel("New category").fill("Music");
  await page.locator("#categories").getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Name of Music")).toHaveValue("Music");
  await page.locator("#numbers").getByLabel("Name").fill("Screen time");
  await page.locator("#numbers").getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Screen time" })).toBeVisible();

  await page.goto("/journal");
  const cell = page.getByLabel(/^Screen time, /).first();
  await cell.fill("3,5");
  await cell.press("Enter");
  await page.reload();
  await expect(cell).toHaveValue("3.5");

  await page.goto("/settings");
  const email = (await page.getByText("Signed in as").textContent())!.replace("Signed in as ", "");
  await page.getByLabel("Current password").fill("correct horse battery");
  await page.getByLabel("New password").fill("a different password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login$/);

  const signIn = async (password: string) => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
  };
  await signIn("correct horse battery");
  await expect(page.getByText(/invalid|wrong|match/i)).toBeVisible();
  await signIn("a different password");
  await expect(page).toHaveURL(/\/today$/);
});

test("export: refused when signed out, only my rows, safe in a spreadsheet; then delete the account", async ({ page, browser }) => {
  const other = await browser.newPage();
  await join(other);
  await add(other, "Somebody else's secret");
  await other.close();

  await join(page);
  await add(page, '"=HYPERLINK(1)" 10m');
  const json = await page.request.get("/api/export");
  expect(json.status()).toBe(200);
  const text = await json.text();
  expect(text).toContain("=HYPERLINK(1)");
  expect(text).not.toContain("Somebody else's secret");
  expect(text).not.toMatch(/password|correct horse/i);
  const csv = await (await page.request.get("/api/export?format=csv")).text();
  expect(csv).toContain(`"'=HYPERLINK(1)"`);

  await page.goto("/settings");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Export everything (JSON)" }).click()]);
  expect(JSON.parse(readFileSync(await download.path(), "utf8")).tasks).toHaveLength(1);

  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Your password, to confirm").fill("not my password");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText(/invalid password/i)).toBeVisible();
  await page.getByLabel("Your password, to confirm").fill("correct horse battery");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/export")).status()).toBe(401);
});

test("every link works on an empty account, on desktop and a small phone", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(`${page.url()} ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  await join(page);
  const seen = new Set<string>();
  const queue = ["/today", "/tasks", "/habits", "/focus", "/goals", "/insights", "/journal", "/settings"];
  while (queue.length && seen.size < 60) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    await page.setViewportSize({ width: 360, height: 740 });
    const response = await page.goto(url);
    expect(response!.status(), url).toBe(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${url} scrolls sideways`).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const href of await page.locator("a[href^='/']").evaluateAll((all) => all.map((a) => a.getAttribute("href")!))) {
      if (!href.startsWith("/api") && !seen.has(href)) queue.push(href.split("#")[0]);
    }
  }
  expect(problems).toEqual([]);
  expect((await page.goto("/nothing-here"))!.status()).toBe(404);
  expect((await page.goto("/tasks/not-a-task"))!.status()).toBe(404);
});

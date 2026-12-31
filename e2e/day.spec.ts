import { expect, test } from "@playwright/test";
import { add, open } from "./helpers";

test("a whole day: plan, commit, finish, close", async ({ page }) => {
  await open(page, ["Read for 10 minutes"]);
  await add(page, "Finish the report 60m !high");
  await add(page, "Water the plants !low");
  const report = page.getByRole("checkbox", { name: "Done: Finish the report" });
  await expect(report).toBeVisible();

  await page.getByRole("button", { name: "Top three: Finish the report" }).click();
  await expect(page.getByRole("button", { name: "Top three: Finish the report" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Top three: Water the plants" })).toBeDisabled();
  await page.getByRole("button", { name: "Commit to this plan" }).click();
  await expect(page.getByRole("heading", { name: "The plan" })).toBeVisible();

  await report.check();
  await page.getByLabel("Minutes it took").fill("90");
  await page.getByLabel("Minutes it took").press("Enter");
  await page.getByRole("checkbox", { name: "Read for 10 minutes: kept" }).check();
  await expect(page.getByText("1 of 2 planned tasks done, 1 of 1 habits kept.")).toBeVisible();
  // Top 30, plan 20 x .85 = 17, habits 20, focus 0 of 15, estimates 5 x 60/90 = 3.33: 70.33 of 90 = 78.
  await expect(page.locator("header").getByText("78", { exact: true })).toBeVisible();

  // The checkbox still has focus here, and Q must work anyway.
  await page.getByRole("checkbox", { name: "Read for 10 minutes: kept" }).focus();
  await add(page, "Something small later");

  await page.reload();
  await expect(report).toBeChecked();
  await expect(page.getByLabel("Minutes it took")).toHaveValue("90");

  await page.getByRole("button", { name: "Close the day" }).click();
  await page.getByLabel("One moment worth remembering").fill("Tea on the roof");
  await page.getByRole("button", { name: "Close and store the score" }).click();
  await expect(page.getByRole("heading", { name: "Today is closed" })).toBeVisible();
  await expect(page.locator("header").getByText("Strong")).toBeVisible();
});

test("opens straight away, and only for this computer", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByLabel(/password|email/i)).toHaveCount(0);
  expect((await request.get("/api/export")).status()).toBe(200);
  // A website that points its own name at this computer gets nothing.
  expect((await request.get("/api/export", { headers: { host: "example.com" } })).status()).toBe(500);
  expect(await (await request.get("/today", { headers: { host: "example.com" } })).text()).not.toContain("What is today for?");
});

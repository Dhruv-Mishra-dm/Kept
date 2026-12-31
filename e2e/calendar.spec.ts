import { expect, test } from "@playwright/test";
import { open } from "./helpers";

test("plan the year ahead: a day, a repeat and a pasted list", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "Calendar", exact: true }).first().click();
  await page.goto("/calendar?month=2027-03");
  await expect(page.getByRole("heading", { name: "March 2027" })).toBeVisible();
  const day = (name: string) => page.getByRole("button", { name: new RegExp(`${name}, \\d+ tasks?`) });
  const box = page.getByRole("textbox", { name: "New task" });
  const list = page.getByRole("region", { name: /March/ }).getByRole("listitem");

  await day("Monday 15 March").click();
  await box.fill("Physics exam");
  await page.getByLabel("Time").fill("10:00");
  await box.press("Enter");
  await expect(list).toHaveText([/Physics exam.*10:00/]);
  // Ready for the next one without touching the mouse.
  await expect(box).toBeFocused();
  await box.fill("Gym every mon 6am");
  await box.press("Enter");
  await expect(list).toHaveText([/Gym.*06:00.*Repeats/, /Physics exam/]);
  await expect(day("Monday 22 March")).toHaveAccessibleName(/1 task Gym$/);
  await expect(day("Tuesday 23 March")).toHaveAccessibleName(/0 tasks$/);

  await box.fill("- Pay the fees\n- Trip 20 april 2027\n\n- Call home 7pm");
  await expect(page.getByRole("button", { name: "Add 3" })).toBeVisible();
  await box.press("Enter");
  await expect(list).toHaveCount(4);

  await page.getByRole("navigation", { name: "Months of 2027" }).getByRole("link", { name: "Apr" }).click();
  await expect(page.getByRole("heading", { name: "April 2027" })).toBeVisible();
  await day("Tuesday 20 April").click();
  await expect(page.getByRole("link", { name: "Trip" })).toBeVisible();

  // The keyboard moves between days.
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("heading", { name: "Tuesday 27 April" })).toBeVisible();
});

test("something planned for today is on today's plan, and its time can be changed", async ({ page }) => {
  await open(page);
  await page.goto("/calendar");
  await page.getByRole("textbox", { name: "New task" }).fill("Dentist 14:30");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("link", { name: "Dentist" })).toBeVisible();
  await page.goto("/today");
  await expect(page.getByRole("listitem").filter({ hasText: "Dentist" }).first()).toContainText("14:30");
  await page.getByRole("link", { name: "Dentist" }).first().click();
  await page.getByLabel("Time", { exact: true }).fill("16:00");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.goto("/today");
  await expect(page.getByRole("listitem").filter({ hasText: "Dentist" }).first()).toContainText("16:00");
});

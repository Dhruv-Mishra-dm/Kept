import { expect, test } from "@playwright/test";
import { add, open } from "../../e2e/helpers";

test("the app moves on to the new day at midnight, but not while somebody is typing", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-03-10T22:00:00+05:30") });
  await open(page);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(/Wednesday,? 10 March/);
  await add(page, "Leftover");
  await page.clock.fastForward("02:01:00");
  await expect(heading).toHaveText(/Thursday,? 11 March/);
  await expect(page.getByText("Leftover").first()).toBeVisible(); // offered again, not lost

  await page.getByRole("button", { name: "Close the day" }).click();
  const review = page.getByLabel("What went well?");
  await page.clock.fastForward("23:56:00"); // 23:57
  await review.fill("Half a sen");
  await review.press("End");
  await review.press("t");
  await page.clock.fastForward("04:00"); // 00:01
  await page.waitForTimeout(800);
  await expect(heading).toHaveText(/Thursday,? 11 March/);
  await expect(review).toHaveValue("Half a sent");
  await page.clock.fastForward("06:00");
  await expect(heading).toHaveText(/Friday,? 12 March/);
});

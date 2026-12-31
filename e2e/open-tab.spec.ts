import { expect, test } from "@playwright/test";
import { add, open } from "./helpers";

test("a tab left open overnight moves on to the new day by itself", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await add(page, "Something");
  await page.waitForLoadState("networkidle");
  const reloads: string[] = [];
  page.on("request", (r) => {
    const h = r.headers();
    // Next.js also fetches links ahead of time. Those do not update what is on screen.
    if (h["rsc"] === "1" && !h["next-router-prefetch"] && !h["next-router-segment-prefetch"]) reloads.push(r.url());
  });
  await page.waitForTimeout(1500);
  expect(reloads).toEqual([]);
  await page.clock.fastForward("24:00:00"); // still visible the whole time, so nothing else triggers it
  await expect.poll(() => reloads.length).toBe(1);

  // Not while somebody is typing, or a half-written review would be lost.
  await page.getByRole("button", { name: "Close the day" }).click();
  const review = page.getByLabel("What went well?");
  await review.fill("Half a sen");
  // On to 23:58, two minutes before the next day starts. The day itself was already loaded above.
  await page.clock.fastForward(await page.evaluate(() => {
    const at = new Date();
    if (at.getHours() === 23 && at.getMinutes() >= 58) at.setDate(at.getDate() + 1);
    return at.setHours(23, 58, 0, 0) - Date.now();
  }));
  await review.press("End");
  await review.press("t");
  await page.clock.fastForward("03:00");
  await page.waitForTimeout(1000);
  expect(reloads.length).toBe(1);
  await expect(review).toHaveValue("Half a sent");
  await page.clock.fastForward("05:00");
  await expect.poll(() => reloads.length).toBe(2);
});

test("the end of a focus session is announced on any page, once", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await page.goto("/focus");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible();
  await expect(page.getByText("Focus time is up")).toBeHidden();
  await page.clock.fastForward("25:00");
  await expect(page.getByText("Focus time is up")).toHaveCount(1);
});

test("the day follows the clock where the device is", async ({ browser }) => {
  for (const timezoneId of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) { // always on different dates
    const page = await browser.newPage({ timezoneId });
    await open(page);
    const today = new Intl.DateTimeFormat("en-GB", { timeZone: timezoneId, weekday: "long", day: "numeric", month: "long" }).format(new Date()).replace(",", "");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(today);
    await page.goto("/settings");
    await expect(page.getByText(timezoneId.replace("_", " "))).toBeVisible();
    await page.close();
  }
});

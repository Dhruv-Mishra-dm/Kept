import { describe, expect, it } from "vitest";
import { describeRule, latestOccurrence, nextOccurrence, occursOn } from "./recurrence";

describe("occursOn", () => {
  it("never happens before the start", () => {
    expect(occursOn({ type: "daily", every: 1 }, "2026-06-10", "2026-06-09")).toBe(false);
  });
  it("counts every N days from the start", () => {
    const rule = { type: "daily", every: 3 } as const;
    expect(["10", "11", "12", "13"].map((d) => occursOn(rule, "2026-06-10", `2026-06-${d}`))).toEqual([
      true, false, false, true,
    ]);
  });
  it("handles chosen weekdays", () => {
    const rule = { type: "weekly", weekdays: [1, 3] } as const;
    expect(occursOn({ ...rule, weekdays: [1, 3] }, "2026-06-01", "2026-06-01")).toBe(true); // Monday
    expect(occursOn({ ...rule, weekdays: [1, 3] }, "2026-06-01", "2026-06-02")).toBe(false);
  });
  it("moves the 31st to the last day of a short month", () => {
    const rule = { type: "monthly", day: 31 } as const;
    expect(occursOn(rule, "2026-01-01", "2026-04-30")).toBe(true);
    expect(occursOn(rule, "2026-01-01", "2026-02-28")).toBe(true);
    expect(occursOn(rule, "2026-01-01", "2026-05-30")).toBe(false);
  });
});

describe("catching up", () => {
  it("offers only the latest occurrence after time away, not a pile", () => {
    expect(latestOccurrence({ type: "daily", every: 1 }, "2026-06-01", "2026-06-20")).toBe("2026-06-20");
    expect(latestOccurrence({ type: "weekly", weekdays: [1] }, "2026-06-01", "2026-06-20")).toBe("2026-06-15");
  });
  it("has none before the start", () => {
    expect(latestOccurrence({ type: "daily", every: 1 }, "2026-06-10", "2026-06-09")).toBeNull();
  });
  it("finds the next one strictly after a day", () => {
    expect(nextOccurrence({ type: "weekly", weekdays: [1] }, "2026-06-01", "2026-06-01")).toBe("2026-06-08");
    expect(nextOccurrence({ type: "monthly", day: 5 }, "2026-06-01", "2026-06-05")).toBe("2026-07-05");
  });
});

it("describes rules in words", () => {
  expect(describeRule({ type: "daily", every: 1 })).toBe("Every day");
  expect(describeRule({ type: "daily", every: 3 })).toBe("Every 3 days");
  expect(describeRule({ type: "weekly", weekdays: [1, 2, 3, 4, 5] })).toBe("Weekdays");
  expect(describeRule({ type: "weekly", weekdays: [1, 3] })).toBe("Every Mon, Wed");
  expect(describeRule({ type: "monthly", day: 5 })).toBe("Monthly on the 5th");
});

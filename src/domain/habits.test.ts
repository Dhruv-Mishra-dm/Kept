import { describe, expect, it } from "vitest";
import { addDays, range } from "./dates";
import { creditFor, dueCredit, type Habit, type HabitLog, reservesLeft, summarize } from "./habits";

const daily: Habit = {
  kind: "build",
  schedule: "days",
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  timesPerWeek: 3,
  target: null,
  startDate: "2026-06-01",
  endDate: null,
};
const weekly: Habit = { ...daily, schedule: "weekly", timesPerWeek: 3 };
const logs = (days: string[], state: HabitLog["state"] = "done"): HabitLog[] =>
  days.map((day) => ({ day, state, value: null }));
const none = new Set<string>();
const sum = (habit: Habit, l: HabitLog[], today: string, rest = none) => summarize(habit, l, today, rest, 1);

describe("credit", () => {
  it("gives partial credit towards a quantity", () => {
    const pages = { ...daily, target: 5 };
    expect(creditFor(pages, { day: "x", state: "done", value: 3 })).toBeCloseTo(0.6);
    expect(creditFor(pages, { day: "x", state: "done", value: 9 })).toBe(1);
  });
  it("loses credit past a limit, reaching zero at double", () => {
    const scroll = { ...daily, kind: "avoid" as const, target: 30 };
    const v = (value: number) => creditFor(scroll, { day: "x", state: "done", value });
    expect([v(0), v(30), v(45), v(60), v(90)]).toEqual([1, 1, 0.5, 0, 0]);
  });
  it("gives nothing for a logged miss", () => {
    expect(creditFor(daily, { day: "x", state: "missed", value: null })).toBe(0);
  });
});

describe("what is due today", () => {
  it("counts an unlogged habit on its weekday, and nothing on other days", () => {
    const mondays = { ...daily, weekdays: [1] };
    expect(dueCredit(mondays, [], "2026-06-01", 1)).toBe(0); // Monday
    expect(dueCredit(mondays, [], "2026-06-02", 1)).toBeNull();
  });
  it("leaves out reserve days, days before the start and days after the end", () => {
    expect(dueCredit(daily, logs(["2026-06-03"], "reserve"), "2026-06-03", 1)).toBeNull();
    expect(dueCredit(daily, [], "2026-05-31", 1)).toBeNull();
    expect(dueCredit({ ...daily, endDate: "2026-06-30" }, [], "2026-07-01", 1)).toBeNull();
  });
  it("calls a three-times-a-week habit missed only when the week has no room left", () => {
    // Week of Monday 1 June to Sunday 7 June. Nothing done yet.
    const byDay = range("2026-06-01", "2026-06-07").map((d) => dueCredit(weekly, [], d, 1));
    expect(byDay).toEqual([null, null, null, null, 0, 0, 0]);
  });
  it("adds up to exactly the weekly promise when some were done", () => {
    const done = logs(["2026-06-01"]);
    const byDay = range("2026-06-01", "2026-06-07").map((d) => dueCredit(weekly, done, d, 1));
    expect(byDay).toEqual([1, null, null, null, null, 0, 0]);
  });
  it("does not go below zero for extra repetitions", () => {
    const done = logs(range("2026-06-01", "2026-06-05"));
    expect(dueCredit(weekly, done, "2026-06-06", 1)).toBeNull();
    expect(dueCredit(weekly, done, "2026-06-05", 1)).toBe(1);
  });
});

describe("streaks", () => {
  it("does not break because today is not logged yet", () => {
    expect(sum(daily, logs(range("2026-06-01", "2026-06-04")), "2026-06-05").streak).toBe(4);
  });
  it("breaks on a miss, and remembers the best run", () => {
    const s = sum(daily, logs([...range("2026-06-01", "2026-06-05"), "2026-06-07", "2026-06-08"]), "2026-06-08");
    expect(s.streak).toBe(2);
    expect(s.bestStreak).toBe(5);
  });
  it("carries over reserve days and rest days without counting them", () => {
    const l = [...logs(["2026-06-01", "2026-06-02", "2026-06-05"]), ...logs(["2026-06-03"], "reserve")];
    expect(sum(daily, l, "2026-06-05", new Set(["2026-06-04"])).streak).toBe(3);
  });
  it("skips days the habit was not scheduled", () => {
    const mwf = { ...daily, weekdays: [1, 3, 5] };
    expect(sum(mwf, logs(["2026-06-01", "2026-06-03", "2026-06-05"]), "2026-06-06").streak).toBe(3);
  });
  it("counts weeks for a weekly habit and leaves the current week open", () => {
    const l = logs(["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-08", "2026-06-10", "2026-06-12", "2026-06-15"]);
    const s = sum(weekly, l, "2026-06-16");
    expect(s.streak).toBe(2);
    expect(s.streakUnit).toBe("week");
  });
  it("does not count partial credit as kept", () => {
    const pages = { ...daily, target: 5 };
    const l: HabitLog[] = [
      { day: "2026-06-01", state: "done", value: 5 },
      { day: "2026-06-02", state: "done", value: 2 },
      { day: "2026-06-03", state: "done", value: 5 },
    ];
    expect(sum(pages, l, "2026-06-03").streak).toBe(1);
  });
});

describe("strength", () => {
  const perfect = (n: number) => sum(daily, logs(range("2026-06-01", addDays("2026-06-01", n - 1))), addDays("2026-06-01", n - 1));

  it("matches the published figures for a perfect daily habit", () => {
    // Loop Habit Tracker: 80% after one month, 96% after two, 99% after three.
    expect(perfect(30).strength).toBeCloseTo(0.8, 1);
    expect(perfect(61).strength).toBeCloseTo(0.96, 2);
    expect(perfect(91).strength).toBeCloseTo(0.99, 2);
  });
  it("loses a little for one miss, not everything", () => {
    const before = perfect(60).strength;
    const after = sum(daily, logs(range("2026-06-01", "2026-07-30")), "2026-08-01").strength; // 31 July missed
    expect(before - after).toBeGreaterThan(0.02);
    expect(before - after).toBeLessThan(0.08);
  });
  it("is untouched by reserve and rest days", () => {
    const l = logs(range("2026-06-01", "2026-06-20"));
    const base = sum(daily, l, "2026-06-20").strength;
    expect(sum(daily, [...l, ...logs(["2026-06-21"], "reserve")], "2026-06-21").strength).toBe(base);
    expect(sum(daily, l, "2026-06-22", new Set(["2026-06-21"])).strength).toBe(base);
  });
});

describe("reserve days", () => {
  it("allows two a month and renews them", () => {
    const l = logs(["2026-06-03", "2026-06-20"], "reserve");
    expect(reservesLeft(l, "2026-06-25")).toBe(0);
    expect(reservesLeft(l, "2026-07-01")).toBe(2);
  });
});

it("reports kept and due over a window", () => {
  const s = sum(daily, logs(["2026-06-24", "2026-06-25", "2026-06-27"]), "2026-06-30");
  expect(s.last7).toEqual({ kept: 3, due: 6 }); // today is still open
  expect(s.last30.due).toBe(29);
});

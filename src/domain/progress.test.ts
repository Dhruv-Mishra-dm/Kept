import { describe, expect, it } from "vitest";
import { priorityRank } from "./priority";
import { focusXp, habitXp, levelFor, taskXp, xpForLevel } from "./xp";

describe("priority", () => {
  const today = "2026-06-10";
  const order = (tasks: [string, number, string | null][]) =>
    [...tasks]
      .sort((a, b) => priorityRank(b[1], b[2], today) - priorityRank(a[1], a[2], today))
      .map((t) => t[0]);

  it("never lets a deadline lift a small task above an important one", () => {
    expect(order([["low, due today", 1, today], ["high, no deadline", 3, null]])[0]).toBe("high, no deadline");
    expect(order([["medium, overdue", 2, "2026-01-01"], ["high, far away", 3, "2027-01-01"]])[0]).toBe("high, far away");
  });
  it("uses the deadline to order equally important tasks", () => {
    expect(order([["none", 2, null], ["next week", 2, "2026-06-16"], ["tomorrow", 2, "2026-06-11"], ["today", 2, today]]))
      .toEqual(["today", "tomorrow", "next week", "none"]);
  });
});

describe("xp", () => {
  it("pays for importance, difficulty and top-three", () => {
    expect(taskXp({ importance: 1, difficulty: 1, top: false })).toBe(2);
    expect(taskXp({ importance: 3, difficulty: 2, top: false })).toBe(20);
    expect(taskXp({ importance: 4, difficulty: 3, top: true })).toBe(45);
  });
  it("limits what one day of tasks can earn", () => {
    expect(taskXp({ importance: 3, difficulty: 2, top: false, earnedToday: 110 })).toBe(10);
    expect(taskXp({ importance: 3, difficulty: 2, top: false, earnedToday: 120 })).toBe(0);
    expect(taskXp({ importance: 1, difficulty: 1, top: false, lowToday: 5 })).toBe(0);
  });
  it("pays focus up to the daily target only", () => {
    expect(focusXp(50, 0, 120)).toBe(10);
    expect(focusXp(50, 100, 120)).toBe(4);
    expect(focusXp(50, 120, 120)).toBe(0);
  });
  it("pays habits by difficulty", () => {
    expect([1, 2, 3].map(habitXp)).toEqual([3, 5, 8]);
  });
  it("sets level thresholds from the document", () => {
    expect([1, 2, 5, 10].map(xpForLevel)).toEqual([0, 100, 1000, 4500]);
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0, span: 100 });
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100).level).toBe(2);
    expect(levelFor(1000)).toMatchObject({ level: 5, into: 0, span: 500 });
  });
});

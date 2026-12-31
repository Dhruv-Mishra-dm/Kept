import { describe, expect, it } from "vitest";
import { bestWindow, estimateBias, followThrough, keptRate, longestRun, typicalMinutes, weekAdvice } from "./insights";

describe("kept rate", () => {
  const full = { tops: { kept: 8, made: 10 }, habits: { kept: 30, made: 60 }, plans: { kept: 18, made: 20 } };
  it("blends 40/40/20", () => {
    expect(keptRate(full, 20)).toEqual({ value: 70, daysLeft: 0 }); // .8*40 + .5*40 + .9*20
  });
  it("waits for a week of use", () => {
    expect(keptRate(full, 4)).toEqual({ value: null, daysLeft: 3 });
  });
  it("shares the weight when a kind of promise was never made", () => {
    expect(keptRate({ ...full, habits: { kept: 0, made: 0 } }, 20).value).toBe(83); // (32+18)/60
  });
});

describe("typical day", () => {
  it("is the median, so one heroic day does not set the bar", () => {
    expect(typicalMinutes([100, 120, 110, 130, 900])).toBe(120);
  });
  it("says nothing before there are five planned days", () => {
    expect(typicalMinutes([100, 120, 110, 130])).toBeNull();
  });
});

describe("estimate bias", () => {
  it("averages ratios fairly: double and half cancel out", () => {
    const s = (estimate: number, actual: number) => ({ category: "Coding", estimate, actual });
    expect(estimateBias([s(60, 120), s(60, 30), s(60, 60)])[0].ratio).toBeCloseTo(1);
    expect(estimateBias([s(60, 90), s(30, 45), s(100, 150)])).toEqual([{ category: "Coding", ratio: 1.5, n: 3 }]);
  });
  it("needs three finished tasks in a category", () => {
    expect(estimateBias([{ category: "Coding", estimate: 1, actual: 2 }])).toEqual([]);
  });
});

describe("best focus window", () => {
  it("finds the two hours with the most focus", () => {
    const sessions = Array.from({ length: 8 }, (_, i) => ({ startMin: i < 6 ? 540 : 1260, minutes: 50 }));
    expect(bestWindow(sessions)).toEqual({ fromHour: 9, toHour: 11, share: 0.75, n: 8 });
  });
  it("needs eight sessions", () => {
    expect(bestWindow([{ startMin: 540, minutes: 50 }])).toBeNull();
  });
  it("splits a session across the hours it covered", () => {
    const sessions = Array.from({ length: 8 }, () => ({ startMin: 590, minutes: 60 })); // 09:50 to 10:50
    expect(bestWindow(sessions)).toMatchObject({ fromHour: 9, toHour: 11, share: 1 });
  });
});

describe("follow-through streak", () => {
  const h = (day: string, state: "kept" | "missed" | "rest") => [day, state] as const;
  it("passes over rest days and leaves today open", () => {
    const days = new Map([h("2026-06-01", "kept"), h("2026-06-02", "kept"), h("2026-06-03", "rest"), h("2026-06-04", "kept")]);
    expect(followThrough(days, "2026-06-05")).toBe(3);
  });
  it("stops at a missed or empty day", () => {
    const days = new Map([h("2026-06-01", "kept"), h("2026-06-03", "kept"), h("2026-06-04", "kept")]);
    expect(followThrough(days, "2026-06-04")).toBe(2);
    expect(longestRun(days, "2026-06-01", "2026-06-04")).toBe(2);
  });
});

describe("advice", () => {
  const base = {
    openDays: 7, plannedDays: 6, plannedMin: 300, doneMin: 280, topKept: 0.8, focusMin: 600, focusTargetMin: 840,
    neglected: [], slipping: [], postponed: [],
  };
  it("stays quiet when the week was fine", () => {
    expect(weekAdvice(base)).toEqual(["Nothing stands out as broken. Keep the plan the same size next week."]);
  });
  it("names overplanning with the numbers behind it", () => {
    expect(weekAdvice({ ...base, plannedMin: 600, doneMin: 300 })[0]).toBe(
      "You finished about half of the time you planned. Plan roughly 5h where you would have planned 10h.",
    );
  });
  it("counts only the days that have happened and were not rest days", () => {
    expect(weekAdvice({ ...base, openDays: 3, plannedDays: 3 })[0]).toMatch(/^Nothing stands out/);
    expect(weekAdvice({ ...base, openDays: 5, plannedDays: 2 })[0]).toBe(
      "Only 2 of 5 days had a plan. Two minutes in the morning is the cheapest fix here.",
    );
    expect(weekAdvice({ ...base, openDays: 1, plannedDays: 0 })[0]).toMatch(/^Nothing stands out/);
  });
  it("gives at most three", () => {
    expect(
      weekAdvice({ ...base, plannedDays: 2, plannedMin: 900, doneMin: 100, topKept: 0.2, neglected: ["Thesis"], slipping: ["Reading"], postponed: ["Tax"] }),
    ).toHaveLength(3);
  });
});

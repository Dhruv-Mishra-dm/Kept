import { describe, expect, it } from "vitest";
import { addDays, daysBetween, inlineDay, isDay, isTimezone, localDay, localMinutes, sameClock, startOfWeek, weekday } from "./dates";

const at = (iso: string) => new Date(iso);

describe("localDay", () => {
  it("uses the user's zone, not the server's", () => {
    // 20:00 UTC on the 31st is already 01:30 on 1 January in India.
    expect(localDay(at("2026-12-31T20:00:00Z"), "Asia/Kolkata", 0)).toBe("2027-01-01");
    expect(localDay(at("2026-12-31T20:00:00Z"), "America/New_York", 0)).toBe("2026-12-31");
  });

  it("keeps late nights on the day they belong to", () => {
    // 01:30 in India
    expect(localDay(at("2026-12-31T20:00:00Z"), "Asia/Kolkata", 4)).toBe("2026-12-31");
    // 04:00 exactly starts the new day
    expect(localDay(at("2026-12-31T22:30:00Z"), "Asia/Kolkata", 4)).toBe("2027-01-01");
    expect(localDay(at("2026-12-31T22:29:59Z"), "Asia/Kolkata", 4)).toBe("2026-12-31");
  });

  it("survives daylight saving changes", () => {
    // New York springs forward 8 March 2026: 02:00 becomes 03:00.
    expect(localDay(at("2026-03-08T07:30:00Z"), "America/New_York", 4)).toBe("2026-03-07"); // 03:30 EDT
    expect(localDay(at("2026-03-08T08:00:00Z"), "America/New_York", 4)).toBe("2026-03-08"); // 04:00 EDT
    // Falls back 1 November 2026: 01:30 happens twice.
    expect(localDay(at("2026-11-01T05:30:00Z"), "America/New_York", 0)).toBe("2026-11-01");
    expect(localDay(at("2026-11-01T06:30:00Z"), "America/New_York", 0)).toBe("2026-11-01");
  });

  it("reads midnight as hour 0", () => {
    expect(localDay(at("2026-06-01T00:00:00Z"), "UTC", 0)).toBe("2026-06-01");
    expect(localMinutes(at("2026-06-01T00:05:00Z"), "UTC")).toBe(5);
  });
});

describe("calendar arithmetic", () => {
  it("crosses months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("counts days across a daylight saving change", () => {
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetween("2026-03-09", "2026-03-07")).toBe(-2);
  });

  it("finds the start of the week for either convention", () => {
    expect(weekday("2026-12-31")).toBe(4); // Thursday
    expect(startOfWeek("2026-12-31", 1)).toBe("2026-12-28");
    expect(startOfWeek("2026-12-27", 1)).toBe("2026-12-21"); // Sunday belongs to the week before
    expect(startOfWeek("2026-12-27", 0)).toBe("2026-12-27");
  });
});

describe("validation", () => {
  it("rejects dates that do not exist", () => {
    expect(isDay("2026-02-29")).toBe(false);
    expect(isDay("2026-13-01")).toBe(false);
    expect(isDay("2026-1-1")).toBe(false);
    expect(isDay("2028-02-29")).toBe(true);
  });
  it("knows real time zones", () => {
    expect(isTimezone("Asia/Kolkata")).toBe(true);
    expect(isTimezone("Mars/Base")).toBe(false);
  });
});

it("keeps names of days and months capitalised mid-sentence", () => {
  const at = (day: string) => inlineDay(day, "2026-12-31");
  expect(["2026-12-31", "2027-01-01", "2026-12-30", "2027-01-04", "2026-12-28"].map(at)).toEqual(["today", "tomorrow", "yesterday", "Mon", "28 Dec"]);
});

it("knows when two time zones show the same clock, whatever they are called", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  expect(sameClock("Asia/Kolkata", "Asia/Calcutta", now)).toBe(true);
  expect(sameClock("Asia/Kolkata", "Asia/Dubai", now)).toBe(false);
  expect(sameClock("Europe/London", "Africa/Abidjan", now)).toBe(false); // the same in winter, not in summer
});

import { addDays, type Day, daysBetween, lastOfMonth, range, weekday, WEEKDAYS } from "./dates";

export type RecurrenceRule =
  | { type: "daily"; every: number }
  | { type: "weekly"; weekdays: number[] }
  | { type: "monthly"; day: number };

export function occursOn(rule: RecurrenceRule, start: Day, day: Day): boolean {
  if (day < start) return false;
  switch (rule.type) {
    case "daily":
      return daysBetween(start, day) % rule.every === 0;
    case "weekly":
      return rule.weekdays.includes(weekday(day));
    case "monthly":
      return Number(day.slice(8)) === Math.min(rule.day, lastOfMonth(day));
  }
}

// Longest possible gap: every 365 days, the largest interval the app accepts.
const HORIZON = 366;

/** Most recent occurrence on or before `today`. Skipped ones are not returned: nobody wants 14 copies of a chore. */
export function latestOccurrence(rule: RecurrenceRule, start: Day, today: Day): Day | null {
  for (let day = today, i = 0; day >= start && i < HORIZON; day = addDays(day, -1), i++) {
    if (occursOn(rule, start, day)) return day;
  }
  return null;
}

export function nextOccurrence(rule: RecurrenceRule, start: Day, after: Day): Day | null {
  let day = after < start ? start : addDays(after, 1);
  for (let i = 0; i < HORIZON; i++, day = addDays(day, 1)) {
    if (occursOn(rule, start, day)) return day;
  }
  return null;
}

/** Every date a repeat falls on, from `from` to `to`. */
export const occurrences = (rule: RecurrenceRule, start: Day, from: Day, to: Day): Day[] =>
  range(from, to).filter((day) => occursOn(rule, start, day));

export function ordinal(n: number): string {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

export function describeRule(rule: RecurrenceRule): string {
  switch (rule.type) {
    case "daily":
      return rule.every === 1 ? "Every day" : `Every ${rule.every} days`;
    case "weekly": {
      const days = [...rule.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      if (days.length === 7) return "Every day";
      if (days.join() === "1,2,3,4,5") return "Weekdays";
      return `Every ${days.map((d) => WEEKDAYS[d]).join(", ")}`;
    }
    case "monthly":
      return `Monthly on the ${ordinal(rule.day)}`;
  }
}

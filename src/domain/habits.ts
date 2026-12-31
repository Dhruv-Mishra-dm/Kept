import { addDays, type Day, daysBetween, range, startOfWeek, weekday } from "./dates";

export interface Habit {
  kind: "build" | "avoid";
  schedule: "days" | "weekly";
  weekdays: number[];
  timesPerWeek: number;
  target: number | null;
  startDate: Day;
  endDate: Day | null;
}
export interface HabitLog {
  day: Day;
  state: "done" | "missed" | "reserve";
  value: number | null;
}

export const RESERVES_PER_MONTH = 2;

export function creditFor(habit: Pick<Habit, "kind" | "target">, log: HabitLog | undefined): number {
  if (!log || log.state !== "done") return 0;
  if (habit.target === null || log.value === null) return 1;
  if (habit.kind === "build") return habit.target > 0 ? Math.min(1, log.value / habit.target) : 1;
  if (log.value <= habit.target) return 1;
  return habit.target > 0 ? Math.max(0, 1 - (log.value - habit.target) / habit.target) : 0;
}

const active = (habit: Habit, day: Day) =>
  day >= habit.startDate && (habit.endDate === null || day <= habit.endDate);

/**
 * Credit this habit puts on `day`'s score, or null when it does not count that day.
 * A weekly habit is a miss only once the days left cannot hold what is still owed,
 * so the misses in a week always add up to exactly what was not done.
 */
export function dueCredit(habit: Habit, logs: HabitLog[], day: Day, weekStartsOn: number): number | null {
  if (!active(habit, day)) return null;
  const log = logs.find((l) => l.day === day);
  if (log?.state === "reserve") return null;
  if (habit.schedule === "days") {
    if (!habit.weekdays.includes(weekday(day)) && log?.state !== "done") return null;
    return creditFor(habit, log);
  }
  const credit = creditFor(habit, log);
  if (credit > 0) return credit;
  const weekStart = startOfWeek(day, weekStartsOn);
  const done = logs.filter((l) => l.day >= weekStart && l.day < day && creditFor(habit, l) > 0).length;
  const daysLeft = 6 - daysBetween(weekStart, day);
  return habit.timesPerWeek - done > daysLeft ? 0 : null;
}

export function reservesLeft(logs: HabitLog[], day: Day): number {
  const month = day.slice(0, 7);
  return Math.max(0, RESERVES_PER_MONTH - logs.filter((l) => l.state === "reserve" && l.day.startsWith(month)).length);
}

export interface HabitSummary {
  /** 0 to 1. Rises with each repetition, dips with each miss, never resets. */
  strength: number;
  streak: number;
  bestStreak: number;
  streakUnit: "day" | "week";
  last7: { kept: number; due: number };
  last30: { kept: number; due: number };
}

/** One chance to keep the habit: a scheduled day, or one of the week's repetitions. */
interface Chance {
  day: Day;
  credit: number;
}

export function summarize(
  habit: Habit,
  logs: HabitLog[],
  today: Day,
  restDays: ReadonlySet<Day>,
  weekStartsOn: number,
): HabitSummary {
  const byDay = new Map(logs.map((l) => [l.day, l]));
  const end = habit.endDate && habit.endDate < today ? habit.endDate : today;
  const chances: Chance[] = [];
  const runs: boolean[] = [];

  if (habit.schedule === "days") {
    for (const day of range(habit.startDate, end)) {
      const log = byDay.get(day);
      const credit = creditFor(habit, log);
      if (!habit.weekdays.includes(weekday(day)) && credit === 0) continue;
      if (log?.state === "reserve" || (restDays.has(day) && credit === 0)) continue;
      if (day === today && !log) continue; // still open
      chances.push({ day, credit });
      runs.push(credit >= 1);
    }
  } else {
    for (let week = startOfWeek(habit.startDate, weekStartsOn); week <= end; week = addDays(week, 7)) {
      const days = range(week, addDays(week, 6)).filter((d) => active(habit, d));
      const excused = days.filter((d) => byDay.get(d)?.state === "reserve" || restDays.has(d)).length;
      const open = addDays(week, 6) >= today;
      const credits = days.map((d) => ({ day: d, credit: creditFor(habit, byDay.get(d)) })).filter((c) => c.credit > 0);
      // A short first week, reserve days and rest days all shrink the promise rather than break it.
      const owed = Math.min(habit.timesPerWeek, Math.max(0, days.length - excused));
      chances.push(...credits.slice(0, habit.timesPerWeek));
      if (!open) {
        for (let i = credits.length; i < owed; i++) chances.push({ day: days[days.length - 1], credit: 0 });
      }
      const kept = credits.filter((c) => c.credit >= 1).length;
      if (kept >= owed && owed > 0) runs.push(true);
      else if (!open && owed > 0) runs.push(false);
    }
  }

  const perDay = habit.schedule === "weekly" ? habit.timesPerWeek / 7 : habit.weekdays.length / 7;
  const keep = 0.5 ** (1 / (13 * Math.sqrt(perDay || 1)));
  let strength = 0;
  for (const c of chances) strength = strength * keep + c.credit * (1 - keep);

  let run = 0;
  let bestStreak = 0;
  for (const kept of runs) {
    run = kept ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }

  const since = (n: number) => {
    const from = addDays(today, -(n - 1));
    const inWindow = chances.filter((c) => c.day >= from);
    return { kept: inWindow.filter((c) => c.credit >= 1).length, due: inWindow.length };
  };
  return {
    strength,
    streak: run,
    bestStreak,
    streakUnit: habit.schedule === "weekly" ? "week" : "day",
    last7: since(7),
    last30: since(30),
  };
}

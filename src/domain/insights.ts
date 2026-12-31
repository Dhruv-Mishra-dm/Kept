import { addDays, type Day, duration, range } from "./dates";

type Tally = { kept: number; made: number };
export const KEPT_RATE_DAYS = 7;

/** Long-run consistency. See "Kept rate" in architecture/SCORING_ALGORITHM.md. */
export function keptRate(p: { tops: Tally; habits: Tally; plans: Tally }, daysUsed: number) {
  if (daysUsed < KEPT_RATE_DAYS) return { value: null, daysLeft: KEPT_RATE_DAYS - daysUsed };
  const parts = ([[p.tops, 40], [p.habits, 40], [p.plans, 20]] as const).filter(([t]) => t.made > 0);
  const weight = parts.reduce((s, [, w]) => s + w, 0);
  if (!weight) return { value: null, daysLeft: 0 };
  return { value: Math.round((parts.reduce((s, [t, w]) => s + (t.kept / t.made) * w, 0) / weight) * 100), daysLeft: 0 };
}

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Minutes of planned work finished on a usual day, or null until there is enough history to say. */
export const typicalMinutes = (doneMinutes: number[]): number | null =>
  doneMinutes.length >= 5 ? Math.round(median(doneMinutes)) : null;

/** Actual ÷ estimate per category. The geometric mean makes "twice" and "half" cancel out. */
export function estimateBias(samples: { category: string; estimate: number; actual: number }[]) {
  return [...Map.groupBy(samples, (s) => s.category)]
    .filter(([, rows]) => rows.length >= 3)
    .map(([category, rows]) => ({
      category,
      ratio: Number(Math.exp(rows.reduce((s, r) => s + Math.log(r.actual / r.estimate), 0) / rows.length).toFixed(2)),
      n: rows.length,
    }))
    .sort((a, b) => Math.abs(Math.log(b.ratio)) - Math.abs(Math.log(a.ratio)));
}

/** The two-hour window holding the most focus. */
export function bestWindow(sessions: { startMin: number; minutes: number }[]) {
  if (sessions.length < 8) return null;
  const hours = Array<number>(24).fill(0);
  for (const s of sessions) {
    for (let at = s.startMin, left = s.minutes; left > 0; ) {
      const part = Math.min(left, 60 - (at % 60));
      hours[Math.floor(at / 60) % 24] += part;
      at += part;
      left -= part;
    }
  }
  const total = hours.reduce((a, b) => a + b, 0);
  // On a tie, start the window at the busier hour rather than in the empty one before it.
  const worth = (h: number) => hours[h] + hours[h + 1] + hours[h] / 1e6;
  let best = 0;
  for (let h = 1; h < 23; h++) if (worth(h) > worth(best)) best = h;
  return { fromHour: best, toHour: best + 2, share: (hours[best] + hours[best + 1]) / total, n: sessions.length };
}

export type DayState = "kept" | "missed" | "rest";

/** Days in a row with at least one top-three task finished. Rest days pass through; an open today does not break it. */
export function followThrough(days: ReadonlyMap<Day, DayState>, today: Day): number {
  let run = 0;
  for (let day = days.get(today) === "kept" ? today : addDays(today, -1); ; day = addDays(day, -1)) {
    const state = days.get(day);
    if (state === "kept") run++;
    else if (state !== "rest") return run;
  }
}

export function longestRun(days: ReadonlyMap<Day, DayState>, from: Day, to: Day): number {
  let run = 0;
  let best = 0;
  for (const day of range(from, to)) {
    const state = days.get(day);
    if (state === "kept") best = Math.max(best, ++run);
    else if (state !== "rest") run = 0;
  }
  return best;
}

export interface WeekFacts {
  /** Days so far that were not rest days. */
  openDays: number;
  plannedDays: number;
  plannedMin: number;
  doneMin: number;
  /** 0 to 1, or null when nothing was marked. */
  topKept: number | null;
  focusMin: number;
  focusTargetMin: number;
  neglected: string[];
  slipping: string[];
  postponed: string[];
}

const share = (x: number) =>
  x < 0.3 ? "under a third" : x < 0.42 ? "about a third" : x < 0.58 ? "about half" : "about two thirds";

/** Plain rules, strongest first, never more than three. */
export function weekAdvice(w: WeekFacts): string[] {
  const out: string[] = [];
  const ratio = w.plannedMin > 0 ? w.doneMin / w.plannedMin : 1;
  if (w.plannedDays > 0 && w.plannedMin >= 120 && ratio < 0.7) {
    out.push(
      `You finished ${share(ratio)} of the time you planned. Plan roughly ${duration(w.doneMin)} where you would have planned ${duration(w.plannedMin)}.`,
    );
  }
  if (w.topKept !== null && w.topKept < 0.5) {
    out.push("Most top-three tasks went unfinished. Try choosing one instead of three, and start with it.");
  }
  if (w.openDays >= 3 && w.plannedDays < w.openDays * 0.6) out.push(`Only ${w.plannedDays} of ${w.openDays} days had a plan. Two minutes in the morning is the cheapest fix here.`);
  if (w.neglected.length) out.push(`"${w.neglected[0]}" had no work on it for two weeks. Put one small task for it on Monday, or pause the goal.`);
  if (w.postponed.length) out.push(`"${w.postponed[0]}" keeps moving. Make the first step smaller, or decide not to do it.`);
  if (w.slipping.length) out.push(`"${w.slipping[0]}" slipped compared with the week before. Tie it to something you already do.`);
  if (w.focusTargetMin > 0 && w.focusMin < w.focusTargetMin * 0.4) {
    out.push("Focus time was well under target. Lower the target or book one block a day.");
  }
  return out.length ? out.slice(0, 3) : ["Nothing stands out as broken. Keep the plan the same size next week."];
}

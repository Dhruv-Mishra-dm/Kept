import { type Day, daysBetween } from "./dates";

export const IMPORTANCE = ["", "Low", "Medium", "High", "Critical"] as const;
export const DIFFICULTY = ["", "Easy", "Medium", "Hard"] as const;
export const ENERGY = ["", "Low", "Medium", "High"] as const;

function urgency(dueDate: Day | null, today: Day): number {
  if (!dueDate) return 0;
  const left = daysBetween(today, dueDate);
  if (left <= 0) return 9;
  if (left === 1) return 7;
  if (left <= 3) return 5;
  if (left <= 7) return 3;
  return 1;
}

/** Importance decides; the deadline only orders tasks that matter equally. */
export const priorityRank = (importance: number, dueDate: Day | null, today: Day): number =>
  importance * 10 + urgency(dueDate, today);

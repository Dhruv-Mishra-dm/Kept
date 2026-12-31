/** XP values are explained in architecture/SCORING_ALGORITHM.md. XP never affects the score. */
export const TASK_XP_PER_DAY = 120;
export const LOW_TASKS_PER_DAY = 5;
export const CLOSE_XP = 10;
export const MILESTONE_XP = 30;
export const GOAL_XP = 100;
export const WEEK_XP = 50;

export function taskXp(t: {
  importance: number;
  difficulty: number;
  top: boolean;
  earnedToday?: number;
  lowToday?: number;
}): number {
  if (t.importance === 1 && (t.lowToday ?? 0) >= LOW_TASKS_PER_DAY) return 0;
  const amount = [0, 2, 10, 20, 30][t.importance] + (t.difficulty === 3 ? 5 : 0) + (t.top ? 10 : 0);
  return Math.max(0, Math.min(amount, TASK_XP_PER_DAY - (t.earnedToday ?? 0)));
}

export const habitXp = (difficulty: number): number => [0, 3, 5, 8][difficulty];

/** Nothing is earned past the target, so there is no reason to keep going. */
export function focusXp(minutes: number, alreadyToday: number, target: number): number {
  return Math.floor(Math.max(0, Math.min(minutes, target - alreadyToday)) / 5);
}

export const xpForLevel = (level: number): number => 50 * level * (level - 1);

export function levelFor(total: number) {
  const level = Math.floor((1 + Math.sqrt(1 + (4 * total) / 50)) / 2);
  const start = xpForLevel(level);
  return { level, total, into: total - start, span: xpForLevel(level + 1) - start };
}

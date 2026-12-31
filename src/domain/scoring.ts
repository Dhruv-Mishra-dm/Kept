/**
 * Daily score. The rules and their reasons are in architecture/SCORING_ALGORITHM.md.
 * Pure on purpose: the same stored inputs must always give the same stored result.
 * Changing any rule means raising ALGORITHM, never editing an old version's meaning.
 */
export const ALGORITHM = 1;

export type PartKey = "priorities" | "plan" | "habits" | "focus" | "goals" | "estimates";
export type ScoreWeights = Record<PartKey, number>;
export const DEFAULT_WEIGHTS: ScoreWeights = {
  priorities: 30,
  plan: 20,
  habits: 20,
  focus: 15,
  goals: 10,
  estimates: 5,
};
export const PART_LABELS: Record<PartKey, string> = {
  priorities: "Top three",
  plan: "Plan",
  habits: "Habits",
  focus: "Focus",
  goals: "Goals",
  estimates: "Estimates",
};

export interface PlanInput {
  id: string;
  title: string;
  /** 1 low, 2 medium, 3 high, 4 critical */
  importance: number;
  estimateMin: number | null;
  actualMin: number | null;
  topRank: number | null;
  /** Added after the plan was committed. */
  late: boolean;
  done: boolean;
}

export interface ScoreInputs {
  rest: boolean;
  weights: ScoreWeights;
  taskLimit: number;
  plan: PlanInput[];
  /** Habits that count today. Reserve days and weekly habits with room left are not listed. */
  habits: { id: string; title: string; credit: number }[];
  focusMin: number;
  focusTargetMin: number;
  /** `tasks`: finished medium-or-above tasks tied to a goal. `support`: linked habits and focus blocks. */
  goals: { active: number; tasks: number; support: number };
}

export interface ScorePart {
  key: PartKey;
  /** 0 to 1, or null when the part does not apply. */
  value: number | null;
  points: number;
  available: number;
}

export type Band = "Exceptional" | "Strong" | "Solid" | "Uneven" | "Off day";

export interface ScoreResult {
  kind: "scored" | "partial" | "rest";
  score: number | null;
  base: number | null;
  ceiling: number;
  band: Band | null;
  parts: ScorePart[];
}

const VALUE = [0, 1, 3, 6, 10];
const SLOTS = [[1], [0.6, 0.4], [0.5, 0.3, 0.2]];
const matters = (p: PlanInput) => p.importance >= 2;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const byImportance = (a: PlanInput, b: PlanInput) =>
  (a.topRank ?? 9) - (b.topRank ?? 9) || b.importance - a.importance || (a.id < b.id ? -1 : 1);

/** The tasks holding the top-three slots: chosen ones, or the most important if none were chosen. */
export function topThree(plan: PlanInput[]): PlanInput[] {
  const eligible = plan.filter((p) => matters(p) && !p.late).sort(byImportance);
  const chosen = eligible.filter((p) => p.topRank !== null);
  return (chosen.length ? chosen : eligible).slice(0, 3);
}

function prioritiesPart(plan: PlanInput[]): number | null {
  const top = topThree(plan);
  if (!top.length) return null;
  const slots = SLOTS[top.length - 1];
  return sum(top.map((p, i) => (p.done ? slots[i] : 0)));
}

function planPart({ plan, taskLimit }: ScoreInputs): number | null {
  const planned = plan.filter((p) => !p.late);
  if (!planned.length) return null;
  const small = planned.filter((p) => !matters(p));
  const smallDone = small.length ? small.filter((p) => p.done).length / small.length : 1;
  const counted = planned.filter(matters).sort(byImportance).slice(0, taskLimit);
  if (!counted.length) return smallDone;

  const weigh = (items: PlanInput[]) => sum(items.map((p) => VALUE[p.importance]));
  const total = weigh(counted);
  const done = weigh(counted.filter((p) => p.done));
  const lateDone = weigh(plan.filter((p) => p.late && p.done && matters(p)));
  const rescued = Math.min(lateDone, (total - done) / 2);
  return ((done + rescued) / total) * (0.85 + 0.15 * smallDone);
}

function estimatesPart(plan: PlanInput[]): number | null {
  const accuracy = plan
    .filter((p) => p.done && p.estimateMin && p.actualMin)
    .map((p) => Math.min(p.estimateMin!, p.actualMin!) / Math.max(p.estimateMin!, p.actualMin!))
    .map((ratio) => (ratio >= 0.8 ? 1 : ratio));
  return accuracy.length ? sum(accuracy) / accuracy.length : null;
}

export function bandFor(score: number): Band {
  if (score >= 90) return "Exceptional";
  if (score >= 75) return "Strong";
  if (score >= 60) return "Solid";
  if (score >= 40) return "Uneven";
  return "Off day";
}

export function computeScore(inputs: ScoreInputs): ScoreResult {
  const { plan, habits, goals, weights } = inputs;
  const planned = plan.some((p) => !p.late);

  const values: Record<PartKey, number | null> = {
    priorities: prioritiesPart(plan),
    plan: planPart(inputs),
    habits: habits.length ? sum(habits.map((h) => h.credit)) / habits.length : null,
    focus: inputs.focusTargetMin > 0 ? Math.min(1, inputs.focusMin / inputs.focusTargetMin) : null,
    goals: goals.active > 0 ? Math.min(1, goals.tasks + goals.support * 0.5) : null,
    estimates: estimatesPart(plan),
  };

  const keys = Object.keys(DEFAULT_WEIGHTS) as PartKey[];
  const applies = (k: PartKey) => !inputs.rest && weights[k] > 0 && values[k] !== null;
  const totalWeight = sum(keys.filter(applies).map((k) => weights[k]));
  const parts = keys.map((key): ScorePart => {
    if (!applies(key)) return { key, value: null, points: 0, available: 0 };
    const available = (weights[key] / totalWeight) * 100;
    return { key, value: values[key], points: available * values[key]!, available };
  });

  const ceiling = !planned ? 100 : values.priorities === null ? 70 : 55 + 45 * values.priorities;
  if (inputs.rest) return { kind: "rest", score: null, base: null, ceiling, band: null, parts };

  const kind = planned ? "scored" : "partial";
  if (totalWeight === 0) return { kind, score: null, base: null, ceiling, band: null, parts };
  const base = sum(parts.map((p) => p.points));
  // One decimal first, because that is what the day page shows: 81.46 reads "81.5", so it must give 82.
  const score = Math.round(Number(Math.min(base, ceiling).toFixed(1)));
  return { kind, score, base, ceiling, band: planned ? bandFor(score) : null, parts };
}

/** Points today's score gains from finishing one task, everything else staying as it is. */
export function worth(inputs: ScoreInputs, id: string): number {
  const at = (done: boolean) =>
    computeScore({ ...inputs, plan: inputs.plan.map((p) => (p.id === id ? { ...p, done } : p)) }).score ?? 0;
  return Math.max(0, at(true) - at(false));
}

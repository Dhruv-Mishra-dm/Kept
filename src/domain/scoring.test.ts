import { describe, expect, it } from "vitest";
import { bandFor, computeScore, DEFAULT_WEIGHTS, type PlanInput, type ScoreInputs, worth } from "./scoring";

let n = 0;
const item = (over: Partial<PlanInput> = {}): PlanInput => ({
  id: `t${++n}`,
  title: "Task",
  importance: 2,
  estimateMin: null,
  actualMin: null,
  topRank: null,
  late: false,
  done: false,
  ...over,
});
const LOW = 1, MEDIUM = 2, HIGH = 3, CRITICAL = 4;
const habit = (credit: number) => ({ id: `h${++n}`, title: "Habit", credit });

const day = (over: Partial<ScoreInputs> = {}): ScoreInputs => ({
  rest: false,
  weights: DEFAULT_WEIGHTS,
  taskLimit: 6,
  plan: [],
  habits: [],
  focusMin: 0,
  focusTargetMin: 0,
  goals: { active: 0, tasks: 0, support: 0 },
  ...over,
});
const part = (inputs: ScoreInputs, key: string) => computeScore(inputs).parts.find((p) => p.key === key)!;

describe("requirement 1: small tasks cannot make up for important ones", () => {
  it("holds a busy day under 55 when all three top tasks were missed", () => {
    const top = [1, 2, 3].map((topRank) => item({ importance: HIGH, topRank }));
    const busywork = Array.from({ length: 20 }, () => item({ importance: LOW, done: true }));
    const result = computeScore(
      day({
        plan: [...top, ...busywork],
        habits: [habit(1)],
        focusMin: 500,
        focusTargetMin: 120,
        goals: { active: 1, tasks: 1, support: 0 },
      }),
    );
    expect(result.score).toBeLessThanOrEqual(55);
  });

  it("applies the ceiling even when everything else is perfect", () => {
    const result = computeScore(
      day({
        plan: [item({ importance: MEDIUM, topRank: 1 }), item({ importance: CRITICAL, done: true })],
        habits: [habit(1)],
        focusMin: 120,
        focusTargetMin: 120,
        goals: { active: 1, tasks: 1, support: 0 },
      }),
    );
    expect(result.base).toBeGreaterThan(55);
    expect(result.ceiling).toBe(55);
    expect(result.score).toBe(55);
  });
});

describe("requirement 2: adding tasks cannot inflate the score", () => {
  const real = () => [
    item({ importance: HIGH, topRank: 1, done: true }),
    item({ importance: HIGH, topRank: 2 }),
    item({ importance: MEDIUM, done: true }),
  ];
  const rest = { habits: [habit(1), habit(0)], focusMin: 60, focusTargetMin: 120 };

  it("gains nothing from trivial tasks planned up front", () => {
    const honest = computeScore(day({ plan: real(), ...rest })).score!;
    for (const count of [1, 5, 50]) {
      const padding = Array.from({ length: count }, () => item({ importance: LOW, done: true }));
      expect(computeScore(day({ plan: [...real(), ...padding], ...rest })).score).toBeLessThanOrEqual(honest);
    }
  });

  it("gains nothing from trivial tasks added after committing", () => {
    const honest = computeScore(day({ plan: real(), ...rest })).score!;
    const padding = Array.from({ length: 30 }, () => item({ importance: LOW, done: true, late: true }));
    expect(computeScore(day({ plan: [...real(), ...padding], ...rest })).score).toBe(honest);
  });

  it("lets late work rescue at most half of what was missed", () => {
    const plan = [item({ importance: HIGH, done: true }), item({ importance: HIGH })];
    const late = Array.from({ length: 10 }, () => item({ importance: CRITICAL, done: true, late: true }));
    expect(part(day({ plan }), "plan").value).toBeCloseTo(0.5);
    expect(part(day({ plan: [...plan, ...late] }), "plan").value).toBeCloseTo(0.75);
  });

  it("does not punish unfinished late additions", () => {
    const plan = [item({ importance: HIGH, done: true })];
    expect(part(day({ plan: [...plan, item({ importance: HIGH, late: true })] }), "plan").value).toBe(1);
  });

  it("ignores items past the daily limit, finished or not", () => {
    const six = Array.from({ length: 6 }, (_, i) => item({ importance: HIGH, done: i < 3 }));
    const extra = Array.from({ length: 6 }, () => item({ importance: MEDIUM, done: true }));
    expect(part(day({ plan: six }), "plan").value).toBeCloseTo(0.5);
    expect(part(day({ plan: [...six, ...extra] }), "plan").value).toBeCloseTo(0.5);
  });

  it("lets planned small tasks cost up to 15% of the plan part", () => {
    const plan = [item({ importance: HIGH, done: true }), item({ importance: LOW })];
    expect(part(day({ plan }), "plan").value).toBeCloseTo(0.85);
  });

  it("caps a day with nothing important on it at 70", () => {
    const result = computeScore(day({ plan: [item({ importance: LOW, topRank: 1, done: true })], habits: [habit(1)] }));
    expect(result.ceiling).toBe(70);
    expect(result.score).toBe(70);
    expect(result.parts.find((p) => p.key === "priorities")!.value).toBeNull();
  });
});

describe("top three", () => {
  it("weighs slots 50/30/20", () => {
    const plan = [1, 2, 3].map((topRank) => item({ importance: HIGH, topRank, done: topRank !== 3 }));
    expect(part(day({ plan }), "priorities").value).toBeCloseTo(0.8);
  });
  it("weighs two slots 60/40 and one slot fully", () => {
    const two = [item({ importance: HIGH, topRank: 1, done: true }), item({ importance: HIGH, topRank: 2 })];
    expect(part(day({ plan: two }), "priorities").value).toBeCloseTo(0.6);
    expect(part(day({ plan: [two[0]] }), "priorities").value).toBe(1);
  });
  it("uses the most important planned tasks when none were chosen", () => {
    const plan = [
      item({ importance: MEDIUM, done: true }),
      item({ importance: MEDIUM, done: true }),
      item({ importance: MEDIUM, done: true }),
      item({ importance: CRITICAL }),
    ];
    // The critical one takes the first slot, so skipping the choice does not hide it.
    expect(part(day({ plan }), "priorities").value).toBeCloseTo(0.5);
  });
  it("does not let late additions stand in for a top task", () => {
    const plan = [item({ importance: HIGH }), item({ importance: CRITICAL, late: true, done: true })];
    expect(part(day({ plan }), "priorities").value).toBe(0);
  });
});

describe("requirement 3: rest", () => {
  it("gives no score at all on a rest day", () => {
    const result = computeScore(day({ rest: true, plan: [item()], habits: [habit(0)] }));
    expect(result.kind).toBe("rest");
    expect(result.score).toBeNull();
    expect(result.band).toBeNull();
  });
});

describe("requirement 5: no reward for overwork", () => {
  it("stops counting focus at the target", () => {
    const at = computeScore(day({ plan: [item({ done: true })], focusMin: 120, focusTargetMin: 120 })).score;
    const over = computeScore(day({ plan: [item({ done: true })], focusMin: 720, focusTargetMin: 120 })).score;
    expect(over).toBe(at);
  });
});

describe("parts that do not apply", () => {
  it("shares their weight among the rest", () => {
    const result = computeScore(day({ plan: [item({ done: true })], habits: [habit(0)] }));
    // priorities 30, plan 20, habits 20 apply: 50 of 70 earned.
    expect(result.score).toBe(71);
    expect(result.parts.filter((p) => p.value === null).map((p) => p.key)).toEqual(["focus", "goals", "estimates"]);
  });
  it("calls a day without a plan partial", () => {
    const result = computeScore(day({ habits: [habit(1), habit(0.5)] }));
    expect(result.kind).toBe("partial");
    expect(result.score).toBe(75);
    expect(result.band).toBeNull();
  });
  it("has nothing to say about an empty day", () => {
    const result = computeScore(day());
    expect(result.kind).toBe("partial");
    expect(result.score).toBeNull();
  });
  it("respects weights set to zero", () => {
    const weights = { ...DEFAULT_WEIGHTS, habits: 0 };
    expect(part(day({ weights, plan: [item()], habits: [habit(1)] }), "habits").value).toBeNull();
  });
});

describe("goals and estimates", () => {
  it("gives full marks for one real step, half for support", () => {
    const g = (tasks: number, support: number) =>
      part(day({ goals: { active: 2, tasks, support } }), "goals").value;
    expect(g(1, 0)).toBe(1);
    expect(g(0, 1)).toBe(0.5);
    expect(g(0, 2)).toBe(1);
    expect(g(5, 9)).toBe(1);
    expect(g(0, 0)).toBe(0);
  });
  it("treats estimates within 20% as right and is symmetrical beyond", () => {
    const v = (estimateMin: number, actualMin: number) =>
      part(day({ plan: [item({ estimateMin, actualMin, done: true })] }), "estimates").value!;
    expect(v(60, 70)).toBe(1);
    expect(v(60, 120)).toBeCloseTo(0.5);
    expect(v(120, 60)).toBeCloseTo(0.5);
  });
  it("ignores estimates on unfinished tasks", () => {
    expect(part(day({ plan: [item({ estimateMin: 60, actualMin: 10 })] }), "estimates").value).toBeNull();
  });
});

describe("requirement 6 and 8: the receipt adds up", () => {
  it("has points that sum to the base score, and losses that explain the rest", () => {
    const result = computeScore(
      day({
        plan: [item({ importance: HIGH, topRank: 1, done: true }), item({ importance: MEDIUM })],
        habits: [habit(1), habit(0.6), habit(0)],
        focusMin: 45,
        focusTargetMin: 90,
        goals: { active: 1, tasks: 0, support: 1 },
      }),
    );
    const applied = result.parts.filter((p) => p.value !== null);
    const sum = (key: "points" | "available") => applied.reduce((s, p) => s + p[key], 0);
    expect(sum("available")).toBeCloseTo(100);
    expect(sum("points")).toBeCloseTo(result.base!);
    expect(result.score).toBe(Math.round(Math.min(result.base!, result.ceiling)));
  });
});

describe("requirement 7: reproducible", () => {
  it("gives the same answer after a trip through JSON", () => {
    const inputs = day({
      plan: [item({ importance: HIGH, topRank: 1, done: true, estimateMin: 50, actualMin: 75 }), item({ late: true })],
      habits: [habit(1 / 3)],
      focusMin: 50,
      focusTargetMin: 120,
    });
    expect(computeScore(JSON.parse(JSON.stringify(inputs)))).toEqual(computeScore(inputs));
  });
  it("does not depend on the order of the plan", () => {
    const plan = [1, 2, 3, 4, 3, 2].map((importance, i) => item({ importance, done: i % 2 === 0 }));
    expect(computeScore(day({ plan: [...plan].reverse() })).score).toBe(computeScore(day({ plan })).score);
  });
});

describe("calibration table in SCORING_ALGORITHM.md", () => {
  // [top, plan, habits, focus, goals, estimates] -> score, checked by hand.
  const blend = (v: number[]) => {
    const w = [30, 20, 20, 15, 10, 5];
    return Math.round(Math.min(55 + 45 * v[0], v.reduce((s, x, i) => s + x * w[i], 0)));
  };
  it.each([
    [[1, 1, 1, 1, 1, 1], 100, "Exceptional"],
    [[1, 0.8, 0.8, 0.9, 1, 0.8], 90, "Exceptional"],
    [[0.8, 0.65, 0.7, 0.7, 1, 0.7], 75, "Strong"],
    [[0.5, 0.45, 0.6, 0.5, 0.5, 0.6], 52, "Uneven"],
    [[0, 0.2, 1, 1, 0, 1], 44, "Uneven"],
  ])("%j is %i, %s", (values, score, band) => {
    expect(blend(values)).toBe(score);
    expect(bandFor(score)).toBe(band);
  });
  it("puts the band edges where the document says", () => {
    expect([100, 90, 89, 75, 74, 60, 59, 40, 39, 0].map(bandFor)).toEqual([
      "Exceptional", "Exceptional", "Strong", "Strong", "Solid", "Solid", "Uneven", "Uneven", "Off day", "Off day",
    ]);
  });
});

it("stays between 0 and 100 for any input", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2000; i++) {
    const plan = Array.from({ length: Math.floor(random() * 12) }, (_, k) =>
      item({
        importance: 1 + Math.floor(random() * 4),
        done: random() > 0.5,
        late: random() > 0.7,
        topRank: k < 3 && random() > 0.5 ? k + 1 : null,
        estimateMin: random() > 0.5 ? Math.ceil(random() * 200) : null,
        actualMin: random() > 0.5 ? Math.ceil(random() * 200) : null,
      }),
    );
    const { score, base, ceiling } = computeScore(
      day({
        plan,
        habits: Array.from({ length: Math.floor(random() * 5) }, () => habit(random())),
        focusMin: random() * 400,
        focusTargetMin: random() > 0.5 ? 120 : 0,
        goals: { active: Math.floor(random() * 2), tasks: Math.floor(random() * 3), support: Math.floor(random() * 3) },
      }),
    );
    if (score === null) continue;
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
    expect(Number.isNaN(base)).toBe(false);
    // The day page shows both to one decimal, and the score must follow from what is shown.
    if (score !== null) expect(score).toBe(Math.round(Math.min(Number(base!.toFixed(1)), Number(ceiling.toFixed(1)))));
  }
});

describe("what one task is worth", () => {
  const item = (id: string, importance: number, topRank: number | null, done = false) => ({
    id, title: id, importance, estimateMin: null, actualMin: null, topRank, late: false, done,
  });
  const inputs = {
    rest: false, weights: DEFAULT_WEIGHTS, taskLimit: 6, habits: [], focusMin: 0, focusTargetMin: 0,
    goals: { active: 0, tasks: 0, support: 0 },
    plan: [item("top", 4, 1), item("medium", 2, null), item("low", 1, null)],
  };
  it("ranks the most important task far above the rest", () => {
    // Top alone: priorities 30/30, plan 20 x (10/13 x 0.85) = 13.08, so 43.08 of 50 = 86.
    expect(worth(inputs, "top")).toBe(86);
    // Medium alone: plan 20 x (3/13 x 0.85) = 3.92 of 50 = 8.
    expect(worth(inputs, "medium")).toBe(8);
    expect(worth(inputs, "low")).toBe(0);
  });
  it("is the same whether or not the task is already done", () => {
    const done = { ...inputs, plan: [item("top", 4, 1, true), ...inputs.plan.slice(1)] };
    expect(worth(done, "top")).toBe(86);
  });
});

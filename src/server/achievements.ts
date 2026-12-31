import { and, eq, gte, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, type Day, daysBetween } from "@/domain/dates";
import { followThrough, longestRun } from "@/domain/insights";
import { topThree } from "@/domain/scoring";
import type { Ctx } from "./context";
import { listHabits } from "./habits";
import { dayStates } from "./insights";
import { scoresBetween } from "./score";

const { achievements, days, focusSessions, goals, planItems, tasks } = schema;

export const ACHIEVEMENTS = [
  { key: "first-close", title: "First day closed", text: "Close a day with a short review." },
  { key: "clean-sweep", title: "Clean sweep", text: "Finish all three top tasks on one day." },
  { key: "plan-week", title: "A planned week", text: "Have a plan seven days running. Rest days count as planned." },
  { key: "follow-7", title: "Seven in a row", text: "Finish a top task seven days running." },
  { key: "follow-30", title: "Thirty in a row", text: "Finish a top task thirty days running." },
  { key: "habit-built", title: "Habit built", text: "Take any habit to 80% strength." },
  { key: "deep-10", title: "Ten deep hours", text: "Log ten hours of focus." },
  { key: "deep-100", title: "A hundred deep hours", text: "Log one hundred hours of focus." },
  { key: "goal", title: "Goal reached", text: "Finish a goal." },
  { key: "hundred", title: "A hundred that mattered", text: "Finish 100 tasks of medium importance or above." },
  { key: "calibrated", title: "Well calibrated", text: "Land ten tasks within 20% of the estimate." },
  { key: "comeback", title: "Back on it", text: "Plan a day after three or more days away." },
  { key: "rested", title: "Proper rest", text: "Take a rest day." },
] as const;

/** Looks at the record and stores anything newly earned. Returns the new titles. */
export async function checkAchievements(ctx: Ctx): Promise<string[]> {
  const { userId } = ctx;
  const have = new Set(
    (await db.select({ key: achievements.key }).from(achievements).where(eq(achievements.userId, userId))).map((a) => a.key),
  );
  if (have.size === ACHIEVEMENTS.length) return [];

  const from = addDays(ctx.today, -400);
  const [[c], scores, habits, states, dayRows] = await Promise.all([
    db
      .select({
        closed: sql<number>`(select count(*) from ${days} where ${days.userId} = ${userId} and ${days.closedAt} is not null)`,
        focus: sql<number>`(select coalesce(sum(${focusSessions.minutes}), 0) from ${focusSessions} where ${focusSessions.userId} = ${userId})`,
        goals: sql<number>`(select count(*) from ${goals} where ${goals.userId} = ${userId} and ${goals.status} = 'done')`,
        tasks: sql<number>`(select count(*) from ${tasks} where ${tasks.userId} = ${userId} and ${tasks.status} = 'done' and ${tasks.importance} >= 2)`,
        close: sql<number>`(select count(*) from ${planItems} where ${planItems.userId} = ${userId} and ${planItems.outcome} = 'done' and ${planItems.estimateMin} > 0 and ${planItems.actualMin} between ${planItems.estimateMin} * 0.8 and ${planItems.estimateMin} * 1.25)`,
      })
      .from(sql`(select 1)`),
    scoresBetween(ctx, from, ctx.today),
    listHabits(ctx),
    dayStates(ctx, from),
    db
      .select()
      .from(days)
      .where(and(eq(days.userId, userId), gte(days.day, from), isNotNull(days.committedAt))),
  ]);

  const planned = new Map<Day, "kept" | "rest">(dayRows.map((d) => [d.day, "kept"]));
  for (const [day, state] of states) if (state === "rest") planned.set(day, "rest");
  const plannedDays = [...dayRows.map((d) => d.day)].sort();
  const run = Math.max(followThrough(states, ctx.today), longestRun(states, from, ctx.today));

  const earned: Record<(typeof ACHIEVEMENTS)[number]["key"], boolean> = {
    "first-close": c.closed > 0,
    "clean-sweep": scores.some((s) => {
      const top = topThree(s.inputs.plan);
      return top.length === 3 && top.every((t) => t.topRank && t.done);
    }),
    "plan-week": consecutive([...planned.keys()].sort()) >= 7 && plannedDays.length >= 5,
    "follow-7": run >= 7,
    "follow-30": run >= 30,
    "habit-built": habits.some((h) => h.summary.strength >= 0.8),
    "deep-10": c.focus >= 600,
    "deep-100": c.focus >= 6000,
    goal: c.goals > 0,
    hundred: c.tasks >= 100,
    calibrated: c.close >= 10,
    comeback: plannedDays.some((d, i) => i > 0 && daysBetween(plannedDays[i - 1], d) > 3),
    rested: scores.some((s) => s.kind === "rest"),
  };
  const fresh = ACHIEVEMENTS.filter((a) => earned[a.key] && !have.has(a.key));
  if (fresh.length) {
    await db
      .insert(achievements)
      .values(fresh.map((a) => ({ userId, key: a.key, day: ctx.today })))
      .onConflictDoNothing();
  }
  return fresh.map((a) => a.title);
}

function consecutive(days: Day[]): number {
  let run = 0;
  let best = 0;
  days.forEach((d, i) => {
    run = i > 0 && daysBetween(days[i - 1], d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export const listAchievements = (ctx: Ctx) =>
  db.select().from(achievements).where(eq(achievements.userId, ctx.userId));

import { and, asc, desc, eq, gte, isNotNull, lte, or } from "drizzle-orm";
import { type Db, db, schema, type Tx } from "@/db";
import { addDays, type Day, localDay, range, startOfWeek, weekday } from "@/domain/dates";
import { dueCredit } from "@/domain/habits";
import { ALGORITHM, computeScore, type ScoreInputs, type ScoreResult } from "@/domain/scoring";
import { asApp } from "./as-app";
import { type Ctx, weightsOf } from "./context";
import { materializeSeries } from "./series";
import { planScheduled } from "./tasks";

const { dailyScores, days, focusSessions, goals, habitLogs, habits, planItems, settings, tasks } = schema;
type Q = Db | Tx;
const FOCUS_BLOCK_MIN = 25;

export const isRest = (ctx: Ctx, day: Day, row: { rest: boolean | null } | undefined) =>
  row?.rest ?? ctx.settings.restWeekdays.includes(weekday(day));

/** Everything the score depends on, read once. This object is what gets stored. */
export async function gatherInputs(q: Q, ctx: Ctx, day: Day): Promise<ScoreInputs> {
  const { userId, settings: s } = ctx;
  const weekStart = startOfWeek(day, s.weekStartsOn);
  const [dayRow, plan, habitRows, logs, sessions, activeGoals] = await Promise.all([
    q.query.days.findFirst({ where: and(eq(days.userId, userId), eq(days.day, day)) }),
    q
      .select({ item: planItems, task: tasks })
      .from(planItems)
      .leftJoin(tasks, eq(tasks.id, planItems.taskId))
      .where(and(eq(planItems.userId, userId), eq(planItems.day, day))),
    q
      .select()
      .from(habits)
      .where(and(eq(habits.userId, userId), lte(habits.startDate, day))),
    q
      .select()
      .from(habitLogs)
      .where(and(eq(habitLogs.userId, userId), gte(habitLogs.day, weekStart), lte(habitLogs.day, day))),
    q
      .select({ minutes: focusSessions.minutes, goalId: tasks.goalId })
      .from(focusSessions)
      .leftJoin(tasks, eq(tasks.id, focusSessions.taskId))
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.day, day), isNotNull(focusSessions.endedAt))),
    q
      .select({ id: goals.id, completedAt: goals.completedAt })
      .from(goals)
      .where(and(eq(goals.userId, userId), or(eq(goals.status, "active"), isNotNull(goals.completedAt)))),
  ]);

  const committed = !!dayRow?.committedAt;
  // A past plan nobody committed to was only a draft. Scoring it would punish thinking ahead.
  const counts = plan.filter(({ item }) => committed || day >= ctx.today || item.late);
  const planned = counts.map(({ item, task }) => ({
    id: item.id,
    // Before committing, the task is still the source of truth. After, the snapshot is.
    title: (!committed && task?.title) || item.title,
    importance: (!committed && task?.importance) || item.importance,
    estimateMin: !committed && task ? task.estimateMin : item.estimateMin,
    actualMin: item.actualMin,
    topRank: item.topRank,
    late: item.late,
    done: item.outcome === "done",
  }));

  // A goal finished today still counts for today.
  const goalIds = new Set(
    activeGoals
      .filter((g) => !g.completedAt || localDay(g.completedAt, s.timezone, s.dayStartHour) >= day)
      .map((g) => g.id),
  );
  const linked = (id: string | null | undefined) => !!id && goalIds.has(id);
  const due = habitRows
    .filter((h) => !h.archivedAt || localDay(h.archivedAt, s.timezone, s.dayStartHour) > day)
    .flatMap((h) => {
      const credit = dueCredit(h, logs.filter((l) => l.habitId === h.id), day, s.weekStartsOn);
      return credit === null ? [] : [{ id: h.id, title: h.title, credit, goalId: h.goalId }];
    });
  const goalFocus = sessions.filter((x) => linked(x.goalId)).reduce((m, x) => m + x.minutes, 0);

  return {
    rest: isRest(ctx, day, dayRow),
    weights: weightsOf(s),
    taskLimit: s.taskLimit,
    plan: planned,
    habits: due.map(({ id, title, credit }) => ({ id, title, credit })),
    focusMin: sessions.reduce((m, x) => m + x.minutes, 0),
    focusTargetMin: s.focusTargetMin,
    goals: {
      active: goalIds.size,
      tasks: counts.filter(
        ({ item, task }) =>
          item.outcome === "done" && item.importance >= 2 && linked(committed ? item.goalId : (task?.goalId ?? item.goalId)),
      ).length,
      support: due.filter((h) => h.credit > 0 && linked(h.goalId)).length + Math.floor(goalFocus / FOCUS_BLOCK_MIN),
    },
  };
}

export async function liveScore(ctx: Ctx, day: Day): Promise<{ inputs: ScoreInputs; result: ScoreResult }> {
  const inputs = await gatherInputs(db, ctx, day);
  return { inputs, result: computeScore(inputs) };
}

const latest = (q: Q, ctx: Ctx, day: Day) =>
  q.query.dailyScores.findFirst({
    where: and(eq(dailyScores.userId, ctx.userId), eq(dailyScores.day, day)),
    orderBy: desc(dailyScores.revision),
  });

export const storedScore = (ctx: Ctx, day: Day) => latest(db, ctx, day);

/** Writes a revision if the day has something to record and the outcome differs from the last one. */
export async function storeScore(q: Q, ctx: Ctx, day: Day) {
  const inputs = await gatherInputs(q, ctx, day);
  const previous = await latest(q, ctx, day);
  if (previous && day < ctx.today) {
    // A correction fixes what happened, not the rules that applied then.
    const { weights, taskLimit, focusTargetMin } = previous.inputs;
    Object.assign(inputs, { weights, taskLimit, focusTargetMin });
  }
  const result = computeScore(inputs);
  if (!previous && result.kind === "partial") {
    // Habits alone are always "due". Without a single log or focus minute, the day was simply not used.
    const touched = inputs.focusMin > 0 || inputs.habits.some((h) => h.credit > 0) || (await hasHabitLog(q, ctx, day));
    if (!touched) return null;
  }
  if (previous && JSON.stringify(previous.inputs) === JSON.stringify(inputs)) return previous;
  const [row] = await q
    .insert(dailyScores)
    .values({
      userId: ctx.userId,
      day,
      revision: (previous?.revision ?? 0) + 1,
      kind: result.kind,
      score: result.score,
      algorithm: ALGORITHM,
      inputs,
      result,
    })
    .onConflictDoNothing()
    .returning();
  return row ?? (await latest(q, ctx, day));
}

const hasHabitLog = async (q: Q, ctx: Ctx, day: Day) =>
  !!(await q.query.habitLogs.findFirst({ where: and(eq(habitLogs.userId, ctx.userId), eq(habitLogs.day, day)) }));

/** Call after any change to `day`. Does nothing for a day that has no stored score yet. */
export async function rescore(q: Q, ctx: Ctx, day: Day) {
  if (await latest(q, ctx, day)) await storeScore(q, ctx, day);
  else if (day < ctx.today) await storeScore(q, ctx, day);
}

/**
 * Runs on the first visit of each day: stores a score for every day since the last
 * visit and brings repeating tasks up to date. No scheduled job is needed.
 */
export async function rollover(ctx: Ctx): Promise<void> {
  const yesterday = addDays(ctx.today, -1);
  if (ctx.settings.settledThrough >= yesterday) return;
  await db.transaction((tx) => asApp(tx, async () => {
    const fresh = await tx.query.settings.findFirst({ where: eq(settings.userId, ctx.userId) });
    if (!fresh || fresh.settledThrough >= yesterday) return; // another request got here first
    for (const day of range(addDays(fresh.settledThrough, 1), yesterday)) {
      const row = await tx.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, day)) });
      // Fix the rest flag now, so changing weekly rest days later cannot rewrite the past.
      const rest = isRest(ctx, day, row);
      if (rest && row?.rest == null) {
        await tx
          .insert(days)
          .values({ userId: ctx.userId, day, rest })
          .onConflictDoUpdate({ target: [days.userId, days.day], set: { rest } });
      }
      await storeScore(tx, ctx, day);
    }
    await materializeSeries(tx, ctx);
    await planScheduled(tx, ctx);
    await tx.update(settings).set({ settledThrough: yesterday }).where(eq(settings.userId, ctx.userId));
  }));
  ctx.settings.settledThrough = yesterday;
}

export type StoredScore = typeof dailyScores.$inferSelect;

/** Latest revision for each day in the range, oldest first. */
export async function scoresBetween(ctx: Ctx, from: Day, to: Day): Promise<StoredScore[]> {
  const rows = await db
    .select()
    .from(dailyScores)
    .where(and(eq(dailyScores.userId, ctx.userId), gte(dailyScores.day, from), lte(dailyScores.day, to)))
    .orderBy(asc(dailyScores.day), asc(dailyScores.revision));
  return [...new Map(rows.map((r) => [r.day, r])).values()];
}

export async function restDaysBetween(q: Q, ctx: Ctx, from: Day, to: Day): Promise<Set<Day>> {
  const rows = await q
    .select({ day: days.day })
    .from(days)
    .where(and(eq(days.userId, ctx.userId), eq(days.rest, true), gte(days.day, from), lte(days.day, to)));
  const set = new Set(rows.map((r) => r.day));
  if (to >= ctx.today) {
    const row = await q.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, ctx.today)) });
    if (isRest(ctx, ctx.today, row)) set.add(ctx.today);
  }
  return set;
}


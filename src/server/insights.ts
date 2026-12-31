import { and, asc, desc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, type Day, daysBetween, localDay, localMinutes, range, startOfWeek } from "@/domain/dates";
import {
  bestWindow,
  type DayState,
  estimateBias,
  followThrough,
  keptRate,
  typicalMinutes,
  weekAdvice,
} from "@/domain/insights";
import { dueCredit } from "@/domain/habits";
import { topThree } from "@/domain/scoring";
import type { Ctx } from "./context";
import { listGoals } from "./goals";
import { listHabits } from "./habits";
import { restDaysBetween, scoresBetween, type StoredScore } from "./score";

const { categories, distractions, focusSessions, planItems, tasks, weeklyReviews } = schema;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const average = (xs: number[]) => (xs.length ? Math.round(sum(xs) / xs.length) : null);
const scored = (rows: StoredScore[]) => rows.filter((r) => r.kind === "scored" && r.score !== null);

export async function dayStates(ctx: Ctx, from: Day): Promise<Map<Day, DayState>> {
  const [rows, rest, live] = await Promise.all([
    scoresBetween(ctx, from, addDays(ctx.today, -1)),
    restDaysBetween(db, ctx, from, ctx.today),
    db.$count(
      planItems,
      and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today), eq(planItems.outcome, "done"), isNotNull(planItems.topRank)),
    ),
  ]);
  const map = new Map<Day, DayState>();
  for (const r of rows) if (r.kind === "scored") map.set(r.day, topThree(r.inputs.plan).some((t) => t.done) ? "kept" : "missed");
  for (const day of rest) map.set(day, "rest");
  if (live > 0) map.set(ctx.today, "kept");
  return map;
}

export const getStreak = async (ctx: Ctx) => followThrough(await dayStates(ctx, addDays(ctx.today, -400)), ctx.today);

/** Usual minutes of planned work finished per day, from the last 14 planned days. */
export async function getTypicalMinutes(ctx: Ctx): Promise<number | null> {
  const rows = scored(await scoresBetween(ctx, addDays(ctx.today, -60), addDays(ctx.today, -1))).slice(-14);
  return typicalMinutes(rows.map((r) => sum(r.inputs.plan.filter((p) => p.done).map((p) => p.actualMin ?? p.estimateMin ?? 0))).filter((m) => m > 0));
}

export async function getKeptRate(ctx: Ctx) {
  const from = addDays(ctx.today, -30);
  const yesterday = addDays(ctx.today, -1);
  const [rows, rest, habits, started] = await Promise.all([
    scoresBetween(ctx, from, yesterday),
    restDaysBetween(db, ctx, from, yesterday),
    listHabits(ctx),
    Promise.resolve(localDay(ctx.settings.createdAt, ctx.settings.timezone, ctx.settings.dayStartHour)),
  ]);
  const planned = rows.filter((r) => r.kind === "scored");
  const tops = planned.flatMap((r) => topThree(r.inputs.plan));
  const daysUsed = Math.max(0, Math.min(30, daysBetween(started, ctx.today)));
  const parts = {
    tops: { kept: tops.filter((t) => t.done).length, made: tops.length },
    habits: { kept: sum(habits.map((h) => h.summary.last30.kept)), made: sum(habits.map((h) => h.summary.last30.due)) },
    plans: { kept: planned.length, made: Math.max(planned.length, daysUsed - [...rest].filter((d) => d >= started).length) },
  };
  return { ...keptRate(parts, daysUsed), parts };
}

export interface Filters {
  from: Day;
  to: Day;
  category?: string;
  importance?: number;
  habit?: string;
  goal?: string;
}

/** Each habit's credit on every day it was due, leaving out rest and reserve days. */
async function habitRates(ctx: Ctx, f: Filters) {
  const [all, rest] = await Promise.all([
    Promise.all([listHabits(ctx), listHabits(ctx, { archived: true })]).then(([a, b]) => [...a, ...b]),
    restDaysBetween(db, ctx, f.from, f.to),
  ]);
  const { timezone, dayStartHour, weekStartsOn } = ctx.settings;
  const days = range(f.from, f.to < ctx.today ? f.to : ctx.today).filter((d) => !rest.has(d));
  return all
    .filter(({ habit: h }) => (!f.habit || h.id === f.habit) && (!f.goal || h.goalId === f.goal) && (!f.category || h.categoryId === f.category))
    .map(({ habit, logs }) => {
      const end = habit.archivedAt ? localDay(habit.archivedAt, timezone, dayStartHour) : null;
      const credits = days.flatMap((day) => {
        if (end && day >= end) return [];
        const credit = dueCredit(habit, logs, day, weekStartsOn);
        return credit === null || (day === ctx.today && credit === 0) ? [] : [{ day, credit }];
      });
      return { id: habit.id, title: habit.title, credits, due: credits.length, kept: sum(credits.map((c) => c.credit)) };
    })
    .filter((h) => h.due > 0)
    .sort((a, b) => b.kept / b.due - a.kept / a.due);
}

export async function getAnalytics(ctx: Ctx, f: Filters) {
  const { userId } = ctx;
  const taskWhere = and(
    f.category ? eq(tasks.categoryId, f.category) : undefined,
    f.importance ? eq(tasks.importance, f.importance) : undefined,
    f.goal ? eq(tasks.goalId, f.goal) : undefined,
  );
  const taskFiltered = !!(f.category || f.importance || f.goal);
  const [scores, plan, focus, done, deadlines, wasted] = await Promise.all([
    scoresBetween(ctx, f.from, f.to),
    db
      .select({
        day: planItems.day,
        planned: sql<number>`sum(${planItems.late} = 0)`,
        done: sql<number>`sum(${planItems.late} = 0 and ${planItems.outcome} = 'done')`,
        extra: sql<number>`sum(${planItems.late} = 1 and ${planItems.outcome} = 'done')`,
      })
      .from(planItems)
      .leftJoin(tasks, eq(tasks.id, planItems.taskId))
      .where(and(eq(planItems.userId, userId), gte(planItems.day, f.from), lte(planItems.day, f.to), taskWhere))
      .groupBy(planItems.day)
      .orderBy(asc(planItems.day)),
    db
      .select({ day: focusSessions.day, minutes: sql<number>`sum(${focusSessions.minutes})` })
      .from(focusSessions)
      .leftJoin(tasks, eq(tasks.id, focusSessions.taskId))
      .where(
        and(eq(focusSessions.userId, userId), gte(focusSessions.day, f.from), lte(focusSessions.day, f.to), taskWhere),
      )
      .groupBy(focusSessions.day)
      .orderBy(asc(focusSessions.day)),
    db
      .select({
        category: sql<string>`coalesce(${categories.name}, 'No category')`,
        count: sql<number>`count(*)`,
        minutes: sql<number>`coalesce(sum(coalesce(${tasks.actualMin}, ${tasks.estimateMin}, 0)), 0)`,
      })
      .from(tasks)
      .leftJoin(categories, eq(categories.id, tasks.categoryId))
      .where(
        and(eq(tasks.userId, userId), eq(tasks.status, "done"), gte(tasks.completedDay, f.from), lte(tasks.completedDay, f.to), taskWhere),
      )
      .groupBy(tasks.categoryId)
      .orderBy(desc(sql`count(*)`)),
    db
      .select({
        met: sql<number>`coalesce(sum(${tasks.status} = 'done' and ${tasks.completedDay} <= ${tasks.dueDate}), 0)`,
        missed: sql<number>`coalesce(sum((${tasks.status} = 'done' and ${tasks.completedDay} > ${tasks.dueDate}) or ${tasks.status} = 'missed' or (${tasks.status} = 'open' and ${tasks.dueDate} < ${ctx.today})), 0)`,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), gte(tasks.dueDate, f.from), lte(tasks.dueDate, f.to), taskWhere)),
    db
      .select({ label: distractions.label, minutes: sql<number>`sum(${distractions.minutes})`, count: sql<number>`count(*)` })
      .from(distractions)
      .where(and(eq(distractions.userId, userId), gte(distractions.day, f.from), lte(distractions.day, f.to)))
      .groupBy(distractions.label)
      .orderBy(desc(sql`count(*)`))
      .limit(5),
  ]);
  const good = scored(scores);
  const habits = await habitRates(ctx, f);
  return {
    habits,
    scores,
    average: average(good.map((r) => r.score!)),
    scoredDays: good.length,
    plan,
    planned: sum(plan.map((p) => p.planned)),
    done: sum(plan.map((p) => p.done)),
    focus,
    focusMin: sum(focus.map((x) => x.minutes)),
    categories: [...done].sort((a, b) => b.minutes - a.minutes || b.count - a.count),
    deadlines: deadlines[0],
    wasted,
    taskFiltered,
  };
}

/** Things that need months or repetition to show. Each states how much data it rests on. */
export async function getPatterns(ctx: Ctx) {
  const since = addDays(ctx.today, -90);
  const [samples, sessions, postponed, debt] = await Promise.all([
    db
      .select({
        category: sql<string>`coalesce(${categories.name}, 'No category')`,
        estimate: planItems.estimateMin,
        actual: planItems.actualMin,
      })
      .from(planItems)
      .leftJoin(categories, eq(categories.id, planItems.categoryId))
      .where(
        and(
          eq(planItems.userId, ctx.userId),
          eq(planItems.outcome, "done"),
          gte(planItems.day, since),
          isNotNull(planItems.estimateMin),
          isNotNull(planItems.actualMin),
        ),
      ),
    db
      .select({ startedAt: focusSessions.startedAt, minutes: focusSessions.minutes })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, ctx.userId), eq(focusSessions.manual, false), gte(focusSessions.day, since), gte(focusSessions.minutes, 1))),
    db
      .select({ id: tasks.id, title: tasks.title, count: tasks.postponeCount, energy: tasks.energy, estimateMin: tasks.estimateMin, category: categories.name })
      .from(tasks)
      .leftJoin(categories, eq(categories.id, tasks.categoryId))
      .where(and(eq(tasks.userId, ctx.userId), eq(tasks.status, "open"), gte(tasks.postponeCount, 2)))
      .orderBy(desc(tasks.postponeCount))
      .limit(8),
    db
      .select({
        count: sql<number>`count(*)`,
        minutes: sql<number>`coalesce(sum(${tasks.estimateMin}), 0)`,
        oldest: sql<string | null>`min((select min(${planItems.day}) from ${planItems} where ${planItems.taskId} = ${tasks.id}))`,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, ctx.userId), eq(tasks.status, "open"), gte(tasks.postponeCount, 1))),
  ]);
  const byCategory = await db
    .select({ category: sql<string>`coalesce(${categories.name}, 'No category')`, moves: sql<number>`count(*)` })
    .from(planItems)
    .leftJoin(categories, eq(categories.id, planItems.categoryId))
    .where(and(eq(planItems.userId, ctx.userId), eq(planItems.outcome, "moved"), gte(planItems.day, since)))
    .groupBy(planItems.categoryId)
    .orderBy(desc(sql`count(*)`))
    .limit(5);
  return {
    bias: estimateBias(samples.map((s) => ({ category: s.category, estimate: s.estimate!, actual: s.actual! }))),
    window: bestWindow(sessions.map((s) => ({ startMin: localMinutes(s.startedAt, ctx.settings.timezone), minutes: s.minutes }))),
    sessions: sessions.length,
    postponed,
    postponedByCategory: byCategory,
    debt: debt[0],
  };
}

export async function getRecords(ctx: Ctx) {
  const [scores, habits, [focus], [busiest]] = await Promise.all([
    scoresBetween(ctx, "0000-01-01", ctx.today),
    listHabits(ctx),
    db
      .select({ day: focusSessions.day, minutes: sql<number>`sum(${focusSessions.minutes})` })
      .from(focusSessions)
      .where(eq(focusSessions.userId, ctx.userId))
      .groupBy(focusSessions.day)
      .orderBy(desc(sql`sum(${focusSessions.minutes})`))
      .limit(1),
    db
      .select({ day: tasks.completedDay, count: sql<number>`count(*)` })
      .from(tasks)
      .where(and(eq(tasks.userId, ctx.userId), eq(tasks.status, "done"), gte(tasks.importance, 2)))
      .groupBy(tasks.completedDay)
      .orderBy(desc(sql`count(*)`))
      .limit(1),
  ]);
  const good = scored(scores);
  const best = good.reduce<StoredScore | null>((a, b) => (!a || b.score! > a.score! ? b : a), null);
  const weeks = [...Map.groupBy(good, (r) => startOfWeek(r.day, ctx.settings.weekStartsOn))]
    .filter(([, rows]) => rows.length >= 4)
    .map(([week, rows]) => ({ week, average: average(rows.map((r) => r.score!))! }))
    .sort((a, b) => b.average - a.average);
  const streak = habits
    .filter((h) => h.summary.bestStreak > 0)
    .sort((a, b) => b.summary.bestStreak * (b.summary.streakUnit === "week" ? 7 : 1) - a.summary.bestStreak * (a.summary.streakUnit === "week" ? 7 : 1))[0];
  return {
    best: best && { day: best.day, score: best.score! },
    week: weeks[0] ?? null,
    streak: streak ? { title: streak.habit.title, length: streak.summary.bestStreak, unit: streak.summary.streakUnit } : null,
    focus: focus?.minutes ? focus : null,
    tasks: busiest?.count ? { day: busiest.day!, count: busiest.count } : null,
  };
}

export async function getWeek(ctx: Ctx, weekStart: Day) {
  const end = addDays(weekStart, 6);
  const prev = addDays(weekStart, -7);
  const ended = end < ctx.today;
  // A running week is compared with the same number of days, not with a full week.
  const last = ended ? end : addDays(ctx.today, -1);
  const prevLast = addDays(last, -7);
  const [now, before, habits, goals, items, note] = await Promise.all([
    getAnalytics(ctx, { from: weekStart, to: end }),
    getAnalytics(ctx, { from: prev, to: prevLast }),
    listHabits(ctx),
    listGoals(ctx),
    db
      .select()
      .from(planItems)
      .where(and(eq(planItems.userId, ctx.userId), gte(planItems.day, weekStart), lte(planItems.day, end))),
    db.query.weeklyReviews.findFirst({
      where: and(eq(weeklyReviews.userId, ctx.userId), eq(weeklyReviews.weekStart, weekStart)),
    }),
  ]);
  const good = scored(now.scores);
  const tops = good.flatMap((r) => topThree(r.inputs.plan));
  const keptIn = (h: (typeof habits)[number], from: Day, to: Day) =>
    h.logs.filter((l) => l.day >= from && l.day <= to && l.state === "done").length;
  const change = habits
    .filter((h) => h.habit.startDate <= prev)
    .map((h) => ({ title: h.habit.title, now: keptIn(h, weekStart, last), before: keptIn(h, prev, prevLast) }));
  const planned = items.filter((i) => !i.late && i.day <= last);
  const minutes = (rows: typeof items) => sum(rows.map((i) => i.estimateMin ?? 0));
  const neglected = goals
    .filter((g) => g.goal.status === "active" && localDay(g.goal.createdAt, ctx.settings.timezone, ctx.settings.dayStartHour) <= addDays(last, -14))
    .filter((g) => !g.lastTouched || g.lastTouched < addDays(last, -14))
    .map((g) => g.goal.title);
  const postponed = [...Map.groupBy(items.filter((i) => i.outcome === "moved"), (i) => i.taskId ?? i.id).values()]
    .filter((rows) => rows.length >= 2)
    .map((rows) => rows[0].title);
  const improved = change.filter((c) => c.now > c.before).sort((a, b) => b.now - b.before - (a.now - a.before));
  const slipped = change.filter((c) => c.now < c.before).sort((a, b) => a.now - a.before - (b.now - b.before));
  const rest = await restDaysBetween(db, ctx, weekStart, end);
  const openDays = last < weekStart ? 0 : range(weekStart, last).filter((d) => !rest.has(d)).length;

  return {
    weekStart,
    end,
    ended,
    now,
    before,
    best: good.reduce<StoredScore | null>((a, b) => (!a || b.score! > a.score! ? b : a), null),
    worst: good.length > 1 ? good.reduce((a, b) => (b.score! < a.score! ? b : a)) : null,
    tops: keptTops(good),
    topsBefore: keptTops(scored(before.scores)),
    plannedMin: minutes(planned),
    doneMin: minutes(planned.filter((i) => i.outcome === "done")),
    improved,
    slipped,
    neglected,
    postponed,
    note: note ?? null,
    advice: good.length
      ? weekAdvice({
          openDays,
          plannedDays: good.length,
          plannedMin: minutes(planned),
          doneMin: minutes(planned.filter((i) => i.outcome === "done")),
          topKept: tops.length ? tops.filter((t) => t.done).length / tops.length : null,
          focusMin: now.focusMin,
          focusTargetMin: ctx.settings.focusTargetMin * openDays,
          neglected,
          slipping: slipped.filter((s) => s.before - s.now >= 2).map((s) => s.title),
          postponed,
        })
      : [],
  };
}

const keptTops = (rows: StoredScore[]) => {
  const tops = rows.flatMap((r) => topThree(r.inputs.plan));
  return { kept: tops.filter((t) => t.done).length, made: tops.length };
};

export async function saveWeekNote(ctx: Ctx, weekStart: Day, note: { reflection: string; nextFocus: string }) {
  await db
    .insert(weeklyReviews)
    .values({ userId: ctx.userId, weekStart, ...note, updatedAt: ctx.now })
    .onConflictDoUpdate({ target: [weeklyReviews.userId, weeklyReviews.weekStart], set: { ...note, updatedAt: ctx.now } });
}


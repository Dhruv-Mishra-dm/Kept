import { and, asc, eq, isNotNull, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, type Day, range, startOfWeek } from "@/domain/dates";
import { worth } from "@/domain/scoring";
import type { Ctx } from "./context";
import { listHabits } from "./habits";
import { average, getKeptRate, getStreak, getTypicalMinutes } from "./insights";
import { listMetrics } from "./journal";
import { getLeftovers, getPlan, getSuggestions } from "./plan";
import { liveScore, restDaysBetween, scoresBetween, storedScore } from "./score";

const { categories, tasks } = schema;

export type TodayData = Awaited<ReturnType<typeof getToday>>;
export type PlanItemView = TodayData["items"][number];

export async function getToday(ctx: Ctx, day: Day) {
  const isToday = day === ctx.today;
  const weekStart = startOfWeek(ctx.today, ctx.settings.weekStartsOn);
  const [plan, live, left, suggestions, habits, dated, scores, rest, streak, kept, typical, metrics] = await Promise.all([
    getPlan(ctx, day),
    liveScore(ctx, day),
    isToday ? getLeftovers(ctx) : [],
    isToday ? getSuggestions(ctx) : [],
    listHabits(ctx, { day }),
    db
      .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate, importance: tasks.importance, category: categories })
      .from(tasks)
      .leftJoin(categories, eq(categories.id, tasks.categoryId))
      .where(
        and(eq(tasks.userId, ctx.userId), eq(tasks.status, "open"), isNotNull(tasks.dueDate), lte(tasks.dueDate, addDays(ctx.today, 14))),
      )
      .orderBy(asc(tasks.dueDate), asc(tasks.startMin)),
    scoresBetween(ctx, addDays(weekStart, -7), ctx.today),
    restDaysBetween(db, ctx, weekStart, ctx.today),
    getStreak(ctx),
    getKeptRate(ctx),
    getTypicalMinutes(ctx),
    listMetrics(ctx, addDays(day, -30)),
  ]);

  // A stored day is shown exactly as it was stored.
  const stored = isToday ? undefined : await storedScore(ctx, day);
  const { inputs, result } = stored ?? live;
  const byDay = new Map(scores.map((s) => [s.day, s]));
  const averageOf = (days: Day[]) =>
    average(days.flatMap((d) => { const s = byDay.get(d); return s?.kind === "scored" && s.score !== null ? [s.score] : []; }));
  const thisWeek = range(weekStart, addDays(weekStart, 6));

  const touched = plan.items.some((r) => r.item.outcome === "done") || habits.some((h) => (h.credit ?? 0) > 0) || inputs.focusMin > 0;

  return {
    day,
    isToday,
    /** Before anything has happened a score of 0 would only be noise. */
    started: !isToday || plan.committed || plan.closed || touched,
    rest: plan.rest,
    committed: plan.committed,
    closed: plan.closed,
    review: plan.row ?? null,
    result,
    items: plan.items.map(({ item, task, category, steps, stepsDone }) => ({
      id: item.id,
      taskId: item.taskId,
      title: (!plan.committed && task?.title) || item.title,
      importance: (!plan.committed && task?.importance) || item.importance,
      estimateMin: plan.committed || !task ? item.estimateMin : task.estimateMin,
      actualMin: item.actualMin,
      topRank: item.topRank,
      startMin: item.startMin,
      late: item.late,
      outcome: item.outcome,
      dueDate: task?.dueDate ?? null,
      repeats: !!task?.seriesId,
      category: category && { name: category.name, color: category.color },
      steps,
      stepsDone,
      worth: worth(inputs, item.id),
    })),
    leftovers: left.map(({ item, task }) => ({ id: item.id, taskId: task.id, title: task.title, day: item.day, moves: task.postponeCount })),
    suggestions: suggestions.map(({ task, category }) => ({
      id: task.id,
      title: task.title,
      importance: task.importance,
      estimateMin: task.estimateMin,
      dueDate: task.dueDate,
      category: category && { name: category.name, color: category.color },
    })),
    habits: habits.filter((h) => h.credit !== null || h.log || (h.habit.schedule === "weekly" && inDates(h.habit, day))),
    /** The next dates that are not already on the plan above. */
    comingUp: dated.filter((t) => !plan.items.some((r) => r.item.taskId === t.id)).slice(0, 5),
    week: {
      days: thisWeek.map((d) => ({
        day: d,
        score: d === ctx.today && !plan.closed && isToday ? (plan.committed || touched ? result.score : null) : (byDay.get(d)?.score ?? null),
        live: d === ctx.today && !byDay.has(d),
        rest: rest.has(d),
      })),
      average: averageOf(thisWeek),
      lastAverage: averageOf(range(addDays(weekStart, -7), addDays(weekStart, -1))),
    },
    streak,
    kept,
    typical,
    metrics: metrics.map(({ metric, logs }) => ({
      id: metric.id,
      name: metric.name,
      unit: metric.unit,
      value: logs.find((l) => l.day === day)?.value ?? null,
      last: logs.filter((l) => l.day < day).at(-1)?.value ?? null,
    })),
  };
}

const inDates = (h: { startDate: Day; endDate: Day | null }, day: Day) => day >= h.startDate && (!h.endDate || day <= h.endDate);

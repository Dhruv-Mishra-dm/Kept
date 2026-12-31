import { and, asc, eq, gte, inArray, isNull, lte, max } from "drizzle-orm";
import { db, schema } from "@/db";
import { type Day } from "@/domain/dates";
import { occurrences } from "@/domain/recurrence";
import type { Ctx } from "./context";

const { categories, planItems, series, tasks } = schema;

export interface CalendarEntry {
  id: string;
  day: Day;
  title: string;
  startMin: number | null;
  done: boolean;
  repeats: boolean;
  /** A later date of a repeat. It becomes a task of its own when that day comes. */
  ahead: boolean;
  color: number | null;
}

/** Everything with a date in the range, in order of time. */
export async function getCalendar(ctx: Ctx, from: Day, to: Day): Promise<CalendarEntry[]> {
  const pick = { id: tasks.id, title: tasks.title, startMin: tasks.startMin, status: tasks.status, seriesId: tasks.seriesId, color: categories.color };
  const newest = db
    .select({ seriesId: tasks.seriesId, date: max(tasks.occurrenceDate).as("date") })
    .from(tasks)
    .where(eq(tasks.userId, ctx.userId))
    .groupBy(tasks.seriesId)
    .as("newest");
  const [dated, planned, repeats] = await Promise.all([
    db
      .select({ ...pick, day: tasks.dueDate })
      .from(tasks)
      .leftJoin(categories, eq(categories.id, tasks.categoryId))
      .where(and(eq(tasks.userId, ctx.userId), inArray(tasks.status, ["open", "done"]), gte(tasks.dueDate, from), lte(tasks.dueDate, to)))
      .orderBy(asc(tasks.createdAt)),
    // Put on a later day by hand, whatever date the task itself has.
    db
      .select({ ...pick, day: planItems.day })
      .from(planItems)
      .innerJoin(tasks, eq(tasks.id, planItems.taskId))
      .leftJoin(categories, eq(categories.id, tasks.categoryId))
      .where(
        and(
          eq(planItems.userId, ctx.userId), eq(planItems.outcome, "open"), eq(tasks.status, "open"),
          gte(planItems.day, from > ctx.today ? from : ctx.today), lte(planItems.day, to),
        ),
      ),
    db
      .select({ ...pick, rule: series.rule, start: series.startDate, last: newest.date })
      .from(series)
      .innerJoin(newest, eq(newest.seriesId, series.id))
      .innerJoin(tasks, and(eq(tasks.seriesId, series.id), eq(tasks.occurrenceDate, newest.date)))
      .leftJoin(categories, eq(categories.id, tasks.categoryId))
      .where(and(eq(series.userId, ctx.userId), isNull(series.endedAt))),
  ]);
  const view = (t: (typeof dated)[number] | (typeof planned)[number] | (typeof repeats)[number], day: Day, ahead = false): CalendarEntry => ({
    id: t.id, day, title: t.title, startMin: t.startMin, done: !ahead && t.status === "done", repeats: !!t.seriesId, ahead, color: t.color,
  });
  const entries = new Map<string, CalendarEntry>();
  for (const t of dated) entries.set(`${t.day}:${t.id}`, view(t, t.day!));
  for (const t of planned) if (!entries.has(`${t.day}:${t.id}`)) entries.set(`${t.day}:${t.id}`, view(t, t.day));
  for (const r of repeats) {
    for (const day of occurrences(r.rule, r.start, from, to)) {
      if (day > r.last! && day > ctx.today) entries.set(`${day}:${r.id}`, view(r, day, true));
    }
  }
  return [...entries.values()].sort((a, b) => a.day.localeCompare(b.day) || (a.startMin ?? 1440) - (b.startMin ?? 1440));
}

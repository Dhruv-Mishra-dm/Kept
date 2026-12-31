import { and, asc, desc, eq, gte, isNotNull, isNull, like, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, type Day, startOfWeek } from "@/domain/dates";
import { CLOSE_XP, WEEK_XP } from "@/domain/xp";
import { assertEditable, type Ctx, UserError } from "./context";
import { assertOwned } from "./owned";
import { storeScore } from "./score";
import { award } from "./xp";

const { days, metricLogs, metrics } = schema;

export interface Review {
  day: Day;
  mood?: number | null;
  energy?: number | null;
  moment?: string;
  wentWell?: string;
  gotInWay?: string;
  lesson?: string;
}

/** Saves the review. With `close`, also stores the day's score and pays the closing XP once. */
export async function saveReview(ctx: Ctx, { day, ...review }: Review, close: boolean) {
  assertEditable(ctx, day);
  await db.transaction(async (tx) => {
    const set = { ...review, ...(close && { closedAt: ctx.now }) };
    await tx
      .insert(days)
      .values({ userId: ctx.userId, day, ...set })
      .onConflictDoUpdate({ target: [days.userId, days.day], set });
    if (!close) return;
    await storeScore(tx, ctx, day);
    await award(tx, ctx, { key: `close:${day}`, kind: "close", day, amount: CLOSE_XP, label: "Closed the day" });
    const week = startOfWeek(day, ctx.settings.weekStartsOn);
    const closed = await tx.$count(
      days,
      and(eq(days.userId, ctx.userId), gte(days.day, week), lte(days.day, addDays(week, 6)), isNotNull(days.closedAt)),
    );
    if (closed >= 5) {
      await award(tx, ctx, { key: `week:${week}`, kind: "week", day, amount: WEEK_XP, label: "Closed five days this week" });
    }
  });
}

export const getDay = (ctx: Ctx, day: Day) =>
  db.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, day)) });

export const daysIn = (ctx: Ctx, from: Day, to: Day) =>
  db.select().from(days).where(and(eq(days.userId, ctx.userId), gte(days.day, from), lte(days.day, to)));

export const listJournal = (ctx: Ctx, q: string, limit = 100) => {
  const term = `%${q.replace(/[%_]/g, "")}%`;
  return db
    .select()
    .from(days)
    .where(
      and(eq(days.userId, ctx.userId), or(...[days.moment, days.wentWell, days.gotInWay, days.lesson].map((c) => like(c, term)))),
    )
    .orderBy(desc(days.day))
    .limit(limit);
};

export async function listMetrics(ctx: Ctx, from: Day) {
  const [rows, logs] = await Promise.all([
    db.select().from(metrics).where(and(eq(metrics.userId, ctx.userId), isNull(metrics.archivedAt))).orderBy(asc(metrics.sort)),
    db
      .select()
      .from(metricLogs)
      .where(and(eq(metricLogs.userId, ctx.userId), gte(metricLogs.day, from)))
      .orderBy(asc(metricLogs.day)),
  ]);
  return rows.map((metric) => ({ metric, logs: logs.filter((l) => l.metricId === metric.id) }));
}

export async function logMetric(ctx: Ctx, metricId: string, day: Day, value: number | null) {
  if (day > ctx.today) throw new UserError("That day hasn't happened yet.");
  await assertOwned(db, ctx, { metric: metricId });
  if (value === null) {
    await db.delete(metricLogs).where(and(eq(metricLogs.metricId, metricId), eq(metricLogs.day, day)));
  } else {
    await db
      .insert(metricLogs)
      .values({ userId: ctx.userId, metricId, day, value })
      .onConflictDoUpdate({ target: [metricLogs.metricId, metricLogs.day], set: { value } });
  }
}

export async function addMetric(ctx: Ctx, name: string, unit: string) {
  const sort = await db.$count(metrics, eq(metrics.userId, ctx.userId));
  // Adding a name that was removed earlier brings its history back.
  await db
    .insert(metrics)
    .values({ userId: ctx.userId, name, unit, sort })
    .onConflictDoUpdate({ target: [metrics.userId, metrics.name], set: { archivedAt: null, unit: sql`excluded.unit` } });
}
export const removeMetric = (ctx: Ctx, id: string) =>
  db.update(metrics).set({ archivedAt: ctx.now }).where(and(eq(metrics.id, id), eq(metrics.userId, ctx.userId)));

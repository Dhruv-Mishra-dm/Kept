import { and, eq, isNull, like, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import type { Day } from "@/domain/dates";
import { focusXp, habitXp, levelFor, taskXp } from "@/domain/xp";
import type { Ctx } from "./context";

const { xpEvents } = schema;
type Kind = (typeof xpEvents.$inferInsert)["kind"];

/**
 * Pays once per `key`, for ever. If the deed was undone and redone, the original
 * award comes back at its original value.
 */
export async function award(tx: Tx, ctx: Ctx, e: { key: string; kind: Kind; day: Day; amount: number; label: string }) {
  await tx
    .insert(xpEvents)
    .values({ userId: ctx.userId, ...e })
    .onConflictDoUpdate({ target: [xpEvents.userId, xpEvents.key], set: { revokedAt: null } });
}

export async function revoke(tx: Tx, ctx: Ctx, key: string) {
  await tx
    .update(xpEvents)
    .set({ revokedAt: ctx.now })
    .where(and(eq(xpEvents.userId, ctx.userId), eq(xpEvents.key, key), isNull(xpEvents.revokedAt)));
}

export async function awardTask(
  tx: Tx,
  ctx: Ctx,
  day: Day,
  task: { id: string; title: string; importance: number; difficulty: number; top: boolean },
) {
  // Revoked awards count too. Otherwise undo and redo could slip past the daily limit.
  const today = await tx
    .select({ amount: xpEvents.amount, key: xpEvents.key })
    .from(xpEvents)
    .where(and(eq(xpEvents.userId, ctx.userId), eq(xpEvents.kind, "task"), eq(xpEvents.day, day)));
  const amount = taskXp({
    ...task,
    earnedToday: today.reduce((s, e) => s + e.amount, 0),
    lowToday: today.filter((e) => e.key.startsWith("task:low:")).length,
  });
  await award(tx, ctx, { key: taskKey(task), kind: "task", day, amount, label: task.title });
}
export const revokeTask = async (tx: Tx, ctx: Ctx, id: string) => {
  await revoke(tx, ctx, `task:${id}`);
  await revoke(tx, ctx, `task:low:${id}`);
};
const taskKey = (t: { id: string; importance: number }) => (t.importance === 1 ? `task:low:${t.id}` : `task:${t.id}`);

export const awardHabit = (tx: Tx, ctx: Ctx, day: Day, habit: { id: string; title: string; difficulty: number }) =>
  award(tx, ctx, {
    key: `habit:${habit.id}:${day}`,
    kind: "habit",
    day,
    amount: habitXp(habit.difficulty),
    label: habit.title,
  });

export async function awardFocus(tx: Tx, ctx: Ctx, s: { id: string; day: Day; minutes: number; earlier: number }) {
  const amount = focusXp(s.minutes, s.earlier, ctx.settings.focusTargetMin);
  if (amount > 0) {
    await award(tx, ctx, { key: `focus:${s.id}`, kind: "focus", day: s.day, amount, label: `${s.minutes} min focus` });
  }
}

export async function getLevel(ctx: Ctx) {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${xpEvents.amount}), 0)` })
    .from(xpEvents)
    .where(and(eq(xpEvents.userId, ctx.userId), isNull(xpEvents.revokedAt)));
  return levelFor(row.total);
}

export const recentXp = (ctx: Ctx, limit = 12) =>
  db.query.xpEvents.findMany({
    where: and(eq(xpEvents.userId, ctx.userId), isNull(xpEvents.revokedAt), sql`${xpEvents.amount} > 0`),
    orderBy: (t, { desc }) => desc(t.createdAt),
    limit,
  });

export const xpKeyCount = async (ctx: Ctx, prefix: string) =>
  db.$count(xpEvents, and(eq(xpEvents.userId, ctx.userId), like(xpEvents.key, `${prefix}%`), isNull(xpEvents.revokedAt)));

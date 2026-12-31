import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import type { Day } from "@/domain/dates";
import { assertEditable, type Ctx, UserError } from "./context";
import { assertOwned } from "./owned";
import { rescore } from "./score";
import { awardFocus, revoke } from "./xp";

const { distractions, focusSessions, tasks } = schema;
export type Session = typeof focusSessions.$inferSelect;

export const getRunning = (ctx: Ctx) =>
  db.query.focusSessions.findFirst({ where: and(eq(focusSessions.userId, ctx.userId), isNull(focusSessions.endedAt)) });

/** The server holds the clock, so closing the tab or switching device loses nothing. */
export async function startSession(ctx: Ctx, input: { taskId?: string | null; plannedMin: number }) {
  await db.transaction(async (tx) => {
    await assertOwned(tx, ctx, { task: input.taskId });
    const [row] = await tx
      .insert(focusSessions)
      .values({ userId: ctx.userId, taskId: input.taskId, plannedMin: input.plannedMin, day: ctx.today, startedAt: ctx.now })
      .onConflictDoNothing()
      .returning();
    if (!row) throw new UserError("A session is already running. Finish it first.");
  });
}

async function running(tx: Tx, ctx: Ctx): Promise<Session> {
  const s = await tx.query.focusSessions.findFirst({
    where: and(eq(focusSessions.userId, ctx.userId), isNull(focusSessions.endedAt)),
  });
  if (!s) throw new UserError("That session has already ended.");
  return s;
}

export async function setPaused(ctx: Ctx, paused: boolean) {
  await db.transaction(async (tx) => {
    const s = await running(tx, ctx);
    if (!!s.pausedAt === paused) return;
    await tx
      .update(focusSessions)
      .set(
        paused
          ? { pausedAt: ctx.now }
          : { pausedAt: null, pausedMs: s.pausedMs + (ctx.now.getTime() - s.pausedAt!.getTime()) },
      )
      .where(eq(focusSessions.id, s.id));
  });
}

export function elapsedMs(s: Pick<Session, "startedAt" | "pausedMs" | "pausedAt">, now: Date): number {
  return Math.max(0, (s.pausedAt ?? now).getTime() - s.startedAt.getTime() - s.pausedMs);
}

/** A forgotten timer must not become a 14-hour record, so time stops at the planned length plus this. */
const OVERRUN_MIN = 15;

export async function finishSession(ctx: Ctx, input: { accomplished: string }) {
  return db.transaction(async (tx) => {
    const s = await running(tx, ctx);
    const minutes = Math.min(Math.round(elapsedMs(s, ctx.now) / 60_000), s.plannedMin + OVERRUN_MIN);
    if (minutes < 1) {
      await tx.delete(focusSessions).where(eq(focusSessions.id, s.id));
      return { minutes: 0 };
    }
    const earlier = await minutesOn(tx, ctx, s.day);
    await tx
      .update(focusSessions)
      .set({ endedAt: ctx.now, pausedAt: null, minutes, accomplished: input.accomplished })
      .where(eq(focusSessions.id, s.id));
    await awardFocus(tx, ctx, { id: s.id, day: s.day, minutes, earlier });
    await rescore(tx, ctx, s.day);
    return { minutes };
  });
}

export async function discardSession(ctx: Ctx) {
  await db
    .delete(focusSessions)
    .where(and(eq(focusSessions.userId, ctx.userId), isNull(focusSessions.endedAt)));
}

const minutesOn = async (tx: Tx, ctx: Ctx, day: Day) => {
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${focusSessions.minutes}), 0)` })
    .from(focusSessions)
    .where(and(eq(focusSessions.userId, ctx.userId), eq(focusSessions.day, day)));
  return row.total;
};

export async function logSession(
  ctx: Ctx,
  input: { day: Day; minutes: number; taskId?: string | null; accomplished: string },
) {
  assertEditable(ctx, input.day);
  await db.transaction(async (tx) => {
    await assertOwned(tx, ctx, { task: input.taskId });
    const earlier = await minutesOn(tx, ctx, input.day);
    if (earlier + input.minutes > 1440) throw new UserError("That adds up to more than a day.");
    const [s] = await tx
      .insert(focusSessions)
      .values({ ...input, userId: ctx.userId, plannedMin: input.minutes, startedAt: ctx.now, endedAt: ctx.now, manual: true })
      .returning();
    await awardFocus(tx, ctx, { id: s.id, day: s.day, minutes: s.minutes, earlier });
    await rescore(tx, ctx, s.day);
  });
}

export async function deleteSession(ctx: Ctx, id: string) {
  await db.transaction(async (tx) => {
    const s = await tx.query.focusSessions.findFirst({
      where: and(eq(focusSessions.id, id), eq(focusSessions.userId, ctx.userId)),
    });
    if (!s) return;
    assertEditable(ctx, s.day);
    await tx.delete(focusSessions).where(eq(focusSessions.id, id));
    await revoke(tx, ctx, `focus:${id}`);
    await rescore(tx, ctx, s.day);
  });
}

export async function logDistraction(ctx: Ctx, input: { label: string; minutes: number }) {
  const s = await getRunning(ctx);
  await db.insert(distractions).values({ ...input, userId: ctx.userId, sessionId: s?.id, day: ctx.today });
}
export const deleteDistraction = (ctx: Ctx, id: string) =>
  db.delete(distractions).where(and(eq(distractions.id, id), eq(distractions.userId, ctx.userId)));

export const listSessions = (ctx: Ctx, limit = 30) =>
  db
    .select({ session: focusSessions, taskTitle: tasks.title })
    .from(focusSessions)
    .leftJoin(tasks, eq(tasks.id, focusSessions.taskId))
    .where(and(eq(focusSessions.userId, ctx.userId), sql`${focusSessions.endedAt} is not null`))
    .orderBy(desc(focusSessions.day), desc(focusSessions.startedAt))
    .limit(limit);

export const listDistractions = (ctx: Ctx, limit = 20) =>
  db.query.distractions.findMany({
    where: eq(distractions.userId, ctx.userId),
    orderBy: desc(distractions.createdAt),
    limit,
  });

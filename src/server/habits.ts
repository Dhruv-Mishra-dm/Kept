import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, type Day } from "@/domain/dates";
import { creditFor, dueCredit, type HabitLog, reservesLeft, summarize } from "@/domain/habits";
import type { HabitInput } from "@/lib/validation";
import { type Ctx, UserError } from "./context";
import { assertOwned } from "./owned";
import { rescore, restDaysBetween } from "./score";
import { awardHabit, revoke } from "./xp";

const { habitLogs, habits } = schema;
export type HabitRow = typeof habits.$inferSelect;
export type HabitView = Awaited<ReturnType<typeof listHabits>>[number];

const mine = (ctx: Ctx, id: string) => and(eq(habits.id, id), eq(habits.userId, ctx.userId));

function fields(input: HabitInput) {
  const { weekdays, ...rest } = input;
  return { ...rest, ...(weekdays?.length && { weekdays }) };
}

export async function createHabit(ctx: Ctx, input: HabitInput): Promise<string> {
  return db.transaction(async (tx) => {
    await assertOwned(tx, ctx, { category: input.categoryId, goal: input.goalId });
    if (input.endDate && input.endDate < ctx.today) throw new UserError("The end date is already past.");
    const sort = await tx.$count(habits, eq(habits.userId, ctx.userId));
    const [row] = await tx
      .insert(habits)
      .values({ ...fields(input), userId: ctx.userId, startDate: ctx.today, sort })
      .returning({ id: habits.id });
    return row.id;
  });
}

export async function updateHabit(ctx: Ctx, id: string, input: HabitInput) {
  await db.transaction(async (tx) => {
    await assertOwned(tx, ctx, { habit: id, category: input.categoryId, goal: input.goalId });
    await tx.update(habits).set(fields(input)).where(mine(ctx, id));
  });
}

export const renameHabit = (ctx: Ctx, id: string, title: string) => db.update(habits).set({ title }).where(mine(ctx, id));
export const archiveHabit = (ctx: Ctx, id: string, archived: boolean) =>
  db.update(habits).set({ archivedAt: archived ? ctx.now : null }).where(mine(ctx, id));
export const deleteHabit = (ctx: Ctx, id: string) => db.delete(habits).where(mine(ctx, id));

export interface LogInput {
  habitId: string;
  day: Day;
  /** `clear` removes the entry. */
  state: "done" | "missed" | "reserve" | "clear";
  value?: number | null;
  note?: string;
}

/** Any past day can be filled in for the record. Sealed days keep the score they had. */
export async function logHabit(ctx: Ctx, input: LogInput) {
  const { habitId, day, state } = input;
  if (day > ctx.today) throw new UserError("That day hasn't happened yet.");
  await db.transaction(async (tx) => {
    const habit = await tx.query.habits.findFirst({ where: mine(ctx, habitId) });
    if (!habit) throw new UserError("That habit no longer exists.");
    const logs = await tx.select().from(habitLogs).where(eq(habitLogs.habitId, habitId));
    const current = logs.find((l) => l.day === day);

    if (state === "clear") {
      await tx.delete(habitLogs).where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.day, day)));
    } else {
      if (state === "reserve" && current?.state !== "reserve" && reservesLeft(logs, day) === 0) {
        throw new UserError("Both reserve days for this month are used.");
      }
      const value = state === "done" ? (input.value ?? null) : null;
      const note = input.note ?? current?.note ?? "";
      await tx
        .insert(habitLogs)
        .values({ userId: ctx.userId, habitId, day, state, value, note })
        .onConflictDoUpdate({ target: [habitLogs.habitId, habitLogs.day], set: { state, value, note } });
      // Filling in an older day means the habit was already running then.
      if (day < habit.startDate) await tx.update(habits).set({ startDate: day }).where(eq(habits.id, habitId));
    }

    const kept = state === "done" && creditFor(habit, { day, state, value: input.value ?? null }) >= 1;
    // XP is for keeping up, not for filling in history.
    if (kept && day >= addDays(ctx.today, -1)) await awardHabit(tx, ctx, day, habit);
    if (!kept) await revoke(tx, ctx, `habit:${habitId}:${day}`);
    if (day >= addDays(ctx.today, -1)) await rescore(tx, ctx, day);
  });
}

export async function listHabits(ctx: Ctx, opts: { archived?: boolean; day?: Day } = {}) {
  const day = opts.day ?? ctx.today;
  const [rows, logs, rest] = await Promise.all([
    db
      .select()
      .from(habits)
      .where(eq(habits.userId, ctx.userId))
      .orderBy(asc(habits.sort), asc(habits.createdAt)),
    db.select().from(habitLogs).where(eq(habitLogs.userId, ctx.userId)),
    restDaysBetween(db, ctx, "0000-01-01", ctx.today),
  ]);
  const byHabit = Map.groupBy(logs, (l) => l.habitId);
  return rows
    .filter((h) => !!h.archivedAt === !!opts.archived)
    .map((habit) => {
      const own: (HabitLog & { note: string })[] = byHabit.get(habit.id) ?? [];
      return {
        habit,
        logs: own,
        log: own.find((l) => l.day === day) ?? null,
        credit: dueCredit(habit, own, day, ctx.settings.weekStartsOn),
        reservesLeft: reservesLeft(own, day),
        summary: summarize(habit, own, ctx.today, rest, ctx.settings.weekStartsOn),
      };
    });
}

export const getHabit = async (ctx: Ctx, id: string) =>
  [...(await listHabits(ctx)), ...(await listHabits(ctx, { archived: true }))].find((h) => h.habit.id === id) ?? null;

export const activeHabits = (ctx: Ctx) =>
  db
    .select({ id: habits.id, title: habits.title })
    .from(habits)
    .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt)))
    .orderBy(asc(habits.sort));

/** Habits with a reminder that still count today and have no entry yet. */
export async function dueReminders(ctx: Ctx) {
  const any = await db.$count(habits, and(eq(habits.userId, ctx.userId), isNotNull(habits.reminder), isNull(habits.archivedAt)));
  if (!any) return [];
  return (await listHabits(ctx))
    .filter((h) => h.habit.reminder && !h.log && (h.credit !== null || h.habit.schedule === "weekly"))
    .map((h) => ({ id: h.habit.id, title: h.habit.title, at: h.habit.reminder! }));
}

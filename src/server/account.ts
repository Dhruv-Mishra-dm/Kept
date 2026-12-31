import { and, asc, eq, isNull } from "drizzle-orm";
import { getTableColumns, getTableName } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import type { z } from "zod";
import { db, schema } from "@/db";
import { addDays, localDay } from "@/domain/dates";
import type { ScoreWeights } from "@/domain/scoring";
import type { zSettings } from "@/lib/validation";
import { type Ctx, UserError } from "./context";

const { categories, metrics, settings, user } = schema;

export const DEFAULT_CATEGORIES = [
  "Academics", "Career", "Coding", "Cybersecurity", "Fitness", "Personal development", "Finance", "Social", "Responsibilities",
];

export async function setUp(userId: string, input: { timezone: string; focusTargetMin: number }, now = new Date()) {
  const dayStartHour = 0; // a day is midnight to midnight, unless changed in Settings
  const today = localDay(now, input.timezone, dayStartHour);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(settings)
      .values({ userId, ...input, dayStartHour, settledThrough: addDays(today, -1) })
      .onConflictDoNothing()
      .returning();
    if (!row) return; // already set up in another tab
    await tx.insert(categories).values(DEFAULT_CATEGORIES.map((name, i) => ({ userId, name, color: i % 8, sort: i })));
    await tx.insert(metrics).values([
      { userId, name: "Sleep", unit: "h", sort: 0 },
      { userId, name: "Weight", unit: "kg", sort: 1 },
    ]);
  });
}

/** The app belongs to one person and has no sign-in. Finds them, or makes them on the first start. Safe to repeat. */
export async function ensureOwner(timezone: string): Promise<string> {
  const ready = await db.query.settings.findFirst();
  if (ready) return ready.userId;
  const id = (await db.query.user.findFirst())?.id ?? "me";
  const now = new Date();
  await db.insert(user).values({ id, name: "Me", email: "me@localhost", createdAt: now, updatedAt: now }).onConflictDoNothing();
  await setUp(id, { timezone, focusTargetMin: 120 });
  return id;
}

export const updateSettings = (ctx: Ctx, input: Partial<z.infer<typeof zSettings> & { timezone: string }>) =>
  db.update(settings).set(input).where(eq(settings.userId, ctx.userId));
export const updateWeights = (ctx: Ctx, weights: ScoreWeights | null) =>
  db.update(settings).set({ weights }).where(eq(settings.userId, ctx.userId));

export const listCategories = (ctx: Ctx) =>
  db.select().from(categories).where(and(eq(categories.userId, ctx.userId), isNull(categories.archivedAt))).orderBy(asc(categories.sort));

export async function saveCategory(ctx: Ctx, input: { id?: string; name: string; color: number }) {
  const same = await db.query.categories.findFirst({
    where: and(eq(categories.userId, ctx.userId), eq(categories.name, input.name)),
  });
  if (same && same.id !== input.id && !same.archivedAt) throw new UserError(`"${input.name}" already exists.`);
  if (input.id) {
    if (same && same.id !== input.id) throw new UserError(`"${input.name}" is the name of a removed category. Add it again to bring it back.`);
    await db
      .update(categories)
      .set({ name: input.name, color: input.color })
      .where(and(eq(categories.id, input.id), eq(categories.userId, ctx.userId)));
  } else if (same) {
    await db.update(categories).set({ archivedAt: null, color: input.color }).where(eq(categories.id, same.id));
  } else {
    const sort = await db.$count(categories, eq(categories.userId, ctx.userId));
    await db.insert(categories).values({ userId: ctx.userId, name: input.name, color: input.color, sort });
  }
}
/** Finished work keeps its category, so removing one only hides it from the lists. */
export const removeCategory = (ctx: Ctx, id: string) =>
  db.update(categories).set({ archivedAt: ctx.now }).where(and(eq(categories.id, id), eq(categories.userId, ctx.userId)));

const EXPORTED = [
  schema.settings, schema.categories, schema.tags, schema.goals, schema.milestones, schema.goalLogs, schema.series,
  schema.tasks, schema.subtasks, schema.days, schema.planItems, schema.habits, schema.habitLogs, schema.focusSessions,
  schema.distractions, schema.metrics, schema.metricLogs, schema.dailyScores, schema.xpEvents, schema.achievements,
  schema.weeklyReviews,
];

/** Every row that belongs to the user. */
export async function exportAll(ctx: Ctx) {
  const out: Record<string, unknown> = { format: 1, exportedAt: ctx.now.toISOString() };
  for (const table of EXPORTED) {
    const { userId } = getTableColumns(table) as unknown as { userId: typeof schema.tasks.userId };
    out[getTableName(table)] = await db.select().from(table as SQLiteTable).where(eq(userId, ctx.userId));
  }
  out.task_tags = await db
    .select({ taskId: schema.taskTags.taskId, tagId: schema.taskTags.tagId })
    .from(schema.taskTags)
    .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskTags.taskId))
    .where(eq(schema.tasks.userId, ctx.userId));
  return out;
}

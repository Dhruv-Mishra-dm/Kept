import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { GOAL_XP, MILESTONE_XP } from "@/domain/xp";
import type { GoalInput } from "@/lib/validation";
import { type Ctx, UserError } from "./context";
import { assertOwned } from "./owned";
import { rescore } from "./score";
import { award, revoke } from "./xp";

const { focusSessions, goalLogs, goals, habits, milestones, tasks } = schema;
export type Goal = typeof goals.$inferSelect;
export type GoalView = Awaited<ReturnType<typeof listGoals>>[number];

const mine = (ctx: Ctx, id: string) => and(eq(goals.id, id), eq(goals.userId, ctx.userId));

/** Walks up from `parentId`. A goal that contains itself would make progress undefined. */
async function assertNoLoop(ctx: Ctx, id: string, parentId: string | null | undefined) {
  for (let at = parentId, i = 0; at && i < 20; i++) {
    if (at === id) throw new UserError("A goal can't sit under itself.");
    at = (await db.query.goals.findFirst({ where: mine(ctx, at) }))?.parentId;
  }
}

export async function createGoal(ctx: Ctx, input: GoalInput): Promise<string> {
  await assertOwned(db, ctx, { goal: input.parentId });
  const [row] = await db.insert(goals).values({ ...input, userId: ctx.userId }).returning({ id: goals.id });
  return row.id;
}

export async function updateGoal(ctx: Ctx, id: string, input: GoalInput) {
  await assertOwned(db, ctx, { goal: [id, input.parentId].filter((x): x is string => !!x) });
  await assertNoLoop(ctx, id, input.parentId);
  await db.update(goals).set(input).where(mine(ctx, id));
}

export async function setGoalStatus(ctx: Ctx, id: string, status: Goal["status"]) {
  await db.transaction(async (tx) => {
    const goal = await tx.query.goals.findFirst({ where: mine(ctx, id) });
    if (!goal || goal.status === status) return;
    await tx.update(goals).set({ status, completedAt: status === "done" ? ctx.now : null }).where(mine(ctx, id));
    if (status === "done") {
      await award(tx, ctx, { key: `goal:${id}`, kind: "goal", day: ctx.today, amount: GOAL_XP, label: goal.title });
    } else {
      await revoke(tx, ctx, `goal:${id}`);
    }
    await rescore(tx, ctx, ctx.today);
  });
}

export const deleteGoal = (ctx: Ctx, id: string) => db.delete(goals).where(mine(ctx, id));

export async function addMilestone(ctx: Ctx, goalId: string, title: string, dueDate: string | null) {
  await assertOwned(db, ctx, { goal: goalId });
  const sort = await db.$count(milestones, eq(milestones.goalId, goalId));
  await db.insert(milestones).values({ userId: ctx.userId, goalId, title, dueDate, sort });
}

export async function setMilestoneDone(ctx: Ctx, id: string, done: boolean) {
  await db.transaction(async (tx) => {
    const m = await tx.query.milestones.findFirst({ where: and(eq(milestones.id, id), eq(milestones.userId, ctx.userId)) });
    if (!m || !!m.completedAt === done) return;
    await tx.update(milestones).set({ completedAt: done ? ctx.now : null }).where(eq(milestones.id, id));
    const key = `milestone:${id}`;
    if (done) await award(tx, ctx, { key, kind: "milestone", day: ctx.today, amount: MILESTONE_XP, label: m.title });
    else await revoke(tx, ctx, key);
  });
}
export const deleteMilestone = (ctx: Ctx, id: string) =>
  db.delete(milestones).where(and(eq(milestones.id, id), eq(milestones.userId, ctx.userId)));

export async function logProgress(ctx: Ctx, goalId: string, amount: number) {
  await assertOwned(db, ctx, { goal: goalId });
  await db.insert(goalLogs).values({ userId: ctx.userId, goalId, day: ctx.today, amount });
}
export const deleteProgress = (ctx: Ctx, id: string) =>
  db.delete(goalLogs).where(and(eq(goalLogs.id, id), eq(goalLogs.userId, ctx.userId)));

/**
 * Progress is always worked out, never typed in.
 *  number: logged amounts ÷ target
 *  work: the average of milestones and sub-goals; a milestone counts by its finished tasks.
 *        With neither, finished tasks ÷ all tasks.
 */
export async function listGoals(ctx: Ctx) {
  const [rows, ms, work, logs, linkedHabits] = await Promise.all([
    db.select().from(goals).where(eq(goals.userId, ctx.userId)).orderBy(asc(goals.dueDate), asc(goals.createdAt)),
    db.select().from(milestones).where(eq(milestones.userId, ctx.userId)).orderBy(asc(milestones.sort)),
    db
      .select({
        goalId: tasks.goalId,
        milestoneId: tasks.milestoneId,
        total: sql<number>`sum(${tasks.status} in ('open', 'done'))`,
        done: sql<number>`sum(${tasks.status} = 'done')`,
        lastDone: sql<string | null>`max(${tasks.completedDay})`,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, ctx.userId), sql`${tasks.goalId} is not null`))
      .groupBy(tasks.goalId, tasks.milestoneId),
    db
      .select({ goalId: goalLogs.goalId, total: sql<number>`sum(${goalLogs.amount})`, last: sql<string>`max(${goalLogs.day})` })
      .from(goalLogs)
      .where(eq(goalLogs.userId, ctx.userId))
      .groupBy(goalLogs.goalId),
    db
      .select({ goalId: habits.goalId, count: sql<number>`count(*)` })
      .from(habits)
      .where(and(eq(habits.userId, ctx.userId), sql`${habits.goalId} is not null and ${habits.archivedAt} is null`))
      .groupBy(habits.goalId),
  ]);

  const progressOf = (goal: Goal, depth = 0): number => {
    if (goal.status === "done") return 1;
    if (goal.progressMode === "number") {
      return Math.min(1, Math.max(0, (logs.find((l) => l.goalId === goal.id)?.total ?? 0) / (goal.targetValue || 1)));
    }
    const own = work.filter((w) => w.goalId === goal.id);
    const parts = ms
      .filter((m) => m.goalId === goal.id)
      .map((m) => {
        if (m.completedAt) return 1;
        const w = own.find((x) => x.milestoneId === m.id);
        return w?.total ? w.done / w.total : 0;
      });
    if (depth < 5) {
      for (const child of rows.filter((g) => g.parentId === goal.id && g.status !== "archived")) {
        parts.push(progressOf(child, depth + 1));
      }
    }
    if (parts.length) return parts.reduce((a, b) => a + b, 0) / parts.length;
    const total = own.reduce((s, w) => s + w.total, 0);
    return total ? own.reduce((s, w) => s + w.done, 0) / total : 0;
  };

  return rows.map((goal) => {
    const own = work.filter((w) => w.goalId === goal.id);
    const log = logs.find((l) => l.goalId === goal.id);
    const touched = [log?.last, ...own.map((w) => w.lastDone)].filter((d): d is string => !!d).sort();
    return {
      goal,
      progress: progressOf(goal),
      current: log?.total ?? 0,
      milestones: ms.filter((m) => m.goalId === goal.id).map((m) => ({
        ...m,
        tasks: own.find((w) => w.milestoneId === m.id) ?? null,
      })),
      openTasks: own.reduce((s, w) => s + (w.total - w.done), 0),
      doneTasks: own.reduce((s, w) => s + w.done, 0),
      habits: linkedHabits.find((h) => h.goalId === goal.id)?.count ?? 0,
      lastTouched: touched.at(-1) ?? null,
    };
  });
}

export async function getGoalDetail(ctx: Ctx, id: string) {
  const all = await listGoals(ctx);
  const view = all.find((g) => g.goal.id === id);
  if (!view) return null;
  const [linkedTasks, linkedHabits, logs, [focus]] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.goalId, id), eq(tasks.userId, ctx.userId)))
      .orderBy(sql`case ${tasks.status} when 'open' then 0 when 'done' then 1 else 2 end`, desc(tasks.completedAt), desc(tasks.importance))
      .limit(100),
    db.select().from(habits).where(and(eq(habits.goalId, id), eq(habits.userId, ctx.userId))),
    db.select().from(goalLogs).where(eq(goalLogs.goalId, id)).orderBy(desc(goalLogs.createdAt)).limit(30),
    db
      .select({ minutes: sql<number>`coalesce(sum(${focusSessions.minutes}), 0)` })
      .from(focusSessions)
      .innerJoin(tasks, eq(tasks.id, focusSessions.taskId))
      .where(and(eq(tasks.goalId, id), eq(focusSessions.userId, ctx.userId))),
  ]);
  return {
    ...view,
    parent: all.find((g) => g.goal.id === view.goal.parentId) ?? null,
    children: all.filter((g) => g.goal.parentId === id),
    linkedTasks,
    linkedHabits,
    logs,
    focusMin: focus.minutes,
  };
}

export const goalOptions = (ctx: Ctx) =>
  db.query.goals.findMany({
    where: and(eq(goals.userId, ctx.userId), eq(goals.status, "active")),
    columns: { id: true, title: true },
  });
export const milestoneOptions = (ctx: Ctx) =>
  db
    .select({ id: milestones.id, title: milestones.title, goalId: milestones.goalId })
    .from(milestones)
    .innerJoin(goals, eq(goals.id, milestones.goalId))
    .where(and(eq(milestones.userId, ctx.userId), eq(goals.status, "active"), sql`${milestones.completedAt} is null`));

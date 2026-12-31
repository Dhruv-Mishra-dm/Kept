import { and, asc, desc, eq, gt, gte, inArray, isNull, like, lte, or, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { addDays, type Day } from "@/domain/dates";
import { nextOccurrence, occursOn } from "@/domain/recurrence";
import { priorityRank } from "@/domain/priority";
import type { TaskInput } from "@/lib/validation";
import { assertEditable, type Ctx, UserError } from "./context";
import { assertOwned } from "./owned";
import { rescore } from "./score";
import { awardTask, revokeTask } from "./xp";

const { categories, days, focusSessions, goals, planItems, series, subtasks, tags, tasks, taskTags } = schema;
export type Task = typeof tasks.$inferSelect;

const mine = (ctx: Ctx, id: string) => and(eq(tasks.id, id), eq(tasks.userId, ctx.userId));

async function mustGet(tx: Tx, ctx: Ctx, id: string): Promise<Task> {
  const task = await tx.query.tasks.findFirst({ where: mine(ctx, id) });
  if (!task) throw new UserError("That task no longer exists.");
  return task;
}

async function setTags(tx: Tx, ctx: Ctx, taskId: string, names: string[]) {
  await tx.delete(taskTags).where(eq(taskTags.taskId, taskId));
  const wanted = [...new Set(names.map((n) => n.toLowerCase()))];
  if (!wanted.length) return;
  await tx.insert(tags).values(wanted.map((name) => ({ id: `tag.${name}`, userId: ctx.userId, name }))).onConflictDoNothing();
  const rows = await tx.select().from(tags).where(and(eq(tags.userId, ctx.userId), inArray(tags.name, wanted)));
  await tx.insert(taskTags).values(rows.map((t) => ({ taskId, tagId: t.id })));
}

/** A milestone brings its goal with it, so the two can never disagree. */
async function goalFor(tx: Tx, input: Pick<TaskInput, "goalId" | "milestoneId">) {
  if (!input.milestoneId) return input.goalId ?? null;
  const m = await tx.query.milestones.findFirst({ where: eq(schema.milestones.id, input.milestoneId) });
  return m?.goalId ?? null;
}

/** Starts a repeat and says which date its first occurrence falls on. */
async function startSeries(tx: Tx, ctx: Ctx, rule: NonNullable<TaskInput["rule"]>, input: TaskInput) {
  const start = input.startDate ?? input.dueDate ?? ctx.today;
  const first = occursOn(rule, start, start) ? start : nextOccurrence(rule, start, start);
  if (!first) throw new UserError("That repeat never happens. Check the days.");
  const [s] = await tx.insert(series).values({ userId: ctx.userId, rule, startDate: start }).returning();
  return { seriesId: s.id, occurrenceDate: first, startDate: first, dueDate: first };
}

async function createTx(tx: Tx, ctx: Ctx, input: TaskInput): Promise<Task> {
  await assertOwned(tx, ctx, { category: input.categoryId, goal: input.goalId, milestone: input.milestoneId });
  const { tags: names, rule, ...fields } = input;
  const repeat = rule ? await startSeries(tx, ctx, rule, input) : {};
  const [task] = await tx
    .insert(tasks)
    .values({ ...fields, ...repeat, goalId: await goalFor(tx, input), userId: ctx.userId })
    .returning();
  if (names?.length) await setTags(tx, ctx, task.id, names);
  return task;
}

export async function createTask(ctx: Ctx, input: TaskInput, plan?: { day: Day }): Promise<Task> {
  return db.transaction(async (tx) => {
    const task = await createTx(tx, ctx, input);
    if (plan) await addToPlanTx(tx, ctx, task, plan.day);
    return task;
  });
}

/** Adds many tasks at once, such as a whole year typed as a list. All of them are saved, or none. */
export async function createTasks(ctx: Ctx, inputs: TaskInput[]) {
  await db.transaction(async (tx) => {
    for (const input of inputs) {
      const task = await createTx(tx, ctx, input);
      if (task.dueDate === ctx.today) await addToPlanTx(tx, ctx, task, ctx.today);
    }
  });
}

/** The day starts by itself: whatever was scheduled for it is already on the plan, earliest first. */
export async function planScheduled(tx: Tx, ctx: Ctx) {
  const due = await tx
    .select({ task: tasks })
    .from(tasks)
    // Already there if another device was first. It may even have been taken off again.
    .leftJoin(planItems, and(eq(planItems.taskId, tasks.id), eq(planItems.day, ctx.today)))
    .where(and(eq(tasks.userId, ctx.userId), eq(tasks.status, "open"), eq(tasks.dueDate, ctx.today), isNull(planItems.id)))
    .orderBy(sql`${tasks.startMin} is null`, asc(tasks.startMin), desc(tasks.importance), asc(tasks.createdAt));
  for (const { task } of due) await addToPlanTx(tx, ctx, task, ctx.today);
}

export async function updateTask(ctx: Ctx, id: string, input: TaskInput) {
  await db.transaction(async (tx) => {
    const task = await mustGet(tx, ctx, id);
    await assertOwned(tx, ctx, { category: input.categoryId, goal: input.goalId, milestone: input.milestoneId });
    const { tags: names, rule, ...fields } = input;
    const repeat: Partial<Task> = {};
    if (task.seriesId && rule === null) {
      await endSeries(tx, ctx, task.seriesId);
    } else if (rule && task.seriesId) {
      await tx.update(series).set({ rule, startDate: task.occurrenceDate ?? ctx.today, endedAt: null }).where(eq(series.id, task.seriesId));
    } else if (rule) {
      Object.assign(repeat, await startSeries(tx, ctx, rule, input));
    }
    // A task that waits for its day keeps doing so when the day changes.
    if (fields.dueDate && fields.startDate === task.startDate && task.startDate === task.dueDate) fields.startDate = fields.dueDate;
    await tx
      .update(tasks)
      .set({ ...fields, ...repeat, goalId: await goalFor(tx, input) })
      .where(mine(ctx, id));
    if (names) await setTags(tx, ctx, id, names);
    await reschedule(tx, ctx, task, await mustGet(tx, ctx, id));
  });
}

/** Keeps today's plan in step when the date or time of a task changes. */
async function reschedule(tx: Tx, ctx: Ctx, before: Task, after: Task) {
  if (after.status !== "open") return;
  const onToday = and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today), eq(planItems.taskId, after.id));
  if (after.dueDate !== before.dueDate && after.dueDate === ctx.today) await addToPlanTx(tx, ctx, after, ctx.today);
  else if (after.dueDate !== before.dueDate && before.dueDate === ctx.today) {
    const row = await tx.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, ctx.today)) });
    // Once the day has begun the promise stays on record.
    if (!row?.committedAt) await tx.delete(planItems).where(onToday);
  }
  if (after.startMin !== before.startMin) await tx.update(planItems).set({ startMin: after.startMin }).where(onToday);
}

async function endSeries(tx: Tx, ctx: Ctx, seriesId: string) {
  await tx.update(series).set({ endedAt: ctx.now }).where(and(eq(series.id, seriesId), eq(series.userId, ctx.userId)));
}

/** Puts a task on a plan. Anything added after the plan was committed is marked late. */
export async function addToPlanTx(tx: Tx, ctx: Ctx, task: Task, day: Day, extra: { late?: boolean } = {}) {
  const row = await tx.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, day)) });
  const [{ max }] = await tx
    .select({ max: sql<number>`coalesce(max(${planItems.sort}), 0)` })
    .from(planItems)
    .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, day)));
  const [item] = await tx
    .insert(planItems)
    .values({
      id: `${day}.${task.id}`, // the same on every device, so two of them cannot plan it twice
      userId: ctx.userId,
      day,
      taskId: task.id,
      title: task.title,
      importance: task.importance,
      estimateMin: task.estimateMin,
      categoryId: task.categoryId,
      goalId: task.goalId,
      startMin: task.startMin,
      sort: max + 1,
      late: extra.late ?? !!row?.committedAt,
    })
    // Already there. If it had been moved or dropped, this is a change of mind.
    .onConflictDoUpdate({
      target: [planItems.userId, planItems.day, planItems.taskId],
      set: { outcome: sql`case when ${planItems.outcome} = 'done' then 'done' else 'open' end` },
    })
    .returning();
  return item;
}

/** Copies the current state of each task into its plan item. From here on the plan is a promise. */
export async function commitTx(tx: Tx, ctx: Ctx, day: Day) {
  const items = await tx
    .select({ id: planItems.id, task: tasks })
    .from(planItems)
    .innerJoin(tasks, eq(tasks.id, planItems.taskId))
    .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, day), eq(planItems.late, false)));
  for (const { id, task } of items) {
    await tx
      .update(planItems)
      .set({
        title: task.title,
        importance: task.importance,
        estimateMin: task.estimateMin,
        categoryId: task.categoryId,
        goalId: task.goalId,
        ...(task.importance < 2 && { topRank: null }),
      })
      .where(eq(planItems.id, id));
  }
  await tx
    .insert(days)
    .values({ userId: ctx.userId, day, committedAt: ctx.now })
    .onConflictDoUpdate({ target: [days.userId, days.day], set: { committedAt: ctx.now } });
  return items.length;
}

/** Marks a task done or not done. Safe to repeat: asking twice changes nothing the second time. */
export async function setTaskDone(ctx: Ctx, id: string, done: boolean, opts: { day?: Day; actualMin?: number | null } = {}) {
  const day = opts.day ?? ctx.today;
  assertEditable(ctx, day);
  await db.transaction(async (tx) => {
    const task = await mustGet(tx, ctx, id);
    if ((task.status === "done") === done) return;
    if (done) await complete(tx, ctx, task, day, opts.actualMin);
    else await reopen(tx, ctx, task);
  });
}

async function complete(tx: Tx, ctx: Ctx, task: Task, day: Day, actual?: number | null) {
  let actualMin = actual ?? task.actualMin;
  if (!actualMin) {
    const [{ total }] = await tx
      .select({ total: sql<number>`coalesce(sum(${focusSessions.minutes}), 0)` })
      .from(focusSessions)
      .where(eq(focusSessions.taskId, task.id));
    actualMin = total || null;
  }
  await tx
    .update(tasks)
    .set({ status: "done", completedAt: ctx.now, completedDay: day, actualMin })
    .where(eq(tasks.id, task.id));

  const onPlan = await tx.query.planItems.findFirst({
    where: and(eq(planItems.userId, ctx.userId), eq(planItems.day, day), eq(planItems.taskId, task.id)),
  });
  // Unplanned work is recorded as such, whether or not the plan was committed.
  const item = onPlan ?? (await addToPlanTx(tx, ctx, task, day, { late: true }));
  if (onPlan && !onPlan.late) {
    const row = await tx.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, day)) });
    if (!row?.committedAt) await commitTx(tx, ctx, day);
  }
  await tx.update(planItems).set({ outcome: "done", actualMin }).where(eq(planItems.id, item.id));
  await awardTask(tx, ctx, day, {
    id: task.id,
    title: task.title,
    importance: task.importance,
    difficulty: task.difficulty,
    top: !!onPlan?.topRank,
  });
  await rescore(tx, ctx, day);
}

async function reopen(tx: Tx, ctx: Ctx, task: Task) {
  await tx
    .update(tasks)
    .set({ status: "open", completedAt: null, completedDay: null })
    .where(eq(tasks.id, task.id));
  await revokeTask(tx, ctx, task.id);
  const day = task.completedDay;
  if (day && day >= addDays(ctx.today, -1)) {
    const row = await tx.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, day)) });
    const own = and(eq(planItems.userId, ctx.userId), eq(planItems.day, day), eq(planItems.taskId, task.id));
    // With no promise made yet, a late item exists only because the task was ticked. Undo that too.
    if (!row?.committedAt) await tx.delete(planItems).where(and(own, eq(planItems.late, true)));
    await tx.update(planItems).set({ outcome: "open", actualMin: null }).where(own);
    await rescore(tx, ctx, day);
  }
}

export async function setActual(ctx: Ctx, id: string, actualMin: number | null) {
  await db.transaction(async (tx) => {
    const task = await mustGet(tx, ctx, id);
    await tx.update(tasks).set({ actualMin }).where(eq(tasks.id, id));
    const day = task.completedDay;
    if (day && day >= addDays(ctx.today, -1)) {
      await tx
        .update(planItems)
        .set({ actualMin })
        .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, day), eq(planItems.taskId, id)));
      await rescore(tx, ctx, day);
    }
  });
}

export async function setArchived(ctx: Ctx, id: string, archived: boolean) {
  await db.transaction(async (tx) => {
    const task = await mustGet(tx, ctx, id);
    if (archived && task.status === "done") throw new UserError("Finished tasks are already out of the way.");
    await tx.update(tasks).set({ status: archived ? "archived" : "open" }).where(eq(tasks.id, id));
  });
}

/**
 * Plan history keeps its own copy of the title and importance, so deleting a task
 * does not rewrite any day. One occurrence of an active repeat is archived instead:
 * removing the row would make tomorrow's rollover create it again.
 */
export async function deleteTask(ctx: Ctx, id: string, opts: { stopRepeating?: boolean } = {}) {
  await db.transaction(async (tx) => {
    const task = await mustGet(tx, ctx, id);
    if (task.seriesId && opts.stopRepeating) await endSeries(tx, ctx, task.seriesId);
    const active =
      task.seriesId &&
      !opts.stopRepeating &&
      (await tx.query.series.findFirst({ where: and(eq(series.id, task.seriesId), isNull(series.endedAt)) }));
    if (active) await tx.update(tasks).set({ status: "archived" }).where(eq(tasks.id, id));
    else await tx.delete(tasks).where(eq(tasks.id, id));
    // An uncommitted plan is only a draft, so the task leaves it completely.
    const row = await tx.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, ctx.today)) });
    if (!row?.committedAt) {
      await tx.delete(planItems).where(
        and(
          eq(planItems.userId, ctx.userId),
          eq(planItems.day, ctx.today),
          active ? eq(planItems.taskId, id) : isNull(planItems.taskId),
        ),
      );
    }
  });
}

export async function duplicateTask(ctx: Ctx, id: string): Promise<string> {
  return db.transaction(async (tx) => {
    const task = await mustGet(tx, ctx, id);
    const [copy] = await tx
      .insert(tasks)
      .values({
        userId: ctx.userId,
        title: `${task.title} (copy)`.slice(0, 200),
        description: task.description,
        notes: task.notes,
        categoryId: task.categoryId,
        goalId: task.goalId,
        milestoneId: task.milestoneId,
        importance: task.importance,
        difficulty: task.difficulty,
        energy: task.energy,
        estimateMin: task.estimateMin,
        startMin: task.startMin,
        dueDate: task.dueDate && task.dueDate >= ctx.today ? task.dueDate : null,
      })
      .returning();
    const steps = await tx.select().from(subtasks).where(eq(subtasks.taskId, id));
    if (steps.length) {
      await tx
        .insert(subtasks)
        .values(steps.map((s) => ({ userId: ctx.userId, taskId: copy.id, title: s.title, sort: s.sort })));
    }
    const labels = await tx.select().from(taskTags).where(eq(taskTags.taskId, id));
    if (labels.length) await tx.insert(taskTags).values(labels.map((l) => ({ taskId: copy.id, tagId: l.tagId })));
    return copy.id;
  });
}

export async function addSubtask(ctx: Ctx, taskId: string, title: string) {
  await db.transaction(async (tx) => {
    await mustGet(tx, ctx, taskId);
    const count = await tx.$count(subtasks, eq(subtasks.taskId, taskId));
    if (count >= 50) throw new UserError("Fifty steps is the limit. This may be a goal rather than a task.");
    await tx.insert(subtasks).values({ userId: ctx.userId, taskId, title, sort: count });
  });
}
export const setSubtask = (ctx: Ctx, id: string, done: boolean) =>
  db.update(subtasks).set({ done }).where(and(eq(subtasks.id, id), eq(subtasks.userId, ctx.userId)));
export const deleteSubtask = (ctx: Ctx, id: string) =>
  db.delete(subtasks).where(and(eq(subtasks.id, id), eq(subtasks.userId, ctx.userId)));

export interface TaskFilter {
  view: "open" | "later" | "done" | "archived";
  category?: string;
  goal?: string;
  tag?: string;
  importance?: number;
  q?: string;
}
export type TaskRow = Awaited<ReturnType<typeof listTasks>>[number];

export async function listTasks(ctx: Ctx, f: TaskFilter, limit = 200) {
  const started = or(isNull(tasks.startDate), lte(tasks.startDate, ctx.today));
  const view = {
    open: and(eq(tasks.status, "open"), started),
    later: and(eq(tasks.status, "open"), gt(tasks.startDate, ctx.today)),
    done: eq(tasks.status, "done"),
    archived: inArray(tasks.status, ["archived", "missed"]),
  }[f.view];
  const rows = await db
    .select({
      task: tasks,
      category: categories,
      goalTitle: goals.title,
      rule: series.rule,
      seriesEnded: series.endedAt,
      steps: sql<number>`(select count(*) from ${subtasks} where ${subtasks.taskId} = ${tasks.id})`,
      stepsDone: sql<number>`(select count(*) from ${subtasks} where ${subtasks.taskId} = ${tasks.id} and ${subtasks.done} = 1)`,
    })
    .from(tasks)
    .leftJoin(categories, eq(categories.id, tasks.categoryId))
    .leftJoin(goals, eq(goals.id, tasks.goalId))
    .leftJoin(series, eq(series.id, tasks.seriesId))
    .where(
      and(
        eq(tasks.userId, ctx.userId),
        view,
        f.category ? eq(tasks.categoryId, f.category) : undefined,
        f.goal ? eq(tasks.goalId, f.goal) : undefined,
        f.importance ? eq(tasks.importance, f.importance) : undefined,
        f.q ? like(tasks.title, `%${f.q.replace(/[%_]/g, "")}%`) : undefined,
        f.tag
          ? inArray(
              tasks.id,
              db
                .select({ id: taskTags.taskId })
                .from(taskTags)
                .innerJoin(tags, eq(tags.id, taskTags.tagId))
                .where(and(eq(tags.userId, ctx.userId), eq(tags.name, f.tag))),
            )
          : undefined,
      ),
    )
    .orderBy(f.view === "done" ? desc(tasks.completedAt) : f.view === "later" ? asc(tasks.startDate) : desc(tasks.createdAt))
    // Which open tasks come first is only known after ranking, so none may be cut off before that.
    .limit(f.view === "open" ? -1 : limit);
  if (f.view === "open") {
    const rank = (r: (typeof rows)[number]) => priorityRank(r.task.importance, r.task.dueDate, ctx.today);
    rows.sort((a, b) => rank(b) - rank(a));
  }
  return rows.slice(0, limit);
}

export async function getTask(ctx: Ctx, id: string) {
  const task = await db.query.tasks.findFirst({ where: mine(ctx, id) });
  if (!task) return null;
  const [steps, labels, repeat, history, sessions] = await Promise.all([
    db.select().from(subtasks).where(eq(subtasks.taskId, id)).orderBy(asc(subtasks.sort)),
    db
      .select({ name: tags.name })
      .from(taskTags)
      .innerJoin(tags, eq(tags.id, taskTags.tagId))
      .where(eq(taskTags.taskId, id))
      .orderBy(asc(tags.name)),
    task.seriesId
      ? db.query.series.findFirst({ where: and(eq(series.id, task.seriesId), isNull(series.endedAt)) })
      : undefined,
    task.seriesId
      ? db
          .select({ id: tasks.id, date: tasks.occurrenceDate, status: tasks.status })
          .from(tasks)
          .where(and(eq(tasks.seriesId, task.seriesId), eq(tasks.userId, ctx.userId)))
          .orderBy(desc(tasks.occurrenceDate))
          .limit(30)
      : [],
    db
      .select()
      .from(focusSessions)
      .where(and(eq(focusSessions.taskId, id), gte(focusSessions.minutes, 1)))
      .orderBy(desc(focusSessions.startedAt))
      .limit(20),
  ]);
  const planned = await db
    .select({ day: planItems.day, outcome: planItems.outcome, topRank: planItems.topRank })
    .from(planItems)
    .where(and(eq(planItems.taskId, id), eq(planItems.userId, ctx.userId)))
    .orderBy(desc(planItems.day))
    .limit(20);
  return { task, steps, tags: labels.map((l) => l.name), repeat: repeat ?? null, history, sessions, planned };
}

export const listTags = async (ctx: Ctx) =>
  (await db.select({ name: tags.name }).from(tags).where(eq(tags.userId, ctx.userId)).orderBy(asc(tags.name))).map((t) => t.name);

export const plannedToday = async (ctx: Ctx) =>
  new Set(
    (
      await db
        .select({ id: planItems.taskId })
        .from(planItems)
        .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today), inArray(planItems.outcome, ["open", "done"])))
    ).map((r) => r.id),
  );

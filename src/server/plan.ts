import { and, asc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { addDays, clock, type Day } from "@/domain/dates";
import { priorityRank } from "@/domain/priority";
import { assertEditable, type Ctx, UserError } from "./context";
import { isRest, rescore } from "./score";
import { addToPlanTx, commitTx, listTasks } from "./tasks";

const { categories, days, planItems, subtasks, tasks } = schema;

const getDayRow = (q: Tx | typeof db, ctx: Ctx, day: Day) =>
  q.query.days.findFirst({ where: and(eq(days.userId, ctx.userId), eq(days.day, day)) });

async function item(tx: Tx, ctx: Ctx, id: string) {
  const row = await tx.query.planItems.findFirst({ where: and(eq(planItems.id, id), eq(planItems.userId, ctx.userId)) });
  if (!row) throw new UserError("That is no longer on the plan.");
  return row;
}

export type PlanRow = Awaited<ReturnType<typeof getPlan>>["items"][number];

export async function getPlan(ctx: Ctx, day: Day) {
  const [row, items] = await Promise.all([
    getDayRow(db, ctx, day),
    db
      .select({
        item: planItems,
        task: tasks,
        category: categories,
        steps: sql<number>`(select count(*) from ${subtasks} where ${subtasks.taskId} = ${tasks.id})`,
        stepsDone: sql<number>`(select count(*) from ${subtasks} where ${subtasks.taskId} = ${tasks.id} and ${subtasks.done} = 1)`,
      })
      .from(planItems)
      .leftJoin(tasks, eq(tasks.id, planItems.taskId))
      .leftJoin(categories, eq(categories.id, tasks.categoryId))
      .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, day)))
      .orderBy(asc(planItems.sort)),
  ]);
  items.sort((a, b) => (a.item.topRank ?? 9) - (b.item.topRank ?? 9) || a.item.sort - b.item.sort);
  return { row, rest: isRest(ctx, day, row), committed: !!row?.committedAt, closed: !!row?.closedAt, items };
}

/** Tasks promised on an earlier day and still open. Each one needs a decision, not a silent copy. */
export async function getLeftovers(ctx: Ctx) {
  const rows = await db
    .select({ item: planItems, task: tasks })
    .from(planItems)
    .innerJoin(tasks, eq(tasks.id, planItems.taskId))
    .where(
      and(
        eq(planItems.userId, ctx.userId),
        lt(planItems.day, ctx.today),
        eq(planItems.outcome, "open"),
        eq(tasks.status, "open"),
      ),
    )
    .orderBy(asc(planItems.day));
  const planned = await db
    .select({ id: planItems.taskId })
    .from(planItems)
    .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today), isNotNull(planItems.taskId)));
  const onToday = new Set(planned.map((p) => p.id));
  return [...new Map(rows.filter((r) => !onToday.has(r.task.id)).map((r) => [r.task.id, r])).values()];
}

/** Open tasks not on today's plan, best candidates first. */
export async function getSuggestions(ctx: Ctx, limit = 8) {
  const [open, planned, left] = await Promise.all([
    listTasks(ctx, { view: "open" }),
    db.select({ id: planItems.taskId }).from(planItems).where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today))),
    getLeftovers(ctx),
  ]);
  const skip = new Set([...planned.map((p) => p.id), ...left.map((l) => l.task.id)]);
  return open.filter((r) => !skip.has(r.task.id)).slice(0, limit);
}

/** What is still to do today at a set time, for the reminders. */
export async function timedTasks(ctx: Ctx) {
  const rows = await db
    .select({ id: planItems.id, title: planItems.title, startMin: planItems.startMin })
    .from(planItems)
    .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today), eq(planItems.outcome, "open"), isNotNull(planItems.startMin)));
  return rows.map((r) => ({ id: r.id, title: r.title, at: clock(r.startMin!) }));
}

export async function addToPlan(ctx: Ctx, taskId: string, day: Day) {
  if (day < ctx.today) throw new UserError("The past can't be planned.");
  await db.transaction(async (tx) => {
    const task = await tx.query.tasks.findFirst({ where: and(eq(tasks.id, taskId), eq(tasks.userId, ctx.userId)) });
    if (!task || task.status !== "open") throw new UserError("Only open tasks can be planned.");
    await addToPlanTx(tx, ctx, task, day);
  });
}

/** Before committing this is editing a draft. After, the promise stays on record as not kept. */
export async function removeFromPlan(ctx: Ctx, id: string) {
  await db.transaction(async (tx) => {
    const row = await item(tx, ctx, id);
    assertEditable(ctx, row.day);
    if (row.outcome === "done") throw new UserError("It's finished. Untick it first if that was a mistake.");
    const committed = (await getDayRow(tx, ctx, row.day))?.committedAt;
    if (!committed || row.late) await tx.delete(planItems).where(eq(planItems.id, id));
    else await tx.update(planItems).set({ outcome: "dropped" }).where(eq(planItems.id, id));
    await rescore(tx, ctx, row.day);
  });
}

/** Decide what happens to an unfinished item: today, another day, or not at all. */
export async function moveItem(ctx: Ctx, id: string, to: Day | "drop") {
  if (to !== "drop" && to < ctx.today) throw new UserError("Pick today or a later day.");
  await db.transaction(async (tx) => {
    const row = await item(tx, ctx, id);
    if (row.outcome === "done" || !row.taskId) throw new UserError("There is nothing left to move.");
    if (row.day === to) return;
    const task = await tx.query.tasks.findFirst({ where: eq(tasks.id, row.taskId) });
    if (!task) throw new UserError("That task no longer exists.");
    const promised = !row.late && (row.day < ctx.today || !!(await getDayRow(tx, ctx, row.day))?.committedAt);

    if (promised) {
      await tx
        .update(planItems)
        .set({ outcome: to === "drop" ? "dropped" : "moved" })
        // Older open copies of the same task are settled by this one decision.
        .where(
          and(
            eq(planItems.userId, ctx.userId),
            eq(planItems.taskId, row.taskId),
            eq(planItems.outcome, "open"),
            sql`${planItems.day} <= ${row.day}`,
          ),
        );
    } else {
      await tx.delete(planItems).where(eq(planItems.id, id));
    }
    if (to === "drop") {
      await tx.update(tasks).set({ status: "archived" }).where(eq(tasks.id, row.taskId));
    } else {
      await tx
        .update(tasks)
        .set({
          startDate: to > ctx.today ? to : task.startDate,
          ...(promised && { postponeCount: task.postponeCount + 1 }),
        })
        .where(eq(tasks.id, row.taskId));
      await addToPlanTx(tx, ctx, task, to);
    }
    if (row.day >= addDays(ctx.today, -1)) await rescore(tx, ctx, row.day);
  });
}

/** Saves the order after a drag. The first `top` ids become the most important tasks. */
export async function arrangePlan(ctx: Ctx, day: Day, ids: string[], top: string[]) {
  assertEditable(ctx, day);
  if (top.length > 3) throw new UserError("Three is the limit. If everything matters most, nothing does.");
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(planItems)
      .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, day)));
    const known = new Map(rows.map((r) => [r.id, r]));
    if (ids.some((id) => !known.has(id)) || top.some((id) => !known.has(id))) {
      throw new UserError("The plan changed somewhere else. Reload to see it.");
    }
    const committed = !!(await getDayRow(tx, ctx, day))?.committedAt;
    if (!committed) {
      const live = await tx
        .select({ id: planItems.id, importance: tasks.importance })
        .from(planItems)
        .innerJoin(tasks, eq(tasks.id, planItems.taskId))
        .where(inArray(planItems.id, top.length ? top : [""]));
      if (live.some((t) => t.importance < 2)) {
        throw new UserError("A low-importance task can't be in the top three. Raise its importance first if it really matters.");
      }
      // Clear first: two items may not hold the same slot, even for a moment.
      await tx.update(planItems).set({ topRank: null }).where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, day)));
      for (const [i, id] of top.entries()) await tx.update(planItems).set({ topRank: i + 1 }).where(eq(planItems.id, id));
    }
    for (const [i, id] of ids.entries()) await tx.update(planItems).set({ sort: i + 1 }).where(eq(planItems.id, id));
  });
}

export async function commitPlan(ctx: Ctx) {
  await db.transaction(async (tx) => {
    if ((await getDayRow(tx, ctx, ctx.today))?.committedAt) return;
    const count = await commitTx(tx, ctx, ctx.today);
    if (!count) throw new UserError("Add at least one task before you commit.");
  });
}

export async function reopenPlan(ctx: Ctx) {
  await db.transaction(async (tx) => {
    const started = await tx.query.planItems.findFirst({
      where: and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today), eq(planItems.outcome, "done"), eq(planItems.late, false)),
    });
    if (started) throw new UserError("You've already finished something from this plan, so it stays as it is.");
    await tx
      .update(days)
      .set({ committedAt: null })
      .where(and(eq(days.userId, ctx.userId), eq(days.day, ctx.today)));
    await tx
      .update(planItems)
      .set({ late: false })
      .where(and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today), eq(planItems.outcome, "open")));
  });
}

export async function setStart(ctx: Ctx, id: string, startMin: number | null) {
  await db.transaction(async (tx) => {
    await item(tx, ctx, id);
    await tx.update(planItems).set({ startMin }).where(eq(planItems.id, id));
  });
}

export async function setRest(ctx: Ctx, day: Day, rest: boolean) {
  assertEditable(ctx, day);
  await db.transaction(async (tx) => {
    await tx
      .insert(days)
      .values({ userId: ctx.userId, day, rest })
      .onConflictDoUpdate({ target: [days.userId, days.day], set: { rest } });
    await rescore(tx, ctx, day);
  });
}

/** Fills the plan with the best candidates, up to the daily limit. */
export async function draftPlan(ctx: Ctx) {
  await db.transaction(async (tx) => {
    const current = await tx.$count(planItems, and(eq(planItems.userId, ctx.userId), eq(planItems.day, ctx.today)));
    const room = ctx.settings.taskLimit - current;
    if (room <= 0) throw new UserError("The plan is already at your daily limit.");
    const open = await tx
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, ctx.userId),
          eq(tasks.status, "open"),
          sql`(${tasks.startDate} is null or ${tasks.startDate} <= ${ctx.today})`,
          sql`${tasks.id} not in (select ${planItems.taskId} from ${planItems} where ${planItems.userId} = ${ctx.userId} and ${planItems.day} = ${ctx.today} and ${planItems.taskId} is not null)`,
        ),
      );
    if (!open.length) throw new UserError("There are no open tasks to choose from.");
    open.sort((a, b) => priorityRank(b.importance, b.dueDate, ctx.today) - priorityRank(a.importance, a.dueDate, ctx.today));
    for (const task of open.slice(0, room)) await addToPlanTx(tx, ctx, task, ctx.today);
  });
}

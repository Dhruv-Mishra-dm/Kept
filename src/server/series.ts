import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { schema, type Tx } from "@/db";
import { latestOccurrence } from "@/domain/recurrence";
import type { Ctx } from "./context";

const { series, subtasks, tasks, taskTags } = schema;

/**
 * Creates today's occurrence of each repeating task. After time away only the latest
 * one appears; older open ones are marked missed and stay in the history.
 * The previous occurrence is the template, so edits carry forward by themselves.
 */
export async function materializeSeries(tx: Tx, ctx: Ctx) {
  const active = await tx.select().from(series).where(and(eq(series.userId, ctx.userId), isNull(series.endedAt)));
  for (const s of active) {
    const date = latestOccurrence(s.rule, s.startDate, ctx.today);
    if (!date) continue;
    const last = await tx.query.tasks.findFirst({
      where: eq(tasks.seriesId, s.id),
      orderBy: desc(tasks.occurrenceDate),
    });
    if (!last || last.occurrenceDate! >= date) continue;

    await tx
      .update(tasks)
      .set({ status: "missed" })
      .where(and(eq(tasks.seriesId, s.id), eq(tasks.status, "open"), lt(tasks.occurrenceDate, date)));
    const [next] = await tx
      .insert(tasks)
      .values({
        // The same on every device, so two of them cannot make it twice. A dot is safe in an address, a colon is not.
        id: `${s.id}.${date}`,
        userId: ctx.userId,
        title: last.title,
        description: last.description,
        categoryId: last.categoryId,
        goalId: last.goalId,
        milestoneId: last.milestoneId,
        importance: last.importance,
        difficulty: last.difficulty,
        energy: last.energy,
        estimateMin: last.estimateMin,
        startMin: last.startMin,
        seriesId: s.id,
        occurrenceDate: date,
        startDate: date,
        dueDate: date,
      })
      .onConflictDoNothing()
      .returning({ id: tasks.id });
    if (!next) continue;
    const [steps, labels] = await Promise.all([
      tx.select().from(subtasks).where(eq(subtasks.taskId, last.id)),
      tx.select().from(taskTags).where(eq(taskTags.taskId, last.id)),
    ]);
    if (steps.length) {
      await tx
        .insert(subtasks)
        .values(steps.map((x, i) => ({ id: `${next.id}.${i}`, userId: ctx.userId, taskId: next.id, title: x.title, sort: x.sort })));
    }
    if (labels.length) await tx.insert(taskTags).values(labels.map((l) => ({ taskId: next.id, tagId: l.tagId })));
  }
}

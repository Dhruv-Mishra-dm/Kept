"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isTimezone } from "@/domain/dates";
import {
  zDay, zGoal, zHabit, zId, zReview, zSettings, zTask, zWeights,
} from "@/lib/validation";
import * as account from "@/server/account";
import { checkAchievements } from "@/server/achievements";
import { action, type Result } from "@/server/action";
import { type Ctx, loadCtx } from "@/server/context";
import * as focus from "@/server/focus";
import * as goals from "@/server/goals";
import * as habits from "@/server/habits";
import * as insights from "@/server/insights";
import * as journal from "@/server/journal";
import * as plan from "@/server/plan";
import { getUser } from "@/server/session";
import * as tasks from "@/server/tasks";

const zMin = z.number().int().min(1, "Use at least 1 minute.").max(1440, "A day only has 1440 minutes.");
const byId = z.object({ id: zId });

/** Anything newly earned, as one line for the toast. */
async function earned(ctx: Ctx): Promise<string | void> {
  const titles = await checkAchievements(ctx);
  if (titles.length) return `Achievement: ${titles.join(", ")}`;
}

// Setting up. The one action that runs before settings exist.
const zSetup = z.object({
  timezone: z.string().refine(isTimezone, "Pick a time zone from the list."),
  focusTargetMin: z.number().int().min(0).max(360),
  habits: z.array(z.string().trim().min(1).max(200)).max(10),
});
export async function completeSetup(input: z.input<typeof zSetup>): Promise<Result> {
  const user = await getUser();
  const parsed = zSetup.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { habits: starters, ...settings } = parsed.data;
  const first = !(await loadCtx(user.id));
  await account.setUp(user.id, settings);
  const ctx = await loadCtx(user.id);
  if (first && ctx) for (const title of starters) await habits.createHabit(ctx, { title, kind: "build", schedule: "days" });
  revalidatePath("/", "layout");
  return { ok: true };
}

// Tasks
export const addTask = action(z.object({ task: zTask, plan: z.boolean() }), async (ctx, { task, plan: today }) => {
  const row = await tasks.createTask(ctx, task, today ? { day: ctx.today } : undefined);
  return row.id;
});
export const editTask = action(z.object({ id: zId, task: zTask }), (ctx, i) => tasks.updateTask(ctx, i.id, i.task));
export const toggleTask = action(
  z.object({ id: zId, done: z.boolean(), day: zDay.optional(), actualMin: zMin.nullable().optional() }),
  (ctx, { id, done, ...opts }) => tasks.setTaskDone(ctx, id, done, opts),
);
export const setActual = action(z.object({ id: zId, actualMin: zMin.nullable() }), (ctx, i) => tasks.setActual(ctx, i.id, i.actualMin));
export const archiveTask = action(z.object({ id: zId, archived: z.boolean() }), (ctx, i) => tasks.setArchived(ctx, i.id, i.archived));
export const deleteTask = action(z.object({ id: zId, stopRepeating: z.boolean().optional() }), (ctx, i) =>
  tasks.deleteTask(ctx, i.id, { stopRepeating: i.stopRepeating }),
);
export const duplicateTask = action(byId, (ctx, i) => tasks.duplicateTask(ctx, i.id));
export const addSubtask = action(
  z.object({ taskId: zId, title: z.string().trim().min(1, "Write the step first.").max(200) }),
  (ctx, i) => tasks.addSubtask(ctx, i.taskId, i.title),
);
export const setSubtask = action(z.object({ id: zId, done: z.boolean() }), async (ctx, i) => {
  await tasks.setSubtask(ctx, i.id, i.done);
});
export const deleteSubtask = action(byId, async (ctx, i) => {
  await tasks.deleteSubtask(ctx, i.id);
});

// Plan
export const planTask = action(z.object({ taskId: zId, day: zDay.optional() }), (ctx, i) => plan.addToPlan(ctx, i.taskId, i.day ?? ctx.today));
export const unplan = action(byId, (ctx, i) => plan.removeFromPlan(ctx, i.id));
export const moveItem = action(z.object({ id: zId, to: z.union([z.literal("drop"), z.literal("today"), zDay]) }), (ctx, i) =>
  plan.moveItem(ctx, i.id, i.to === "today" ? ctx.today : i.to),
);
export const arrangePlan = action(
  z.object({ day: zDay, ids: z.array(zId).max(200), top: z.array(zId).max(200) }),
  (ctx, i) => plan.arrangePlan(ctx, i.day, i.ids, i.top),
);
export const commitPlan = action(z.object({}), (ctx) => plan.commitPlan(ctx));
export const reopenPlan = action(z.object({}), (ctx) => plan.reopenPlan(ctx));
export const draftPlan = action(z.object({}), (ctx) => plan.draftPlan(ctx));
export const setStart = action(z.object({ id: zId, startMin: z.number().int().min(0).max(1439).nullable() }), (ctx, i) =>
  plan.setStart(ctx, i.id, i.startMin),
);
export const setRest = action(z.object({ day: zDay, rest: z.boolean() }), (ctx, i) => plan.setRest(ctx, i.day, i.rest));

// Day review and journal
export const saveReview = action(z.object({ review: zReview, close: z.boolean() }), async (ctx, i) => {
  await journal.saveReview(ctx, i.review, i.close);
  if (i.close) return earned(ctx);
});
export const logMetric = action(
  z.object({ metricId: zId, day: zDay, value: z.number().min(-1_000_000).max(1_000_000).nullable() }),
  (ctx, i) => journal.logMetric(ctx, i.metricId, i.day, i.value),
);
export const addMetric = action(
  z.object({ name: z.string().trim().min(1, "Give it a name.").max(30), unit: z.string().trim().max(10) }),
  (ctx, i) => journal.addMetric(ctx, i.name, i.unit),
);
export const removeMetric = action(byId, async (ctx, i) => {
  await journal.removeMetric(ctx, i.id);
});

// Habits
export const createHabit = action(zHabit, (ctx, i) => habits.createHabit(ctx, i));
export const editHabit = action(z.object({ id: zId, habit: zHabit }), (ctx, i) => habits.updateHabit(ctx, i.id, i.habit));
export const archiveHabit = action(z.object({ id: zId, archived: z.boolean() }), async (ctx, i) => {
  await habits.archiveHabit(ctx, i.id, i.archived);
});
export const deleteHabit = action(byId, async (ctx, i) => {
  await habits.deleteHabit(ctx, i.id);
});
export const logHabit = action(
  z.object({
    habitId: zId,
    day: zDay,
    state: z.enum(["done", "missed", "reserve", "clear"]),
    value: z.number().min(0, "Use zero or more.").max(100_000).nullable().optional(),
    note: z.string().trim().max(500).optional(),
  }),
  (ctx, i) => habits.logHabit(ctx, i),
);

// Focus
export const startFocus = action(z.object({ taskId: zId.nullable(), plannedMin: z.number().int().min(5).max(180) }), (ctx, i) =>
  focus.startSession(ctx, i),
);
export const pauseFocus = action(z.object({ paused: z.boolean() }), (ctx, i) => focus.setPaused(ctx, i.paused));
export const finishFocus = action(z.object({ accomplished: z.string().trim().max(500) }), async (ctx, i) => {
  const { minutes } = await focus.finishSession(ctx, i);
  // Not an error: the timer has stopped, and the page must show that.
  if (!minutes) return "Under a minute, so nothing was logged.";
  return (await earned(ctx)) ?? `${minutes} min logged`;
});
export const discardFocus = action(z.object({}), (ctx) => focus.discardSession(ctx));
export const logFocus = action(
  z.object({ day: zDay, minutes: z.number().int().min(1, "Use at least 1 minute.").max(600), taskId: zId.nullable(), accomplished: z.string().trim().max(500) }),
  (ctx, i) => focus.logSession(ctx, i),
);
export const deleteFocus = action(byId, (ctx, i) => focus.deleteSession(ctx, i.id));
export const logDistraction = action(
  z.object({ label: z.string().trim().min(1, "Say what it was.").max(60), minutes: z.number().int().min(0).max(600) }),
  (ctx, i) => focus.logDistraction(ctx, i),
);
export const deleteDistraction = action(byId, async (ctx, i) => {
  await focus.deleteDistraction(ctx, i.id);
});

// Goals
export const createGoal = action(zGoal, (ctx, i) => goals.createGoal(ctx, i));
export const editGoal = action(z.object({ id: zId, goal: zGoal }), (ctx, i) => goals.updateGoal(ctx, i.id, i.goal));
export const setGoalStatus = action(z.object({ id: zId, status: z.enum(["active", "done", "archived"]) }), async (ctx, i) => {
  await goals.setGoalStatus(ctx, i.id, i.status);
  if (i.status === "done") return earned(ctx);
});
export const deleteGoal = action(byId, async (ctx, i) => {
  await goals.deleteGoal(ctx, i.id);
});
export const addMilestone = action(
  z.object({ goalId: zId, title: z.string().trim().min(1, "Name the milestone.").max(200), dueDate: zDay.nullable() }),
  (ctx, i) => goals.addMilestone(ctx, i.goalId, i.title, i.dueDate),
);
export const setMilestone = action(z.object({ id: zId, done: z.boolean() }), (ctx, i) => goals.setMilestoneDone(ctx, i.id, i.done));
export const deleteMilestone = action(byId, async (ctx, i) => {
  await goals.deleteMilestone(ctx, i.id);
});
export const logProgress = action(
  z.object({ goalId: zId, amount: z.number().min(-1e9).max(1e9).refine((n) => n !== 0, "Enter an amount.") }),
  (ctx, i) => goals.logProgress(ctx, i.goalId, i.amount),
);
export const deleteProgress = action(byId, async (ctx, i) => {
  await goals.deleteProgress(ctx, i.id);
});

// Weekly review
export const saveWeekNote = action(
  z.object({ weekStart: zDay, reflection: z.string().trim().max(3000), nextFocus: z.string().trim().max(500) }),
  (ctx, { weekStart, ...note }) => insights.saveWeekNote(ctx, weekStart, note),
);

// Settings
export const saveSettings = action(zSettings, async (ctx, i) => {
  await account.updateSettings(ctx, i);
});
export const saveWeights = action(zWeights.nullable(), async (ctx, i) => {
  await account.updateWeights(ctx, i);
});
export const saveCategory = action(
  z.object({ id: zId.optional(), name: z.string().trim().min(1, "Give it a name.").max(40), color: z.number().int().min(0).max(7) }),
  (ctx, i) => account.saveCategory(ctx, i),
);
export const removeCategory = action(byId, async (ctx, i) => {
  await account.removeCategory(ctx, i.id);
});

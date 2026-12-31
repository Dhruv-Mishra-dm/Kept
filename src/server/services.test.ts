import { beforeAll, describe, expect, it } from "vitest";
import { migrateTestDb, person } from "./testing";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { computeScore } from "@/domain/scoring";
import { ensureOwner, exportAll, updateSettings } from "./account";
import { checkAchievements } from "./achievements";
import { finishSession, logSession, setPaused, startSession } from "./focus";
import { addMilestone, createGoal, listGoals, logProgress, setGoalStatus, setMilestoneDone, updateGoal } from "./goals";
import { createHabit, listHabits, logHabit } from "./habits";
import { getAnalytics, getKeptRate, getPatterns, getRecords, getStreak, getWeek } from "./insights";
import { saveReview } from "./journal";
import { addToPlan, arrangePlan, commitPlan, getLeftovers, getPlan, moveItem, removeFromPlan, reopenPlan, setRest } from "./plan";
import { liveScore, rollover, scoresBetween, storedScore } from "./score";
import { getCalendar } from "./calendar";
import { createTask, createTasks, deleteTask, duplicateTask, getTask, listTasks, setTaskDone, updateTask } from "./tasks";
import { getLevel, recentXp } from "./xp";

beforeAll(migrateTestDb);

// 09:00 in India on the given June day.
const morning = (d: number) => `2026-06-${String(d).padStart(2, "0")}T03:30:00Z`;
const night = (d: number) => `2026-06-${String(d).padStart(2, "0")}T17:00:00Z`;

async function planned(ctx: Awaited<ReturnType<Awaited<ReturnType<typeof person>>>>, specs: { importance: number; top?: boolean; estimateMin?: number }[]) {
  const tasks = [];
  for (const [i, s] of specs.entries()) {
    tasks.push(await createTask(ctx, { title: `Task ${i + 1}`, importance: s.importance, estimateMin: s.estimateMin }, { day: ctx.today }));
  }
  const { items } = await getPlan(ctx, ctx.today);
  const idOf = (taskId: string) => items.find((r) => r.item.taskId === taskId)!.item.id;
  await arrangePlan(ctx, ctx.today, items.map((r) => r.item.id), tasks.filter((_, i) => specs[i].top).map((t) => idOf(t.id)));
  await commitPlan(ctx);
  return { tasks, idOf };
}

describe("XP cannot be paid twice", () => {
  it("survives repeated and simultaneous completion", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const task = await createTask(ctx, { title: "Write report", importance: 3 });
    await Promise.all(Array.from({ length: 8 }, () => setTaskDone(ctx, task.id, true)));
    expect((await getLevel(ctx)).total).toBe(20);
    await setTaskDone(ctx, task.id, false);
    expect((await getLevel(ctx)).total).toBe(0);
    await setTaskDone(ctx, task.id, true);
    await setTaskDone(ctx, task.id, true);
    expect((await getLevel(ctx)).total).toBe(20);
    expect(await recentXp(ctx)).toHaveLength(1);
  });

  it("caps low-importance tasks at five a day, even through undo and redo", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const ids = [];
    for (let i = 0; i < 12; i++) ids.push((await createTask(ctx, { title: `t${i}`, importance: 1 })).id);
    for (const id of ids) await setTaskDone(ctx, id, true);
    for (const id of ids) await setTaskDone(ctx, id, false);
    for (const id of ids) await setTaskDone(ctx, id, true);
    expect((await getLevel(ctx)).total).toBe(10);
  });

  it("pays a habit once a day and takes it back when unticked", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const habitId = await createHabit(ctx, { title: "Read", kind: "build", schedule: "days", difficulty: 2 });
    const log = (state: "done" | "clear") => logHabit(ctx, { habitId, day: ctx.today, state });
    await Promise.all([log("done"), log("done"), log("done")]);
    expect((await getLevel(ctx)).total).toBe(5);
    await log("clear");
    expect((await getLevel(ctx)).total).toBe(0);
  });

  it("pays for closing a day once, however often it is saved", async () => {
    const at = await person(morning(1));
    const ctx = await at(night(1));
    for (let i = 0; i < 3; i++) await saveReview(ctx, { day: ctx.today, moment: `v${i}` }, true);
    expect((await getLevel(ctx)).total).toBe(10);
  });
});

describe("the plan is a promise", () => {
  it("does not improve when a missed task is dropped, moved, downgraded or deleted", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const { tasks, idOf } = await planned(ctx, [
      { importance: 3, top: true }, { importance: 3, top: true }, { importance: 2 }, { importance: 2 }, { importance: 2 },
    ]);
    await setTaskDone(ctx, tasks[0].id, true);
    const before = (await liveScore(ctx, ctx.today)).result.score;
    await moveItem(ctx, idOf(tasks[1].id), "2026-06-02");
    await removeFromPlan(ctx, idOf(tasks[2].id));
    await updateTask(ctx, tasks[3].id, { title: "tiny", importance: 1 });
    await deleteTask(ctx, tasks[4].id);
    expect((await liveScore(ctx, ctx.today)).result.score).toBe(before);
  });

  it("commits itself when the first planned task is finished, and marks later work as late", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const a = await createTask(ctx, { title: "a" }, { day: ctx.today });
    await createTask(ctx, { title: "b" }, { day: ctx.today });
    expect((await getPlan(ctx, ctx.today)).committed).toBe(false);
    await setTaskDone(ctx, a.id, true);
    await createTask(ctx, { title: "c" }, { day: ctx.today });
    const plan = await getPlan(ctx, ctx.today);
    expect(plan.committed).toBe(true);
    expect(plan.items.map((r) => [r.item.title, r.item.late])).toEqual([["a", false], ["b", false], ["c", true]]);
    await expect(reopenPlan(ctx)).rejects.toThrow("already finished");
  });

  it("refuses four top tasks and low-importance top tasks", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    for (let i = 0; i < 4; i++) await createTask(ctx, { title: `${i}`, importance: i === 0 ? 1 : 2 }, { day: ctx.today });
    const ids = (await getPlan(ctx, ctx.today)).items.map((r) => r.item.id);
    await expect(arrangePlan(ctx, ctx.today, ids, ids)).rejects.toThrow("Three is the limit");
    await expect(arrangePlan(ctx, ctx.today, ids, [ids[0]])).rejects.toThrow("low-importance");
  });

  it("asks about leftovers once, and counts the postponement", async () => {
    const at = await person(morning(1));
    const { tasks } = await planned(await at(morning(1)), [{ importance: 3, top: true }]);
    const next = await at(morning(2));
    await rollover(next);
    const left = await getLeftovers(next);
    expect(left.map((l) => l.task.id)).toEqual([tasks[0].id]);
    await moveItem(next, left[0].item.id, next.today);
    expect(await getLeftovers(next)).toEqual([]);
    expect((await getTask(next, tasks[0].id))!.task.postponeCount).toBe(1);
    expect((await getPlan(next, next.today)).items).toHaveLength(1);
  });

  it("never scores a draft nobody committed to", async () => {
    const at = await person(morning(1));
    const d1 = await at(morning(1));
    const { tasks, idOf } = await planned(d1, [{ importance: 3, top: true }]);
    await moveItem(d1, idOf(tasks[0].id), "2026-06-03"); // then the app stays closed until the 5th
    const d5 = await at(morning(5));
    await rollover(d5);
    expect((await scoresBetween(d5, "2026-06-01", "2026-06-05")).map((r) => r.day)).toEqual(["2026-06-01"]);
    expect((await getLeftovers(d5)).map((l) => l.task.id)).toEqual([tasks[0].id]);
  });

  it("lets yesterday's draft count once something on it is ticked off", async () => {
    const at = await person(morning(1));
    const d1 = await at(morning(1));
    const task = await createTask(d1, { title: "a", importance: 3 }, { day: d1.today });
    const d2 = await at(morning(2));
    await rollover(d2);
    expect(await storedScore(d2, "2026-06-01")).toBeUndefined();
    await setTaskDone(d2, task.id, true, { day: "2026-06-01" });
    expect(await storedScore(d2, "2026-06-01")).toMatchObject({ kind: "scored", score: 77 });
  });

  it("forgets an off-plan task that was ticked by mistake", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const task = await createTask(ctx, { title: "a", importance: 3 });
    await setTaskDone(ctx, task.id, true);
    await setTaskDone(ctx, task.id, false);
    expect((await getPlan(ctx, ctx.today)).items).toEqual([]);
    await addToPlan(ctx, task.id, ctx.today);
    await commitPlan(ctx);
    expect((await getPlan(ctx, ctx.today)).items[0].item.late).toBe(false);
  });

  it("can bring a moved task back the same day", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const { tasks, idOf } = await planned(ctx, [{ importance: 2 }]);
    await moveItem(ctx, idOf(tasks[0].id), "2026-06-03");
    await addToPlan(ctx, tasks[0].id, ctx.today);
    expect((await getPlan(ctx, ctx.today)).items[0].item.outcome).toBe("open");
  });
});

describe("scores are history", () => {
  it("stores one score per day on the next visit and can recompute each from its inputs", async () => {
    const at = await person(morning(1));
    const d1 = await at(morning(1));
    const { tasks } = await planned(d1, [{ importance: 3, top: true, estimateMin: 60 }, { importance: 2 }]);
    await setTaskDone(d1, tasks[0].id, true, { actualMin: 90 });
    const live = (await liveScore(d1, d1.today)).result;
    expect(await storedScore(d1, d1.today)).toBeUndefined();

    const d5 = await at(morning(5));
    await Promise.all([rollover(d5), rollover(d5), rollover(d5)]); // three tabs at once
    const rows = await scoresBetween(d5, "2026-06-01", "2026-06-05");
    expect(rows.map((r) => [r.day, r.revision, r.score])).toEqual([["2026-06-01", 1, live.score]]);
    for (const r of rows) expect(computeScore(r.inputs)).toEqual(r.result);
  });

  it("adds a revision when yesterday is corrected, and seals the day before", async () => {
    const at = await person(morning(1));
    const { tasks } = await planned(await at(morning(1)), [{ importance: 3, top: true }]);
    const d2 = await at(morning(2));
    await rollover(d2);
    expect((await storedScore(d2, "2026-06-01"))!.score).toBe(0);
    await setTaskDone(d2, tasks[0].id, true, { day: "2026-06-01" });
    // Priorities 30/30 and plan 20/20, but none of the 120-minute focus target (0/15): 50 of 65.
    expect(await storedScore(d2, "2026-06-01")).toMatchObject({ revision: 2, score: 77 });
    const d3 = await at(morning(3));
    await expect(setTaskDone(d3, tasks[0].id, false, { day: "2026-06-01" })).rejects.toThrow("sealed");
    await expect(setRest(d3, "2026-06-01", true)).rejects.toThrow("sealed");
  });

  it("corrects yesterday by yesterday's rules, not by settings changed since", async () => {
    const at = await person(morning(1));
    const { tasks } = await planned(await at(morning(1)), [{ importance: 3, top: true }]);
    await rollover(await at(morning(2)));
    const d2 = await at(morning(2));
    await updateSettings(d2, { focusTargetMin: 0 });
    await setTaskDone(await at(morning(2)), tasks[0].id, true, { day: "2026-06-01" });
    expect(await storedScore(d2, "2026-06-01")).toMatchObject({ revision: 2, score: 77 }); // focus still counts, 0 of 15
  });

  it("does not change a sealed score when an old habit day is filled in", async () => {
    const at = await person(morning(1));
    const d1 = await at(morning(1));
    const habitId = await createHabit(d1, { title: "Read", kind: "build", schedule: "days" });
    const { tasks } = await planned(d1, [{ importance: 2 }]);
    await setTaskDone(d1, tasks[0].id, true);
    const d5 = await at(morning(5));
    await rollover(d5);
    const sealed = await storedScore(d5, "2026-06-01");
    await logHabit(d5, { habitId, day: "2026-06-01", state: "done" });
    expect(await storedScore(d5, "2026-06-01")).toEqual(sealed);
    expect((await listHabits(d5))[0].summary.last7.kept).toBe(1);
    expect((await getLevel(d5)).total).toBe(10); // no XP for filling in history
  });

  it("keeps an old rest day when the weekly rest setting changes later", async () => {
    const at = await person(morning(7)); // Sunday
    const d = await at(morning(7));
    await db.update(schema.settings).set({ restWeekdays: [0] }).where(eq(schema.settings.userId, d.userId));
    await planned(await at(morning(7)), [{ importance: 2 }]);
    await rollover(await at(morning(8)));
    await db.update(schema.settings).set({ restWeekdays: [] }).where(eq(schema.settings.userId, d.userId));
    expect(await storedScore(d, "2026-06-07")).toMatchObject({ kind: "rest", score: null });
    expect((await getAnalytics(await at(morning(9)), { from: "2026-06-01", to: "2026-06-09" })).average).toBeNull();
  });

  it("leaves unused days empty instead of scoring them zero", async () => {
    const at = await person(morning(1));
    await createHabit(await at(morning(1)), { title: "Read", kind: "build", schedule: "days" });
    const d9 = await at(morning(9));
    await rollover(d9);
    expect(await scoresBetween(d9, "2026-06-01", "2026-06-09")).toEqual([]);
  });

  it("files a task finished at 1am under the day that is ending", async () => {
    const at = await person(morning(1));
    const late = await at("2026-06-01T19:30:00Z"); // 01:00 on the 2nd in India
    expect(late.today).toBe("2026-06-01");
  });
});

describe("repeating tasks", () => {
  it("creates one occurrence per date, carries edits forward and never piles up", async () => {
    const at = await person(morning(1));
    const d1 = await at(morning(1));
    const first = await createTask(d1, { title: "Stretch", rule: { type: "daily", every: 1 }, tags: ["body"] });
    await updateTask(d1, first.id, { title: "Stretch 10 min", rule: { type: "daily", every: 1 }, tags: ["body"] });
    const d5 = await at(morning(5));
    await Promise.all([rollover(d5), rollover(d5)]);
    const open = await listTasks(d5, { view: "open" });
    expect(open.map((r) => [r.task.title, r.task.occurrenceDate])).toEqual([["Stretch 10 min", "2026-06-05"]]);
    const detail = await getTask(d5, open[0].task.id);
    expect(detail!.tags).toEqual(["body"]);
    expect(detail!.history.map((h) => h.status)).toEqual(["open", "missed"]);
  });

  it("starts on a matching date when a repeat is added to an existing task", async () => {
    const at = await person(morning(4)); // Thursday
    const ctx = await at(morning(4));
    const t = await createTask(ctx, { title: "Laundry" });
    await updateTask(ctx, t.id, { title: "Laundry", rule: { type: "weekly", weekdays: [1] } });
    expect((await getTask(ctx, t.id))!.task).toMatchObject({ occurrenceDate: "2026-06-08", startDate: "2026-06-08", dueDate: "2026-06-08" });
  });

  it("does not bring back a deleted occurrence, and stops when asked", async () => {
    const at = await person(morning(1)); // Monday
    const d1 = await at(morning(1));
    const t = await createTask(d1, { title: "Laundry", rule: { type: "weekly", weekdays: [1] } });
    await deleteTask(d1, t.id);
    const d3 = await at(morning(3));
    await rollover(d3);
    expect(await listTasks(d3, { view: "open" })).toEqual([]);
    const d8 = await at(morning(8));
    await rollover(d8);
    const [again] = await listTasks(d8, { view: "open" });
    expect(again.task.occurrenceDate).toBe("2026-06-08");
    await deleteTask(d8, again.task.id, { stopRepeating: true });
    const d16 = await at(morning(16));
    await rollover(d16);
    expect(await listTasks(d16, { view: "open" })).toEqual([]);
  });
});

describe("one user cannot reach another's data", () => {
  it("hides, refuses and ignores foreign ids", async () => {
    const alice = await (await person(morning(1)))(morning(1));
    const bob = await (await person(morning(1)))(morning(1));
    const secret = await createTask(alice, { title: "Private" }, { day: alice.today });
    const goalId = await createGoal(alice, { title: "Alice goal", horizon: "long", progressMode: "work" });
    const habitId = await createHabit(alice, { title: "Alice habit", kind: "build", schedule: "days" });
    const planId = (await getPlan(alice, alice.today)).items[0].item.id;
    const [category] = await db.select().from(schema.categories).where(eq(schema.categories.userId, alice.userId));

    expect(await getTask(bob, secret.id)).toBeNull();
    expect(await listTasks(bob, { view: "open" })).toEqual([]);
    for (const attempt of [
      () => setTaskDone(bob, secret.id, true),
      () => updateTask(bob, secret.id, { title: "hacked" }),
      () => deleteTask(bob, secret.id),
      () => duplicateTask(bob, secret.id),
      () => addToPlan(bob, secret.id, bob.today),
      () => removeFromPlan(bob, planId),
      () => moveItem(bob, planId, "drop"),
      () => createTask(bob, { title: "x", categoryId: category.id }),
      () => createTask(bob, { title: "x", goalId }),
      () => createHabit(bob, { title: "x", kind: "build", schedule: "days", goalId }),
      () => logHabit(bob, { habitId, day: bob.today, state: "done" }),
      () => logProgress(bob, goalId, 5),
      () => addMilestone(bob, goalId, "x", null),
      () => startSession(bob, { taskId: secret.id, plannedMin: 25 }),
      () => updateGoal(bob, goalId, { title: "hacked", horizon: "long", progressMode: "work" }),
    ]) {
      await expect(attempt()).rejects.toThrow();
    }
    await setGoalStatus(bob, goalId, "done");
    expect((await listGoals(alice))[0].goal.status).toBe("active");
    expect((await getTask(alice, secret.id))!.task.title).toBe("Private");
    expect(JSON.stringify(await exportAll(bob))).not.toContain("Private");
    expect(JSON.stringify(await exportAll(alice))).toContain("Private");
  });
});

describe("habits", () => {
  it("allows two reserve days a month", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(5));
    const habitId = await createHabit(ctx, { title: "Run", kind: "build", schedule: "days" });
    await logHabit(ctx, { habitId, day: "2026-06-03", state: "reserve" });
    await logHabit(ctx, { habitId, day: "2026-06-04", state: "reserve" });
    await expect(logHabit(ctx, { habitId, day: "2026-06-05", state: "reserve" })).rejects.toThrow("reserve");
    await logHabit(ctx, { habitId, day: "2026-06-04", state: "reserve" }); // repeating is harmless
  });
  it("refuses the future", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const habitId = await createHabit(ctx, { title: "Run", kind: "build", schedule: "days" });
    await expect(logHabit(ctx, { habitId, day: "2026-06-02", state: "done" })).rejects.toThrow("hasn't happened");
  });
});

describe("focus", () => {
  it("runs one session at a time and leaves pauses out", async () => {
    const at = await person(morning(1));
    const task = await createTask(await at(morning(1)), { title: "Deep work" });
    const starts = await Promise.allSettled([1, 2, 3].map(async () => startSession(await at("2026-06-01T04:00:00Z"), { taskId: task.id, plannedMin: 50 })));
    expect(starts.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    await setPaused(await at("2026-06-01T04:20:00Z"), true);
    await setPaused(await at("2026-06-01T04:50:00Z"), false);
    const end = await at("2026-06-01T05:10:00Z");
    expect(await finishSession(end, { accomplished: "Draft" })).toEqual({ minutes: 40 });
    expect((await getLevel(end)).total).toBe(8);
    await setTaskDone(end, task.id, true);
    expect((await getTask(end, task.id))!.task.actualMin).toBe(40);
  });
  it("does not turn a forgotten timer into a 14-hour record", async () => {
    const at = await person(morning(1));
    await startSession(await at("2026-06-01T04:00:00Z"), { plannedMin: 25 });
    expect(await finishSession(await at("2026-06-01T18:00:00Z"), { accomplished: "" })).toEqual({ minutes: 40 });
  });
  it("stops paying at the daily target", async () => {
    const at = await person(morning(1));
    const ctx = await at(night(1));
    for (let i = 0; i < 4; i++) await logSession(ctx, { day: ctx.today, minutes: 60, accomplished: "" });
    expect((await getLevel(ctx)).total).toBe(24); // 120 minutes, not 240
  });
});

describe("goals", () => {
  it("works out progress from milestones, tasks and sub-goals", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    const top = await createGoal(ctx, { title: "Get an internship", horizon: "long", progressMode: "work" });
    const sub = await createGoal(ctx, { title: "150 problems", horizon: "month", progressMode: "number", targetValue: 150, unit: "problems", parentId: top });
    await addMilestone(ctx, top, "Resume", null);
    await logProgress(ctx, sub, 75);
    const progress = async () => (await listGoals(ctx)).map((g) => [g.goal.title, g.progress]);
    expect(Object.fromEntries(await progress())).toEqual({ "Get an internship": 0.25, "150 problems": 0.5 });
    const milestone = (await listGoals(ctx)).find((g) => g.goal.id === top)!.milestones[0];
    await setMilestoneDone(ctx, milestone.id, true);
    await setMilestoneDone(ctx, milestone.id, true);
    expect(Object.fromEntries(await progress())["Get an internship"]).toBe(0.75);
    expect((await getLevel(ctx)).total).toBe(30);
    await expect(updateGoal(ctx, top, { title: "x", horizon: "long", progressMode: "work", parentId: sub })).rejects.toThrow("under itself");
  });
});

it("tells a coherent story over three weeks", async () => {
  const at = await person(morning(1));
  const setup = await at(morning(1));
  const habitId = await createHabit(setup, { title: "Read", kind: "build", schedule: "days" });
  for (let d = 1; d <= 21; d++) {
    const ctx = await at(morning(d));
    await rollover(ctx);
    if (d === 10) { await setRest(ctx, ctx.today, true); continue; }
    const { tasks } = await planned(ctx, [{ importance: 3, top: true, estimateMin: 60 }, { importance: 2, estimateMin: 60 }]);
    await setTaskDone(ctx, tasks[0].id, true, { actualMin: 90 });
    if (d % 2) await setTaskDone(ctx, tasks[1].id, true, { actualMin: 60 });
    if (d % 7) await logHabit(ctx, { habitId, day: ctx.today, state: "done" });
    await saveReview(await at(night(d)), { day: ctx.today, mood: 4 }, true);
  }
  const ctx = await at(morning(22));
  await rollover(ctx);
  const scores = await scoresBetween(ctx, "2026-06-01", "2026-06-22");
  expect(scores).toHaveLength(21);
  for (const r of scores) expect(computeScore(r.inputs)).toEqual(r.result);
  expect(await getStreak(ctx)).toBe(20); // the rest day neither counts nor breaks
  const kept = await getKeptRate(ctx);
  expect(kept.parts.tops).toEqual({ kept: 20, made: 20 });
  expect(kept.parts.plans).toEqual({ kept: 20, made: 20 });
  expect(kept.value).toBeGreaterThan(90);
  const week = await getWeek(ctx, "2026-06-15");
  expect(week.tops).toEqual({ kept: 7, made: 7 });
  expect(week.plannedMin).toBe(840);
  // 20 top tasks took 90 min against 60, and the 11 on odd days were exact: exp(20 * ln 1.5 / 31).
  expect((await getPatterns(ctx)).bias).toEqual([{ category: "No category", ratio: 1.3, n: 31 }]);
  expect((await getRecords(ctx)).streak).toMatchObject({ title: "Read" });
  const fresh = await checkAchievements(ctx);
  expect(fresh).toEqual(expect.arrayContaining(["First day closed", "A planned week", "Seven in a row", "Proper rest"]));
  expect(fresh).not.toContain("Thirty in a row");
  expect(await checkAchievements(ctx)).toEqual([]);
});

it("removes everything when the account is deleted", async () => {
  const ctx = await (await person(morning(1)))(morning(1));
  await createTask(ctx, { title: "x", tags: ["a"] }, { day: ctx.today });
  await createHabit(ctx, { title: "y", kind: "build", schedule: "days" });
  await db.delete(schema.user).where(eq(schema.user.id, ctx.userId));
  expect(await db.$count(schema.tasks, eq(schema.tasks.userId, ctx.userId))).toBe(0);
  expect(await db.$count(schema.planItems, and(eq(schema.planItems.userId, ctx.userId)))).toBe(0);
});

describe("tasks scheduled ahead", () => {
  const plan = async (ctx: Parameters<typeof getPlan>[0]) => (await getPlan(ctx, ctx.today)).items.map((r) => [r.item.title, r.item.startMin]);

  it("appear on their own day by themselves, in order of time", async () => {
    const at = await person(morning(1));
    await createTasks(await at(morning(1)), [
      { title: "Evening run", dueDate: "2026-06-03", startDate: "2026-06-03", startMin: 1080 },
      { title: "Any time", dueDate: "2026-06-03", startDate: "2026-06-03" },
      { title: "Early call", dueDate: "2026-06-03", startDate: "2026-06-03", startMin: 420 },
      { title: "Later", dueDate: "2026-06-04", startDate: "2026-06-04" },
    ]);
    const before = await at(morning(2));
    await rollover(before);
    expect(await plan(before)).toEqual([]);
    const ctx = await at(morning(3));
    await rollover(ctx);
    expect(await plan(ctx)).toEqual([["Early call", 420], ["Evening run", 1080], ["Any time", null]]);
    // Taking one off the plan is a decision, so it does not come back on the next page load.
    await removeFromPlan(ctx, (await getPlan(ctx, ctx.today)).items[2].item.id);
    await rollover(await at(night(3)));
    expect(await plan(ctx)).toHaveLength(2);
  });

  it("go straight onto the plan when they are for today, and follow a change of date or time", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    await createTasks(ctx, [{ title: "Now", dueDate: ctx.today }, { title: "Soon", dueDate: "2026-06-05" }]);
    expect(await plan(ctx)).toEqual([["Now", null]]);
    const [now, soon] = ["Now", "Soon"].map(async (t) => (await listTasks(ctx, { view: "open" })).find((r) => r.task.title === t)!.task.id);
    await updateTask(ctx, await soon, { title: "Soon", dueDate: ctx.today, startMin: 600 });
    await updateTask(ctx, await now, { title: "Now", dueDate: "2026-06-09" });
    expect(await plan(ctx)).toEqual([["Soon", 600]]);
    await updateTask(ctx, await soon, { title: "Soon", dueDate: ctx.today, startMin: 660 });
    expect(await plan(ctx)).toEqual([["Soon", 660]]);
  });

  it("wait for their new day when the date is changed", async () => {
    const ctx = await (await person(morning(1)))(morning(1));
    await createTasks(ctx, [{ title: "Exam", dueDate: "2026-07-15", startDate: "2026-07-15" }]);
    const [{ task }] = await listTasks(ctx, { view: "later" });
    await updateTask(ctx, task.id, { title: "Exam", dueDate: "2026-06-20", startDate: "2026-07-15" });
    expect((await getTask(ctx, task.id))!.task).toMatchObject({ dueDate: "2026-06-20", startDate: "2026-06-20" });
  });

  it("never hide something urgent behind a long list", async () => {
    const ctx = await (await person(morning(1)))(morning(1));
    await createTasks(ctx, [{ title: "Urgent", importance: 4, dueDate: "2026-06-02" }]);
    await createTasks(ctx, Array.from({ length: 300 }, (_, i) => ({ title: `Idea ${i}`, importance: 1 })));
    const rows = await listTasks(ctx, { view: "open" }, 200);
    expect(rows).toHaveLength(200);
    expect(rows[0].task.title).toBe("Urgent");
  });

  it("are saved together or not at all", async () => {
    const ctx = await (await person(morning(1)))(morning(1));
    await expect(createTasks(ctx, [{ title: "Good" }, { title: "Bad", categoryId: "not-mine" }])).rejects.toThrow();
    expect(await db.$count(schema.tasks, eq(schema.tasks.userId, ctx.userId))).toBe(0);
  });

  it("show on the calendar, with repeats drawn for the whole year", async () => {
    const at = await person(morning(1));
    const ctx = await at(morning(1));
    await createTasks(ctx, [
      { title: "Exam", dueDate: "2027-03-15", startMin: 600 },
      { title: "Gym", dueDate: "2027-01-01", startMin: 360, rule: { type: "weekly", weekdays: [1, 5] } },
    ]);
    const march = await getCalendar(ctx, "2027-03-01", "2027-03-31");
    expect(march.filter((e) => e.title === "Exam")).toMatchObject([{ day: "2027-03-15", startMin: 600, repeats: false, ahead: false }]);
    expect(march.filter((e) => e.title === "Gym").map((e) => e.day)).toEqual([
      "2027-03-01", "2027-03-05", "2027-03-08", "2027-03-12", "2027-03-15", "2027-03-19", "2027-03-22", "2027-03-26", "2027-03-29",
    ]);
    const january = (await getCalendar(ctx, "2027-01-01", "2027-01-08")).filter((e) => e.title === "Gym");
    expect(january.map((e) => [e.day, e.ahead])).toEqual([["2027-01-01", false], ["2027-01-04", true], ["2027-01-08", true]]);
    const first = await at("2027-01-01T03:30:00Z");
    await rollover(first);
    expect(await plan(first)).toEqual([["Gym", 360]]);
    // The next occurrence keeps its time.
    const next = await at("2027-01-04T03:30:00Z");
    await rollover(next);
    expect(await plan(next)).toEqual([["Gym", 360]]);
  });
});

it("finds or creates the one person the app belongs to, with a day that runs from midnight", async () => {
  await db.delete(schema.user);
  const made = await ensureOwner("Asia/Kolkata");
  expect(await ensureOwner("Europe/Paris")).toBe(made);
  expect(await db.$count(schema.user)).toBe(1);
  expect(await db.query.settings.findFirst()).toMatchObject({ userId: made, timezone: "Asia/Kolkata", dayStartHour: 0 });
  // An account left over from before, never set up, is taken over instead of adding a second.
  for (const table of [schema.settings, schema.categories, schema.metrics]) await db.delete(table);
  expect(await ensureOwner("Asia/Kolkata")).toBe(made);
  expect(await db.$count(schema.settings)).toBe(1);
});

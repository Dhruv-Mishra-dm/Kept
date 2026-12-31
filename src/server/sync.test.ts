import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "kept-sync-")).replaceAll("\\", "/");
let files = 0;
// libSQL can crash the process when an open database is garbage collected. The app has one, for as long as it runs.
const opened: unknown[] = [];

/** A device: its own database file and its own copy of every module. */
async function load(file: string) {
  process.env.DATABASE_URL = `file:${file}`;
  delete (globalThis as { keptDb?: unknown }).keptDb;
  vi.resetModules();
  const { db, schema } = await import("@/db");
  opened.push(db.$client);
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  await db.run(sql`pragma journal_mode = wal`);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [account, context, focus, goals, habits, journal, plan, score, sync, tasks, xp] = await Promise.all([
    import("./account"), import("./context"), import("./focus"), import("./goals"), import("./habits"), import("./journal"),
    import("./plan"), import("./score"), import("./sync"), import("./tasks"), import("./xp"),
  ]);
  await sync.installSync();
  /** Opens the app at this moment, as every page and action does. */
  const at = async (iso: string) => {
    const ctx = (await context.loadCtx(await account.ensureOwner("Asia/Kolkata"), new Date(iso)))!;
    await score.rollover(ctx);
    return ctx;
  };
  return { file, db, schema, at, account, focus, goals, habits, journal, plan, score, sync, tasks, xp };
}
type Device = Awaited<ReturnType<typeof load>>;

async function computer(start: string) {
  vi.useFakeTimers({ now: new Date(start), toFake: ["Date"] }); // only so the first settings start on that day
  const d = await load(`${dir}/${++files}.db`);
  await d.at(start);
  vi.useRealTimers();
  return d;
}
async function phone(of: Device) {
  const d = await load(`${dir}/${++files}.db`);
  await d.sync.becomeCopy(JSON.parse(JSON.stringify(await of.sync.copyOf(of.db))), { key: "k" });
  return d;
}
const round = async (from: Device, hub: Device, iso: string, full = false) => {
  // As it travels: nothing but text.
  const send = async (offer: unknown) => JSON.parse(JSON.stringify(await hub.sync.answer(await hub.at(iso), JSON.parse(JSON.stringify(offer)))));
  return from.sync.swap(await from.at(iso), send, full);
};

/** Everything that should be the same on every device. */
async function contents(d: Device) {
  const out: Record<string, string[]> = {};
  const own: Record<string, string[]> = { settings: ["settledThrough", "createdAt"], habit_logs: ["id", "createdAt"], xp_events: ["id", "createdAt"], achievements: ["createdAt"] };
  const all = { ...(await d.account.exportAll(await d.at(LAST))) } as Record<string, Record<string, unknown>[]>;
  for (const [name, rows] of Object.entries(all)) {
    if (!Array.isArray(rows) || name === "daily_scores") continue;
    out[name] = rows.map((r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !own[name]?.includes(k))))).sort();
  }
  return out;
}
let LAST = "2027-01-05T06:00:00Z";
const sound = async (d: Device) => {
  expect(await d.db.all(sql`pragma foreign_key_check`)).toEqual([]);
  expect(await d.db.query.syncState.findFirst()).toMatchObject({ mode: 0 });
};

// India: 23:00 on the 4th, 07:00 and 09:00 on the 5th.
const LATE = "2027-01-04T17:30:00Z";
const EARLY = "2027-01-05T01:30:00Z";
const NINE = "2027-01-05T03:30:00Z";
const daily = { type: "daily", every: 1 } as const;

describe("two devices", () => {
  it("keeps a tick from last night when the offline phone opens first in the morning", async () => {
    const a = await computer(LATE);
    const task = (await a.tasks.createTasks(await a.at(LATE), [{ title: "Pay the rent", importance: 3, dueDate: "2027-01-04", startDate: "2027-01-04", rule: daily }]));
    expect(task).not.toBeNull();
    const b = await phone(a);
    const [today] = await a.db.query.tasks.findMany();
    await a.tasks.setTaskDone(await a.at(LATE), today.id, true);
    await b.at(EARLY); // offline: marks it missed and makes today's
    expect((await b.db.query.tasks.findMany()).map((t) => t.status).sort()).toEqual(["missed", "open"]);
    await round(b, a, NINE);
    for (const d of [a, b]) {
      const all = await d.db.query.tasks.findMany({ orderBy: (t, { asc }) => asc(t.occurrenceDate) });
      expect(all.map((t) => [t.occurrenceDate, t.status])).toEqual([["2027-01-04", "done"], ["2027-01-05", "open"]]);
      const ctx = await d.at(NINE);
      expect((await d.plan.getPlan(ctx, "2027-01-04")).items[0].item.outcome).toBe("done");
      expect((await d.plan.getPlan(ctx, "2027-01-05")).items).toHaveLength(1);
      expect((await d.xp.getLevel(ctx)).total).toBe(20);
      await sound(d);
    }
    // The phone had already closed the 4th without the tick. Its score is put right.
    const score = async (d: Device) => (await d.score.storedScore(await d.at(NINE), "2027-01-04"))?.score;
    expect(await score(b)).toBe(await score(a));
    expect(await contents(a)).toEqual(await contents(b));
  });

  it("agrees on an old repeat that the phone marked missed after the laptop had stopped the repeat", async () => {
    const BEFORE = "2027-01-03T17:30:00Z";
    const a = await computer(BEFORE);
    await a.tasks.createTasks(await a.at(BEFORE), [{ title: "Pay the rent", importance: 3, dueDate: "2027-01-03", startDate: "2027-01-03", rule: daily }]);
    const ctx = await a.at(LATE);
    const [third, fourth] = await a.db.query.tasks.findMany({ orderBy: (t, { asc }) => asc(t.occurrenceDate) });
    await a.tasks.setTaskDone(ctx, third.id, true);
    await a.tasks.setTaskDone(ctx, third.id, false); // open again, though it is an old one
    const b = await phone(a);
    await a.tasks.deleteTask(ctx, fourth.id, { stopRepeating: true });
    await b.at(EARLY); // offline: does not know that the repeat has stopped
    for (let i = 0; i < 2; i++) await round(b, a, NINE);
    expect(await contents(b)).toEqual(await contents(a));
  });

  it("has the same scored days on both, even after something was deleted before the laptop heard of it", async () => {
    const SIXTH = "2027-01-06T03:30:00Z";
    const a = await computer(LATE);
    const b = await phone(a);
    // A focus session leaves its minutes in the score of the day, and nothing else behind once it is gone.
    const ctx = await b.at(LATE);
    await b.db.insert(b.schema.focusSessions).values({ id: "f", userId: ctx.userId, day: "2027-01-04", startedAt: new Date(LATE), endedAt: new Date(LATE), plannedMin: 25, minutes: 25 });
    await b.at(SIXTH); // the 4th gets its score
    await b.db.delete(b.schema.focusSessions);
    const days = async (d: Device) => (await d.score.scoresBetween(await d.at(SIXTH), "2027-01-01", "2027-01-05")).map((s) => [s.day, s.score]);
    expect(await days(b)).toHaveLength(1);
    // As the phone does it: if the two do not know the same afterwards, everything is swapped.
    expect((await round(b, a, SIXTH)).same).toBe(false);
    expect((await round(b, a, SIXTH, true)).same).toBe(true);
    expect(await days(b)).toEqual(await days(a));
  });

  it("agrees on a rest day that only one of them knew about when the day ended", async () => {
    const a = await computer(LATE);
    await a.journal.saveReview(await a.at(LATE), { day: "2027-01-04", mood: 3, moment: "", wentWell: "", gotInWay: "", lesson: "" }, false); // a line for the day
    const b = await phone(a);
    await b.db.update(b.schema.settings).set({ restWeekdays: [1] }); // Mondays, like the 4th
    await b.at(EARLY);
    await a.at(EARLY);
    for (let i = 0; i < 2; i++) await round(b, a, NINE);
    expect((await a.db.query.days.findMany()).map((d) => [d.day, d.rest])).toEqual((await b.db.query.days.findMany()).map((d) => [d.day, d.rest]));
  });

  it("carries a new name of a repeat forward, even if the phone made today's copy from the old name", async () => {
    const a = await computer(LATE);
    await a.tasks.createTasks(await a.at(LATE), [{ title: "Old", importance: 2, dueDate: "2027-01-04", startDate: "2027-01-04", rule: daily }]);
    const b = await phone(a);
    const [t] = await a.db.query.tasks.findMany();
    await a.tasks.updateTask(await a.at(LATE), t.id, { title: "New", importance: 2, dueDate: "2027-01-04", startDate: "2027-01-04" });
    await b.at(EARLY);
    await a.at(EARLY);
    await round(b, a, NINE);
    for (const d of [a, b]) expect((await d.db.query.tasks.findMany()).map((x) => x.title)).toEqual(["New", "New"]);
  });

  it("does not put back what was taken off today's plan on the other device", async () => {
    const a = await computer(LATE);
    const t = await a.tasks.createTask(await a.at(LATE), { title: "Dentist", importance: 2, dueDate: "2027-01-05" });
    const b = await phone(a);
    const ctx = await a.at(EARLY);
    await a.plan.removeFromPlan(ctx, (await a.plan.getPlan(ctx, "2027-01-05")).items[0].item.id);
    await b.at(EARLY);
    await round(b, a, NINE);
    for (const d of [a, b]) expect((await d.plan.getPlan(await d.at(NINE), "2027-01-05")).items).toHaveLength(0);
    expect((await b.db.query.tasks.findFirst())!.id).toBe(t.id);
  });

  it("merges edits to different fields, and the later one wins on the same field", async () => {
    const a = await computer(NINE);
    const h = await a.habits.createHabit(await a.at(NINE), { title: "Read", kind: "build", schedule: "days" });
    const b = await phone(a);
    await a.habits.renameHabit(await a.at(NINE), h, "Read a chapter");
    await b.habits.updateHabit(await b.at(NINE), h, { title: "Read", kind: "build", schedule: "days", reminder: "21:00" });
    await round(b, a, NINE);
    for (const d of [a, b]) expect(await d.db.query.habits.findFirst()).toMatchObject({ title: "Read a chapter", reminder: "21:00" });
    await a.habits.renameHabit(await a.at(NINE), h, "First");
    await new Promise((r) => setTimeout(r, 40)); // Windows moves its clock on in steps of up to 16 ms
    await b.habits.renameHabit(await b.at(NINE), h, "Second");
    await round(b, a, NINE);
    for (const d of [a, b]) expect((await d.db.query.habits.findFirst())!.title).toBe("Second");
  });

  it("deletes for good, together with what hangs off it, and lets a tick be taken back and given again", async () => {
    const a = await computer(NINE);
    const ctx = await a.at(NINE);
    const h = await a.habits.createHabit(ctx, { title: "Gym", kind: "build", schedule: "days" });
    const t = await a.tasks.createTask(ctx, { title: "Move house", importance: 2 });
    await a.tasks.addSubtask(ctx, t.id, "Boxes");
    const b = await phone(a);
    await b.tasks.addSubtask(await b.at(NINE), t.id, "Van"); // added to a task that is being deleted
    await a.tasks.deleteTask(ctx, t.id);
    for (const state of ["done", "clear", "done"] as const) await a.habits.logHabit(ctx, { habitId: h, day: "2027-01-05", state });
    await round(b, a, NINE);
    await round(b, a, NINE);
    expect((await round(b, a, NINE, true)).same).toBe(true); // nothing left over that would make them compare everything every day
    for (const d of [a, b]) {
      expect(await d.db.query.tasks.findMany()).toEqual([]);
      expect(await d.db.query.subtasks.findMany()).toEqual([]);
      expect(await d.db.query.habitLogs.findMany()).toMatchObject([{ state: "done" }]);
      await sound(d);
    }
    await a.habits.logHabit(ctx, { habitId: h, day: "2027-01-05", state: "clear" });
    await round(b, a, NINE);
    expect(await b.db.query.habitLogs.findMany()).toEqual([]);
  });

  it("agrees when both filled a place that exists only once", async () => {
    const a = await computer(NINE);
    const x = await a.tasks.createTask(await a.at(NINE), { title: "X", importance: 2 }, { day: "2027-01-05" });
    const y = await a.tasks.createTask(await a.at(NINE), { title: "Y", importance: 2 }, { day: "2027-01-05" });
    const b = await phone(a);
    for (const [d, first] of [[a, x], [b, y]] as const) {
      const ctx = await d.at(NINE);
      const { items } = await d.plan.getPlan(ctx, "2027-01-05");
      await d.plan.arrangePlan(ctx, "2027-01-05", items.map((i) => i.item.id), [items.find((i) => i.item.taskId === first.id)!.item.id]);
      await d.account.saveCategory(ctx, { name: "Music", color: 1 });
      await d.focus.startSession(ctx, { taskId: first.id, plannedMin: 25 });
      await d.tasks.updateTask(ctx, first.id, { title: first.title, importance: 2, tags: ["deep"] });
      await new Promise((r) => setTimeout(r, 5));
    }
    await round(b, a, NINE);
    await round(b, a, NINE);
    for (const d of [a, b]) {
      expect((await d.db.query.planItems.findMany()).filter((i) => i.topRank === 1).map((i) => i.title)).toEqual(["Y"]);
      expect((await d.db.query.categories.findMany()).map((c) => c.name).filter((n) => n.startsWith("Music")).sort()).toEqual(["Music", "Music (2)"]);
      expect((await d.db.query.focusSessions.findMany()).filter((s) => !s.endedAt)).toHaveLength(1);
      expect(await d.db.query.tags.findMany()).toHaveLength(1);
      expect(await d.db.query.taskTags.findMany()).toHaveLength(2);
      await sound(d);
    }
    expect(await contents(a)).toEqual(await contents(b));
  });

  it("takes over a swapped top three and one timer after another without mistaking them for a clash", async () => {
    const a = await computer(NINE);
    for (const title of ["X", "Y", "Z"]) await a.tasks.createTask(await a.at(NINE), { title, importance: 2 }, { day: "2027-01-05" });
    const arrange = async (d: Device, titles: string[]) => {
      const ctx = await d.at(NINE);
      const { items } = await d.plan.getPlan(ctx, "2027-01-05");
      const ids = titles.map((t) => items.find((i) => i.item.title === t)!.item.id);
      await d.plan.arrangePlan(ctx, "2027-01-05", items.map((i) => i.item.id), ids);
    };
    const ranks = async (d: Device) => Object.fromEntries((await d.db.query.planItems.findMany()).map((i) => [i.title, i.topRank]));
    await arrange(a, ["X", "Y", "Z"]);
    await a.focus.startSession(await a.at("2027-01-05T03:30:00Z"), { plannedMin: 60 });
    const b = await phone(a);
    for (const order of [["Y", "X", "Z"], ["Z", "Y", "X"], ["X", "Z", "Y"]]) {
      await arrange(b, order);
      await round(b, a, NINE);
      expect(await ranks(a)).toEqual({ [order[0]]: 1, [order[1]]: 2, [order[2]]: 3 });
      expect(await ranks(b)).toEqual(await ranks(a));
    }
    await b.focus.finishSession(await b.at("2027-01-05T03:40:00Z"), { accomplished: "ten" });
    await b.focus.startSession(await b.at("2027-01-05T03:50:00Z"), { plannedMin: 25 });
    await round(b, a, "2027-01-05T03:50:00Z");
    for (const d of [a, b]) expect((await d.db.query.focusSessions.findMany({ orderBy: (s, { asc }) => asc(s.startedAt) })).map((s) => [s.minutes, s.accomplished, !!s.endedAt])).toEqual([[10, "ten", true], [0, "", false]]);
  });

  it("tells a third device how a clash was settled, even when it never saw the clash", async () => {
    const a = await computer(NINE);
    const [b, c] = [await phone(a), await phone(a)];
    await b.focus.startSession(await b.at(NINE), { plannedMin: 25 });
    await round(b, a, NINE);
    await round(c, a, NINE); // everyone knows the first timer
    await a.focus.discardSession(await a.at(NINE));
    await round(c, a, NINE);
    await c.focus.startSession(await c.at("2027-01-05T03:40:00Z"), { plannedMin: 25 });
    await b.focus.setPaused(await b.at("2027-01-05T03:41:00Z"), true);
    await round(c, a, "2027-01-05T03:45:00Z");
    await round(b, a, "2027-01-05T03:45:00Z");
    await c.focus.finishSession(await c.at("2027-01-05T03:50:00Z"), { accomplished: "" });
    for (const d of [c, b, c]) await round(d, a, "2027-01-05T03:51:00Z");
    expect(await contents(b)).toEqual(await contents(a));
    expect(await contents(c)).toEqual(await contents(a));
  });

  it("leaves old scores alone when a habit is deleted, and puts them right when a day was filled in", async () => {
    const a = await computer(LATE);
    const h = await a.habits.createHabit(await a.at(LATE), { title: "Gym", kind: "build", schedule: "days" });
    await a.habits.createHabit(await a.at(LATE), { title: "Read", kind: "build", schedule: "days" });
    await a.habits.logHabit(await a.at(LATE), { habitId: h, day: "2027-01-04", state: "done" });
    const score = async (d: Device, day: string) => (await d.score.storedScore(await d.at("2027-01-07T04:00:00Z"), day))?.score;
    const b = await phone(a);
    const ctx = await b.at("2027-01-06T04:00:00Z");
    await a.at("2027-01-06T04:00:00Z");
    const ticked = await score(a, "2027-01-04"); // one habit of two, just as the 5th will be
    expect(await score(a, "2027-01-05")).toBeUndefined();
    await b.habits.logHabit(ctx, { habitId: h, day: "2027-01-05", state: "done" }); // yesterday, filled in on the phone
    await round(b, a, "2027-01-06T04:00:00Z");
    expect([await score(a, "2027-01-04"), await score(a, "2027-01-05")]).toEqual([ticked, ticked]);
    await b.habits.deleteHabit(ctx, h);
    await round(b, a, "2027-01-06T04:00:00Z");
    for (const d of [a, b]) {
      expect(await d.db.query.habits.findMany()).toHaveLength(1);
      expect([await score(d, "2027-01-04"), await score(d, "2027-01-05")]).toEqual([ticked, ticked]);
    }
  });

  it("keeps the score of a day that was closed on the phone this evening", async () => {
    const a = await computer(LATE);
    const h = await a.habits.createHabit(await a.at(LATE), { title: "Gym", kind: "build", schedule: "days" });
    const b = await phone(a);
    const ctx = await b.at(LATE);
    await b.habits.logHabit(ctx, { habitId: h, day: "2027-01-04", state: "done" });
    await b.journal.saveReview(ctx, { day: "2027-01-04", mood: 4, moment: "", wentWell: "", gotInWay: "", lesson: "" }, true);
    const score = async (d: Device) => (await d.score.storedScore(await d.at(LATE), "2027-01-04"))?.score;
    const closed = await score(b);
    expect(closed).toBeGreaterThan(0);
    await round(b, a, LATE);
    expect([await score(a), await score(b)]).toEqual([closed, closed]);
  });

  it("drops the phone's score of today if the laptop closed the same day with nothing done", async () => {
    const a = await computer(LATE);
    const b = await phone(a);
    const review = { day: "2027-01-04", mood: 3, moment: "", wentWell: "", gotInWay: "", lesson: "" };
    const ctx = await b.at(LATE);
    await b.db.insert(b.schema.focusSessions).values({ id: "f", userId: ctx.userId, day: "2027-01-04", startedAt: new Date(LATE), endedAt: new Date(LATE), plannedMin: 25, minutes: 25 });
    await b.journal.saveReview(ctx, review, true);
    await b.db.delete(b.schema.focusSessions);
    await new Promise((r) => setTimeout(r, 20));
    await a.journal.saveReview(await a.at(LATE), { ...review, mood: 5 }, true);
    const score = async (d: Device) => (await d.score.storedScore(await d.at(LATE), "2027-01-04")) ?? null;
    expect([await score(a), await score(b)]).toEqual([null, expect.anything()]);
    if (!(await round(b, a, LATE)).same) expect((await round(b, a, LATE, true)).same).toBe(true);
    expect([await score(a), await score(b)]).toEqual([null, null]);
  });

  it("gives repeats an id that can be part of an address", async () => {
    const a = await computer(LATE);
    await a.tasks.createTasks(await a.at(LATE), [{ title: "Daily", importance: 2, dueDate: "2027-01-04", startDate: "2027-01-04", rule: daily }]);
    await a.at(NINE);
    const tasks = await a.db.query.tasks.findMany();
    expect(tasks).toHaveLength(2);
    for (const { id } of tasks) expect(encodeURIComponent(id)).toBe(id);
  });

  it("lets each device follow its own clock", async () => {
    const a = await computer(NINE);
    const b = await phone(a);
    await b.account.updateSettings(await b.at(NINE), { timezone: "Asia/Tokyo", taskLimit: 4 });
    await round(b, a, NINE);
    expect(await a.db.query.settings.findFirst()).toMatchObject({ timezone: "Asia/Kolkata", taskLimit: 4 });
    await round(b, a, NINE, true);
    expect(await b.db.query.settings.findFirst()).toMatchObject({ timezone: "Asia/Tokyo", taskLimit: 4 });
  });

  it("gives everything back to a computer that was put back to an old backup", async () => {
    const a = await computer(NINE);
    const old = await a.sync.copyOf(a.db);
    const b = await phone(a);
    for (const title of ["One", "Two"]) await a.tasks.createTask(await a.at(NINE), { title, importance: 2 });
    await round(b, a, NINE);
    const restored = await load(`${dir}/${++files}.db`);
    await restored.sync.becomeCopy(old, { key: "k" });
    await restored.tasks.createTask(await restored.at(NINE), { title: "Three", importance: 2 });
    await round(b, restored, NINE);
    await round(b, restored, NINE);
    for (const d of [restored, b]) expect((await d.db.query.tasks.findMany()).map((t) => t.title).sort()).toEqual(["One", "Three", "Two"]);
  });

  it("copes with a version of the app that lacks a column or a table", async () => {
    const a = await computer(NINE);
    const b = await phone(a);
    const t = await b.tasks.createTask(await b.at(NINE), { title: "Milk", importance: 3 });
    const older = async (offer: Parameters<typeof a.sync.answer>[1]) => {
      for (const c of offer.changes) if (c.row) delete c.row.difficulty;
      offer.changes.push({ t: "moods", k: '["x"]', row: { id: "x" }, at: { "*": [1, "x"] } });
      return JSON.parse(JSON.stringify(await a.sync.answer(await a.at(NINE), JSON.parse(JSON.stringify(offer)))));
    };
    await b.sync.swap(await b.at(NINE), older);
    await b.tasks.updateTask(await b.at(NINE), t.id, { title: "Oat milk", importance: 3, difficulty: 3 });
    await b.sync.swap(await b.at(NINE), older);
    expect(await a.db.query.tasks.findFirst()).toMatchObject({ title: "Oat milk", importance: 3 });
  });

  it("falls silent once both have everything", async () => {
    const a = await computer(NINE);
    const b = await phone(a);
    await b.tasks.createTask(await b.at(NINE), { title: "Milk", importance: 1 });
    for (let i = 0; i < 3; i++) await round(b, a, NINE);
    const before = [await a.sync.lastSeq(a.db), await b.sync.lastSeq(b.db)];
    expect(await round(b, a, NINE)).toEqual({ news: false, same: true });
    await round(b, a, NINE, true);
    expect([await a.sync.lastSeq(a.db), await b.sync.lastSeq(b.db)]).toEqual(before);
  });
});

/** The same numbers every time for the same seed, so a failure can be repeated. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("three devices doing anything, mostly out of reach of each other", () => {
  const seeds = Number(process.env.SYNC_SEEDS ?? 6);
  it.each(Array.from({ length: seeds }, (_, i) => i + 1))("end up the same (seed %i)", { timeout: 120_000 }, async (seed) => {
    const random = dice(seed);
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const start = Date.parse("2027-01-04T03:00:00Z");
    const a = await computer(new Date(start).toISOString());
    const first = await a.at(new Date(start).toISOString());
    await a.tasks.createTasks(first, [
      { title: "Daily", importance: 3, dueDate: "2027-01-04", startDate: "2027-01-04", rule: daily, tags: ["code"] },
      { title: "Weekly", importance: 2, dueDate: "2027-01-05", startDate: "2027-01-05", rule: { type: "weekly", weekdays: [2, 4] } },
    ]);
    for (const title of ["Guitar", "Stretch"]) await a.habits.createHabit(first, { title, kind: "build", schedule: "days" });
    const devices = [a, await phone(a), await phone(a)];
    const spare = await phone(a); // hears nothing until the end
    const ticks = new Map<string, "done" | "clear">(); // the last thing done to each habit and day, on any device

    let time = start;
    for (let step = 0; step < 220; step++) {
      time += random() * 50 * 60_000; // about four days in all
      const iso = new Date(time).toISOString();
      const d = pick(devices);
      const ctx = await d.at(iso);
      if (random() < 0.06 && d !== a) { await round(d, a, iso); continue; }
      const tasks = await d.db.query.tasks.findMany();
      const habits = await d.db.query.habits.findMany();
      const items = (await d.plan.getPlan(ctx, ctx.today)).items;
      const task = pick(tasks);
      const act = pick([
        () => d.tasks.createTask(ctx, { title: `T${step}`, importance: pick([1, 2, 3, 4]), dueDate: pick([null, ctx.today, "2027-01-07"]), tags: pick([[], ["code"], ["home", "x"]]) }, pick([undefined, { day: ctx.today }])),
        () => task && d.tasks.setTaskDone(ctx, task.id, random() < 0.7),
        () => task && d.tasks.setTaskDone(ctx, task.id, true),
        () => task && d.tasks.updateTask(ctx, task.id, { title: `E${step}`, importance: pick([1, 2, 3]), dueDate: pick([task.dueDate, ctx.today]), startMin: pick([null, 540]) }),
        () => task && random() < 0.4 && d.tasks.deleteTask(ctx, task.id, { stopRepeating: random() < 0.2 }),
        () => task && d.tasks.addSubtask(ctx, task.id, `S${step}`),
        () => task && d.plan.addToPlan(ctx, task.id, ctx.today),
        () => items.length && d.plan.removeFromPlan(ctx, pick(items).item.id),
        () => items.length && d.plan.moveItem(ctx, pick(items).item.id, pick(["drop", "2027-01-09"])),
        () => items.length && d.plan.arrangePlan(ctx, ctx.today, items.map((i) => i.item.id).sort(() => random() - 0.5), [pick(items).item.id]),
        () => d.plan.commitPlan(ctx),
        () => d.plan.setRest(ctx, ctx.today, random() < 0.3),
        async () => {
          const habit = pick(habits);
          const state = random() < 0.75 ? ("done" as const) : ("clear" as const);
          if (!habit) return;
          // Ticking what this device already shows as ticked is not a change, and neither is clearing what it shows as clear.
          const shown = (await d.db.query.habitLogs.findMany()).some((l) => l.habitId === habit.id && l.day === ctx.today);
          if (shown === (state === "done")) return;
          await d.habits.logHabit(ctx, { habitId: habit.id, day: ctx.today, state });
          ticks.set(`${habit.id} ${ctx.today}`, state);
          await new Promise((r) => setTimeout(r, 20)); // Windows moves its clock on in steps of up to 16 ms
        },
        () => random() < 0.3 && d.habits.createHabit(ctx, { title: `H${step}`, kind: "build", schedule: "days" }),
        () => habits.length > 2 && random() < 0.3 && d.habits.deleteHabit(ctx, pick(habits.slice(2)).id),
        () => d.focus.startSession(ctx, { taskId: task?.id, plannedMin: 25 }),
        () => d.focus.finishSession(ctx, { accomplished: `F${step}` }),
        () => d.account.saveCategory(ctx, { name: pick(["Music", "Garden", "Home", "Music (2)"]), color: step % 8 }),
        () => d.goals.createGoal(ctx, { title: `G${step}`, horizon: "month", progressMode: "work" }),
        () => d.journal.saveReview(ctx, { day: ctx.today, mood: pick([1, 3, 5]), moment: `M${step}`, wentWell: "", gotInWay: "", lesson: "" }, random() < 0.5),
      ]);
      try {
        await act();
      } catch (error) {
        // The app refuses some things with a message for the person. Anything else is a fault.
        if ((error as Error).constructor.name !== "UserError") throw error;
      }
    }

    LAST = new Date(time).toISOString();
    for (let i = 0; i < 2; i++) for (const d of [devices[1], devices[2], spare]) await round(d, a, LAST);
    const truth = await contents(a);
    for (const d of [...devices, spare]) {
      await sound(d);
      expect(await contents(d)).toEqual(truth);
    }
    // Agreeing is not enough: nothing a person did last may be lost.
    const alive = new Set((await a.db.query.habits.findMany()).map((h) => h.id));
    const logs = new Set((await a.db.query.habitLogs.findMany()).filter((l) => l.state === "done").map((l) => `${l.habitId} ${l.day}`));
    for (const [key, state] of ticks) if (alive.has(key.split(" ")[0])) expect([key, logs.has(key)]).toEqual([key, state === "done"]);
    // The score of a finished day comes from the same facts, so it is the same number too.
    const scores = async (d: Device) => (await d.score.scoresBetween(await d.at(LAST), "2027-01-01", "2027-01-31")).filter((s) => s.day < LAST.slice(0, 10)).map((s) => [s.day, s.kind, s.score]);
    // As the phone does it: if the two do not know the same afterwards, everything is swapped.
    for (const d of devices.slice(1)) if (!(await round(d, a, LAST)).same) expect((await round(d, a, LAST, true)).same).toBe(true);
    for (const d of devices) expect(await scores(d)).toEqual(await scores(a));
  });
});

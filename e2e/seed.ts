/** Fills a throwaway database with a year of made-up days, through the same services the app uses.
 *  Usage: DATABASE_URL=file:./.e2e/year.db tsx e2e/seed.ts */
import { eq } from "drizzle-orm";
import { runMigrations } from "../scripts/migrate";
import { addDays } from "../src/domain/dates";

const url = process.env.DATABASE_URL ?? "";
if (!url.includes(".e2e/")) throw new Error("Refusing to run: DATABASE_URL must point inside .e2e/, never at real data.");

// Repeatable randomness, so two runs give the same year.
let state = 42;
const rand = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);
const chance = (p: number) => rand() < p;
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

async function main() {
  await runMigrations();
  const { db, schema } = await import("../src/db");
  const { setUp, listCategories } = await import("../src/server/account");
  const { loadCtx } = await import("../src/server/context");
  const { rollover } = await import("../src/server/score");
  const T = await import("../src/server/tasks");
  const P = await import("../src/server/plan");
  const H = await import("../src/server/habits");
  const F = await import("../src/server/focus");
  const G = await import("../src/server/goals");
  const J = await import("../src/server/journal");
  const { checkAchievements } = await import("../src/server/achievements");

  const DAY = 86_400_000;
  const end = Date.now();
  const at = async (ago: number, hour: number) => {
    const d = new Date(end - ago * DAY);
    d.setUTCHours(hour - 5, 30, 0, 0); // hour o'clock in India
    return (await loadCtx("me", d))!;
  };
  const begin = new Date(end - 365 * DAY);
  await db.insert(schema.user).values({ id: "me", name: "Me", email: "me@localhost", createdAt: begin, updatedAt: begin });
  await setUp("me", { timezone: "Asia/Kolkata", focusTargetMin: 120 }, begin);
  await db.update(schema.settings).set({ createdAt: begin, restWeekdays: [0] }).where(eq(schema.settings.userId, "me"));

  const start = await at(365, 9);
  const categories = await listCategories(start);
  const habit = (title: string, more = {}) => H.createHabit(start, { title, kind: "build", schedule: "days", ...more });
  const habits = [
    { id: await habit("Read 10 pages", { target: 10, unit: "pages", grouping: "Morning" }), p: 0.8, value: true },
    { id: await habit("Stretch", { grouping: "Morning" }), p: 0.65 },
    { id: await habit("Gym", { schedule: "weekly", timesPerWeek: 3 }), p: 0.45 },
    { id: await habit("Phone away before bed"), p: 0.5 },
  ];
  const long = await G.createGoal(start, { title: "Publish a small app", horizon: "long", progressMode: "work" });
  await G.addMilestone(start, long, "Working prototype", null);
  await G.addMilestone(start, long, "Ten people use it", null);
  const count = await G.createGoal(start, { title: "Solve 200 problems", horizon: "long", progressMode: "number", targetValue: 200, unit: "problems", parentId: long });
  const verbs = ["Draft", "Review", "Fix", "Plan", "Study", "Email", "Outline", "Practise", "Clean up", "Research"];
  const things = ["the lab report", "chapter notes", "the login page", "the budget", "graph problems", "the project outline", "interview answers", "the reading list", "test cases", "the slides"];

  for (let ago = 365; ago >= 1; ago--) {
    const morning = await at(ago, 9);
    await rollover(morning);
    if (chance(0.06)) continue; // some days the app stays closed
    const mood = 0.55 + 0.3 * Math.sin(ago / 25);
    for (const l of await P.getLeftovers(morning)) await P.moveItem(morning, l.item.id, chance(0.6) ? morning.today : "drop");
    const n = 2 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      await T.createTask(
        morning,
        {
          title: `${pick(verbs)} ${pick(things)}`, importance: pick([1, 2, 2, 3, 3, 4]), difficulty: pick([1, 2, 3]), energy: pick([1, 2, 3]),
          estimateMin: pick([15, 30, 45, 60, 90]), categoryId: pick(categories).id, goalId: chance(0.3) ? long : null,
          dueDate: chance(0.3) ? morning.today : null,
        },
        { day: morning.today },
      );
    }
    const { items, committed } = await P.getPlan(morning, morning.today);
    const top = items.filter((i) => i.item.importance >= 2).slice(0, 3).map((i) => i.item.id);
    if (!committed) {
      await P.arrangePlan(morning, morning.today, items.map((i) => i.item.id), top);
      await P.commitPlan(morning);
    }
    const evening = await at(ago, 21);
    for (const { item } of items) {
      if (item.taskId && chance(mood)) await T.setTaskDone(evening, item.taskId, true, { actualMin: Math.max(5, Math.round((item.estimateMin ?? 30) * (0.8 + rand() * 0.9))) });
    }
    for (const h of habits) if (chance(h.p)) await H.logHabit(evening, { habitId: h.id, day: evening.today, state: "done", value: h.value ? pick([5, 10, 10, 15]) : null });
    if (chance(0.6)) {
      const hour = pick([9, 10, 10, 11, 16]);
      await F.startSession(await at(ago, hour), { plannedMin: 50, taskId: items[0]?.item.taskId });
      const stop = await at(ago, hour);
      stop.now = new Date(stop.now.getTime() + (25 + Math.floor(rand() * 35)) * 60_000);
      await F.finishSession(stop, { accomplished: "" });
    }
    if (chance(0.3)) await F.logDistraction(evening, { label: pick(["Phone", "Chat", "News"]), minutes: 10 });
    if (chance(0.3)) await G.logProgress(evening, count, pick([1, 2, 3]));
    for (const { metric } of await J.listMetrics(evening, evening.today)) {
      await J.logMetric(evening, metric.id, evening.today, metric.name === "Sleep" ? Number((6 + rand() * 2.5).toFixed(1)) : Number((70 + Math.sin(ago / 40) * 2).toFixed(1)));
    }
    if (chance(0.8)) await J.saveReview(evening, { day: evening.today, mood: pick([2, 3, 4, 4, 5]), energy: pick([2, 3, 4]), moment: pick(["Walked home the long way", "Lunch with a friend", "Fixed the bug at last", "Rain all afternoon", ""]) }, true);
  }
  const today = await at(0, 9);
  await rollover(today);
  await checkAchievements(today);
  for (const [title, importance, estimateMin] of [["Finish the project outline", 4, 90], ["Study graph problems", 3, 60], ["Email the coordinator", 2, 10]] as const) {
    await T.createTask(today, { title, importance, estimateMin, categoryId: pick(categories).id }, { day: today.today });
  }
  // And the year ahead, planned in advance.
  const ahead = Array.from({ length: 500 }, (_, i) => {
    const day = addDays(today.today, 1 + (i % 365));
    return { title: `${pick(verbs)} ${pick(things)}`, dueDate: day, startDate: day, startMin: chance(0.5) ? 60 * pick([6, 9, 14, 18]) : null, categoryId: pick(categories).id };
  });
  await T.createTasks(today, ahead);
  for (const title of ["Practise problems", "Workout", "Read"]) {
    await T.createTasks(today, [{ title, dueDate: today.today, startMin: 360, rule: { type: "daily", every: 1 } }]);
  }
  console.log("Seeded.", { tasks: await db.$count(schema.tasks), scores: await db.$count(schema.dailyScores), logs: await db.$count(schema.habitLogs) });
}

main().catch((e) => { console.error(e); process.exit(1); });

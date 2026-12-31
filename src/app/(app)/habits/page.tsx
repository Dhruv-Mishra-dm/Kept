import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Meter, PageHead } from "@/components/bits";
import { HabitTick } from "@/components/habit-tick";
import { Tabs } from "@/components/tabs";
import { addDays, type Day, lastOfMonth, MONTHS, range, shortDay } from "@/domain/dates";
import { creditFor, dueCredit } from "@/domain/habits";
import { db } from "@/db";
import { param } from "@/lib/params";
import { type HabitView, listHabits } from "@/server/habits";
import { restDaysBetween } from "@/server/score";
import { getCtx } from "@/server/session";
import { MonthGrid } from "./month-grid";

export const metadata: Metadata = { title: "Habits" };

export default async function HabitsPage({ searchParams }: PageProps<"/habits">) {
  const ctx = await getCtx();
  const params = await searchParams;
  const archived = param(params, "view") === "archived";
  const asked = param(params, "month");
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= ctx.today.slice(0, 7) ? asked : ctx.today.slice(0, 7);
  const first = `${month}-01`;
  const days = range(first, `${month}-${String(lastOfMonth(first)).padStart(2, "0")}`);
  const [habits, rest] = await Promise.all([listHabits(ctx, { archived }), restDaysBetween(db, ctx, first, days.at(-1)!)]);
  const week = ctx.settings.weekStartsOn;
  const label = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
  const previous = addDays(first, -1).slice(0, 7);
  const next = addDays(days.at(-1)!, 1).slice(0, 7);

  const cells = (h: HabitView) =>
    days.map((day) => {
      const log = h.logs.find((l) => l.day === day);
      const due = day > ctx.today ? null : dueCredit(h.habit, h.logs, day, week);
      return { day, state: log?.state ?? null, credit: log?.state === "done" ? creditFor(h.habit, log) : due, off: rest.has(day) };
    });
  const today = habits.filter((h) => h.credit !== null || h.log || h.habit.schedule === "weekly").filter((h) => !h.habit.endDate || h.habit.endDate >= ctx.today);

  return (
    <>
      <PageHead title="Habits">
        <div className="flex gap-2">
          <Link href="/habits/edit" className="btn">Edit habits</Link>
          <Link href="/habits/new" className="btn btn-main">New habit</Link>
        </div>
      </PageHead>
      <Tabs label="Habit lists" active={archived ? "archived" : "active"} tabs={[{ key: "active", label: "Active", href: "/habits" }, { key: "archived", label: "Archived", href: "/habits?view=archived" }]} />
      {habits.length === 0 ? (
        <div className="sheet">
          {archived ? (
            <Empty title="No archived habits">Archiving keeps the history and stops the habit from counting.</Empty>
          ) : (
            <Empty title="No habits yet">
              <p>Start with one that takes under two minutes and follows something you already do.</p>
              <Link href="/habits/new" className="btn mt-3">Add a habit</Link>
            </Empty>
          )}
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="h2">{label(month)}</h2>
            <nav aria-label="Month" className="flex gap-1.5">
              <Link className="btn" href={`/habits?month=${previous}`}>{label(previous).split(" ")[0]}</Link>
              {next <= ctx.today.slice(0, 7) && <Link className="btn" href={`/habits?month=${next}`}>{label(next).split(" ")[0]}</Link>}
            </nav>
          </div>
          <MonthGrid
            key={month}
            days={days}
            today={ctx.today}
            rows={[...habits]
              .sort((a, b) => (a.habit.grouping ? 0 : 1) - (b.habit.grouping ? 0 : 1) || a.habit.grouping.localeCompare(b.habit.grouping))
              .map((h) => ({ id: h.habit.id, title: h.habit.title, group: h.habit.grouping, target: h.habit.target, cells: cells(h) }))}
          />
          <p className="mt-2 text-[0.8125rem] text-soft">
            Filled is kept, hollow is missed, dashed is still open today, a short line is a reserve day, a dot is not due. Click a day to change it. Days before yesterday keep the score they had.
          </p>
          <div className="mt-8 grid gap-x-12 gap-y-8 lg:grid-cols-[18.5rem_minmax(0,1fr)]">
            {!archived && (
              <section aria-labelledby="today-title">
                <h2 id="today-title" className="h2 mb-1">Today</h2>
                {today.length ? <ul className="-mr-2">{today.map((h) => <HabitTick key={h.habit.id} view={h} day={ctx.today} />)}</ul> : <p className="text-soft">Nothing is due today.</p>}
              </section>
            )}
            <section aria-labelledby="strength-title" className="min-w-0">
              <h2 id="strength-title" className="h2">Strength</h2>
              <p className="mb-2 max-w-[60ch] text-soft">Rises each time you keep a habit and dips when you miss. One bad day costs a little, never everything.</p>
              <ul>
                {[...habits].sort((a, b) => b.summary.strength - a.summary.strength).map((h) => <Strength key={h.habit.id} view={h} today={ctx.today} />)}
              </ul>
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Strength({ view: { habit, summary }, today }: { view: HabitView; today: Day }) {
  const unit = summary.streakUnit === "week" ? "week" : "day";
  const count = (n: number) => `${n} ${n === 1 ? unit : `${unit}s`}`;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line py-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_7rem_2.75rem_9.5rem]">
      <Link href={`/habits/${habit.id}`} className="truncate hover:underline">
        {habit.title}
        {habit.endDate && <span className="text-soft"> until {shortDay(habit.endDate, today)}</span>}
      </Link>
      <span className="max-sm:order-3 max-sm:col-span-2"><Meter value={summary.strength} label={`${habit.title} strength`} /></span>
      <span className="text-right font-medium">{Math.round(summary.strength * 100)}%</span>
      <span className="hidden text-right text-[0.8125rem] text-soft sm:block">{count(summary.streak)}, best {summary.bestStreak}</span>
    </li>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addDays, range, shortDay, startOfWeek } from "@/domain/dates";
import { creditFor, dueCredit } from "@/domain/habits";
import { listCategories } from "@/server/account";
import { goalOptions } from "@/server/goals";
import { getHabit, listHabits } from "@/server/habits";
import { getCtx } from "@/server/session";
import { HabitForm } from "../habit-form";
import { HabitActions, HabitNote } from "./habit-parts";

export const metadata: Metadata = { title: "Habit" };
const WEEKS = 26;

export default async function HabitPage({ params }: PageProps<"/habits/[id]">) {
  const ctx = await getCtx();
  const { id } = await params;
  const [view, goals, categories, all] = await Promise.all([getHabit(ctx, id), goalOptions(ctx), listCategories(ctx), listHabits(ctx)]);
  if (!view) notFound();
  const { habit, summary, logs } = view;
  const weekStart = ctx.settings.weekStartsOn;
  const from = addDays(startOfWeek(ctx.today, weekStart), -7 * (WEEKS - 1));
  const unit = summary.streakUnit;
  const facts: [string, string][] = [
    ["Strength", `${Math.round(summary.strength * 100)}%`],
    ["Current streak", `${summary.streak} ${summary.streak === 1 ? unit : `${unit}s`}`],
    ["Best streak", `${summary.bestStreak} ${summary.bestStreak === 1 ? unit : `${unit}s`}`],
    ["Last 7 days", `${Number(summary.last7.kept.toFixed(1))} of ${summary.last7.due}`],
    ["Last 30 days", `${Number(summary.last30.kept.toFixed(1))} of ${summary.last30.due}`],
    ["Reserve days left", String(view.reservesLeft)],
  ];
  const notes = logs.filter((l) => l.note).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 30);
  const byDay = new Map(logs.map((l) => [l.day, l]));

  return (
    <>
      <p className="mb-2"><Link href="/habits" className="link text-soft">All habits</Link></p>
      <header className="mb-6">
        <h1 className="h1">{habit.title}</h1>
        {habit.cue && <p className="mt-0.5 text-soft">{habit.cue}</p>}
      </header>
      <dl className="mb-7 grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
        {facts.map(([k, v]) => <div key={k}><dt className="text-[0.8125rem] text-soft">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>)}
      </dl>
      <section className="mb-8">
        <h2 className="h2 mb-2">Last {WEEKS} weeks</h2>
        <div className="overflow-x-auto pb-1" tabIndex={0} role="region" aria-label={`Last ${WEEKS} weeks`}>
          <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]" role="img" aria-label={`Kept on ${logs.filter((l) => l.state === "done" && l.day >= from).length} days in the last ${WEEKS} weeks`}>
            {range(from, addDays(from, WEEKS * 7 - 1)).map((day) => {
              const log = byDay.get(day);
              const credit = log?.state === "done" ? creditFor(habit, log) : day > ctx.today ? null : dueCredit(habit, logs, day, weekStart);
              return (
                <span
                  key={day}
                  title={day <= ctx.today ? shortDay(day, ctx.today) : undefined}
                  className={`size-3.5 rounded-[3px] ${credit ? "bg-mark-fill" : credit === 0 ? "border border-line-strong/60" : day > ctx.today ? "" : "bg-sunk"}`}
                  style={credit && credit < 1 ? { opacity: 0.35 + credit * 0.45 } : undefined}
                />
              );
            })}
          </div>
        </div>
      </section>
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        <section id="edit" className="scroll-mt-4">
          <h2 className="h2 mb-2">Edit</h2>
          <HabitForm
            key={id}
            habit={habit}
            today={ctx.today}
            weekStartsOn={weekStart}
            goals={goals}
            categories={categories}
            groups={[...new Set(all.map((h) => h.habit.grouping).filter(Boolean))]}
          />
          <div className="mt-4"><HabitActions id={id} archived={!!habit.archivedAt} /></div>
        </section>
        <section>
          <h2 className="h2 mb-2">Notes</h2>
          <HabitNote key={view.log?.note} habitId={id} day={ctx.today} state={view.log?.state ?? null} value={view.log?.value ?? null} note={view.log?.note ?? ""} />
          <ul className="mt-3">
            {notes.map((l) => (
              <li key={l.day} className="border-t border-line py-2">
                <p className="text-[0.8125rem] text-soft">{shortDay(l.day, ctx.today)}</p>
                <p>{l.note}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

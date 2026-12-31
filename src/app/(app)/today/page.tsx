import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DayNumbers } from "@/components/day-numbers";
import { Due } from "@/components/due";
import { HabitTick } from "@/components/habit-tick";
import { CeilingNote, MarksList, ScoreStrip } from "@/components/score";
import { addDays, longDay, WEEKDAYS, weekday } from "@/domain/dates";
import { getCtx } from "@/server/session";
import { getToday, type TodayData } from "@/server/today";
import { CloseDay } from "./close-day";
import { Leftovers } from "./leftovers";
import { PlanList } from "./plan-list";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: PageProps<"/today">) {
  const ctx = await getCtx();
  const asked = (await searchParams).day;
  const yesterday = addDays(ctx.today, -1);
  if (asked !== undefined && asked !== yesterday && asked !== ctx.today) notFound();
  const day = asked === yesterday ? yesterday : ctx.today;
  const data = await getToday(ctx, day);

  return (
    <>
      <Head data={data} yesterday={yesterday} />
      <div className="mt-7 grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18.5rem] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0">
          <Leftovers items={data.leftovers} today={ctx.today} />
          <PlanList {...data} taskLimit={ctx.settings.taskLimit} />
        </div>
        <aside aria-label="Habits, numbers and this week" className="space-y-7 lg:row-span-2">
          <HabitsToday data={data} />
          {data.metrics.length > 0 && (
            <section aria-labelledby="numbers-title">
              <h2 id="numbers-title" className="h2 mb-2">Numbers</h2>
              <DayNumbers metrics={data.metrics} day={day} />
            </section>
          )}
          <ComingUp data={data} today={ctx.today} />
          <Week data={data} today={ctx.today} />
        </aside>
        <CloseDay key={day} data={data} />
      </div>
    </>
  );
}

function Head({ data, yesterday }: { data: TodayData; yesterday: string }) {
  const { result, isToday, day, started } = data;
  const planned = data.items.filter((i) => !i.late);
  const done = planned.filter((i) => i.outcome === "done").length;
  const due = data.habits.filter((h) => h.credit !== null);
  const kept = due.filter((h) => h.credit === 1).length;
  const progress = [
    planned.length && `${done} of ${planned.length} planned tasks done`,
    due.length && `${kept} of ${due.length} habits kept`,
  ].filter(Boolean);
  const final = data.closed || !isToday;

  return (
    <header>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="h1">{longDay(day)}</h1>
          <p className="mt-0.5 text-soft">
            {data.rest ? "Rest day. " : ""}
            {progress.length ? `${progress.join(", ")}.` : isToday ? "A clear page." : "Nothing was recorded."}{" "}
            {isToday ? (
              <Link className="link whitespace-nowrap" href={`/today?day=${yesterday}`}>Correct yesterday</Link>
            ) : (
              <Link className="link whitespace-nowrap" href="/today">Back to today</Link>
            )}
          </p>
        </div>
        {result.score !== null && started && (
          <div className="shrink-0 text-right">
            <p className="text-4xl leading-none font-bold tracking-tight text-mark">{result.score}</p>
            <p className="mt-1 text-[0.8125rem] text-soft">{final ? (result.band ?? "No plan") : "so far"}</p>
          </div>
        )}
      </div>
      {!data.rest && started && (
        <div className="mt-4">
          <ScoreStrip parts={result.parts} />
          <details className="mt-2 sm:hidden">
            <summary className="text-soft">Where the marks are</summary>
            <MarksList parts={result.parts} className="mt-1" />
          </details>
          <p className="mt-1.5 text-[0.8125rem] text-soft empty:hidden"><CeilingNote result={result} /></p>
        </div>
      )}
    </header>
  );
}

function HabitsToday({ data }: { data: TodayData }) {
  return (
    <section aria-labelledby="habits-title">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 id="habits-title" className="h2">Habits</h2>
        <Link className="link text-soft" href="/habits/edit">Edit habits</Link>
      </div>
      {data.habits.length ? (
        <ul className="-mr-2">{data.habits.map((h) => <HabitTick key={h.habit.id} view={h} day={data.day} streak />)}</ul>
      ) : (
        <p className="text-soft">None due. <Link className="link" href="/habits/new">Add a habit</Link></p>
      )}
    </section>
  );
}

function ComingUp({ data, today }: { data: TodayData; today: string }) {
  return (
    <section aria-labelledby="due-title">
      <h2 id="due-title" className="h2 mb-1">Coming up</h2>
      {data.comingUp.length ? (
        <ul>
          {data.comingUp.map((t) => (
            <li key={t.id} className="flex items-baseline justify-between gap-3 py-1">
              <Link href={`/tasks/${t.id}`} className="min-w-0 truncate hover:underline">
                {t.title}
                {t.category && <span className="sr-only">, {t.category.name}</span>}
              </Link>
              <Due date={t.dueDate!} today={today} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-soft">Nothing in the next two weeks. <Link className="link" href="/calendar">Plan ahead</Link></p>
      )}
    </section>
  );
}

function Week({ data, today }: { data: TodayData; today: string }) {
  const { week, streak, kept } = data;
  return (
    <section aria-labelledby="week-title">
      <h2 id="week-title" className="h2 mb-2">This week</h2>
      <ol className="flex gap-1.5">
        {week.days.map((d) => (
          <li key={d.day} className="flex-1 text-center">
            <div className="flex h-14 items-end overflow-hidden rounded-[3px] bg-sunk" aria-hidden>
              {d.score !== null && (
                <div className={`w-full rounded-t-[3px] ${d.live ? "bg-mark-fill/50" : "bg-mark-fill"}`} style={{ height: `${Math.max(4, d.score)}%` }} />
              )}
            </div>
            <p className="mt-1 text-[0.8125rem] font-medium">{d.score ?? (d.rest && d.day <= today ? "Rest" : "–")}</p>
            <p className={`text-xs ${d.day === today ? "font-semibold" : "text-soft"}`}>{WEEKDAYS[weekday(d.day)]}</p>
          </li>
        ))}
      </ol>
      <dl className="mt-3 [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&>div]:py-0.5">
        <div>
          <dt className="text-soft">Average</dt>
          <dd>
            {week.average ?? "–"}
            {week.lastAverage !== null && <span className="text-soft"> (last week {week.lastAverage})</span>}
          </dd>
        </div>
        <div title="Days in a row with at least one top-three task finished">
          <dt className="text-soft">Follow-through</dt>
          <dd>{streak} {streak === 1 ? "day" : "days"}</dd>
        </div>
        <div title="Share of what you promised in the last 30 days that you did">
          <dt className="text-soft">Promises kept</dt>
          <dd>{kept.value !== null ? `${kept.value}%` : `in ${kept.daysLeft} ${kept.daysLeft === 1 ? "day" : "days"}`}</dd>
        </div>
      </dl>
    </section>
  );
}

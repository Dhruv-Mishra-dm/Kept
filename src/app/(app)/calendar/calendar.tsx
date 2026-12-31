"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState } from "react";
import { archiveTask, deleteTask, toggleTask } from "@/app/actions";
import { Menu, useAct, useToast } from "@/components/ui";
import { addDays, clock, type Day, longDay, MONTHS, range, WEEKDAYS, weekday } from "@/domain/dates";
import type { CalendarEntry } from "@/server/calendar";
import { AddTasks } from "./add-tasks";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const shift = (month: string, by: number) => {
  const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + by;
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
};
const to = (month: string) => `/calendar?month=${month}`;
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** A month at a time. Pick a day, type, press Enter, and keep going. */
export function Calendar({ month, from, to: last, today, entries, categories }: {
  month: string; from: Day; to: Day; today: Day; entries: CalendarEntry[]; categories: { id: string; name: string }[];
}) {
  const [picked, setPicked] = useState(today.startsWith(month) ? today : `${month}-01`);
  const grid = useRef<HTMLDivElement>(null);
  const days = range(from, last);
  const byDay = Map.groupBy(entries, (e) => e.day);
  const year = month.slice(0, 4);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const next = STEPS[e.key] && addDays(picked, STEPS[e.key]);
    if (!next || next < from || next > last) return;
    e.preventDefault();
    setPicked(next);
    grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
  };

  return (
    <>
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="h1 mr-auto">{MONTH_NAMES[Number(month.slice(5)) - 1]} {year}</h1>
        {!today.startsWith(month) && <Link className="btn" href="/calendar">This month</Link>}
        <div className="flex">
          <Link className="btn btn-bare btn-icon" aria-label="Previous month" href={to(shift(month, -1))}><ChevronLeft size={18} /></Link>
          <Link className="btn btn-bare btn-icon" aria-label="Next month" href={to(shift(month, 1))}><ChevronRight size={18} /></Link>
        </div>
      </header>
      <nav aria-label={`Months of ${year}`} className="mb-4 grid grid-cols-6 gap-1 sm:grid-cols-12">
        {MONTHS.map((name, i) => {
          const key = `${year}-${String(i + 1).padStart(2, "0")}`;
          return (
            <Link
              key={key}
              href={to(key)}
              aria-current={key === month ? "page" : undefined}
              className={`flex min-h-8.5 items-center justify-center rounded-md pointer-coarse:min-h-11 ${key === month ? "bg-ink font-semibold text-ground" : "text-soft hover:bg-sunk hover:text-ink"}`}
            >
              {name}
            </Link>
          );
        })}
      </nav>

      <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div>
          <div aria-hidden className="grid grid-cols-7 pb-1 text-[0.8125rem] text-soft">
            {days.slice(0, 7).map((d) => <span key={d} className="px-1.5 max-md:text-center">{WEEKDAYS[weekday(d)]}</span>)}
          </div>
          <div ref={grid} role="group" aria-label="Days" onKeyDown={onKeyDown} className="grid grid-cols-7 gap-px overflow-hidden rounded-[10px] border border-line bg-line">
            {days.map((day) => {
              const list = byDay.get(day) ?? [];
              // Little room here, so what is special about the day comes before what happens every day.
              const shown = list.toSorted((a, b) => Number(a.repeats) - Number(b.repeats)).slice(0, list.length > 3 ? 2 : 3);
              const on = day === picked;
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  tabIndex={on ? 0 : -1}
                  aria-pressed={on}
                  aria-current={day === today ? "date" : undefined}
                  onClick={() => setPicked(day)}
                  className={`relative flex min-h-14 min-w-0 flex-col gap-0.5 p-1.5 text-left focus-visible:-outline-offset-2 max-md:items-center md:min-h-24 ${on ? "bg-raised shadow-[inset_0_0_0_2px_var(--ink)]" : day.startsWith(month) ? "bg-raised" : "bg-ground text-soft"}`}
                >
                  <span className="sr-only">{longDay(day).split(" ")[0]}</span>
                  <span className={`nums grid h-6 min-w-6 place-content-center rounded-full md:self-start ${day === today ? "bg-ink px-1 font-semibold text-ground" : "md:min-w-0"}`}>{Number(day.slice(8))}</span>
                  <span className="sr-only">{longDay(day).split(" ")[2]}, {list.length} {list.length === 1 ? "task" : "tasks"}</span>
                  <span className="hidden w-full min-w-0 text-[0.8125rem] leading-5 md:block">
                    {shown.map((e) => (
                      <span key={e.id} className={`block truncate ${e.done ? "text-soft line-through" : e.repeats ? "text-soft" : ""}`}>{e.title}</span>
                    ))}
                    {list.length > 3 && <span className="block text-soft">{list.length - 2} more</span>}
                  </span>
                  {list.length > 0 && <span aria-hidden className="text-xs text-soft md:hidden">{list.length > 9 ? "9+" : "•".repeat(Math.min(3, list.length))}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <section aria-labelledby="day-title" className="min-w-0">
          <h2 id="day-title" className="h2 mb-2">{longDay(picked)}{picked === today && ", today"}</h2>
          <AddTasks day={picked} today={today} categories={categories} />
          <DayList entries={byDay.get(picked) ?? []} />
        </section>
      </div>
    </>
  );
}

function DayList({ entries }: { entries: CalendarEntry[] }) {
  if (!entries.length) return <p className="mt-4 text-soft">Nothing on this day yet.</p>;
  return (
    <ul className="mt-4 divide-y divide-line border-y border-line">
      {entries.map((e) => <Entry key={e.id} entry={e} />)}
    </ul>
  );
}

function Entry({ entry }: { entry: CalendarEntry }) {
  const [act] = useAct();
  const toast = useToast();
  const router = useRouter();
  const [done, setDone] = useOptimistic(entry.done);
  const { id, title } = entry;
  return (
    <li className="flex items-start gap-2.5 py-2">
      {entry.ahead ? (
        <span aria-hidden className="mt-px size-5 shrink-0 rounded-[5px] border-[1.5px] border-dashed border-line-strong" title="Comes back on this day" />
      ) : (
        <input
          type="checkbox"
          className="tick mt-px"
          aria-label={`Done: ${title}`}
          checked={done}
          onChange={(e) => { const next = e.target.checked; act(() => toggleTask({ id, done: next }), undefined, () => setDone(next)); }}
        />
      )}
      <div className="min-w-0 flex-1">
        <Link href={`/tasks/${id}`} className={`hover:underline ${done ? "text-soft line-through" : ""}`}>{title}</Link>
        <p className="flex flex-wrap gap-x-3 text-[0.8125rem] text-soft empty:hidden">
          {entry.startMin !== null && <span className="font-medium text-ink">{clock(entry.startMin)}</span>}
          {entry.repeats && <span>Repeats</span>}
        </p>
      </div>
      <div className="-my-1.5">
        <Menu
          label={`More for "${title}"`}
          items={[
            { label: "Open", onSelect: () => router.push(`/tasks/${id}`) },
            ...(!entry.ahead && !done ? [{ label: entry.repeats ? "Skip this one" : "Remove", onSelect: () => act(() => archiveTask({ id, archived: true }), () => toast("Moved to Archived in Tasks")) }] : []),
            ...(entry.repeats ? [{ label: "Stop repeating", danger: true, onSelect: () => act(() => deleteTask({ id, stopRepeating: true }), () => toast("It won't come back")) }] : []),
          ]}
        />
      </div>
    </li>
  );
}

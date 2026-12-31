"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useRef } from "react";
import { logHabit } from "@/app/actions";
import { useAct } from "@/components/ui";
import { shortDay, WEEKDAYS, weekday } from "@/domain/dates";

export type Cell = { day: string; state: "done" | "missed" | "reserve" | null; credit: number | null; off: boolean };
export interface GridRow { id: string; title: string; group: string; target: number | null; cells: Cell[] }

const words = (c: Cell, today: string) =>
  c.state === "done" ? (c.credit !== null && c.credit < 1 ? `${Math.round(c.credit * 100)}% kept` : "kept")
  : c.state === "reserve" ? "reserve day"
  : c.state === null && c.credit === 0 && c.day === today ? "not yet"
  : c.state === "missed" || c.credit === 0 ? "not kept"
  : "not due";

/** The whole month at once: habits down, days across. Any past day can be ticked. */
export function MonthGrid({ rows, days, today }: { rows: GridRow[]; days: string[]; today: string }) {
  const [act] = useAct();
  const [cells, setCell] = useOptimistic(rows, (all, next: { id: string; day: string; done: boolean }) =>
    all.map((r) =>
      r.id !== next.id ? r : { ...r, cells: r.cells.map((c) => (c.day === next.day ? { ...c, state: next.done ? ("done" as const) : null, credit: next.done ? 1 : 0 } : c)) },
    ),
  );
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // On a phone the month is wider than the screen, so start at today.
    const el = box.current?.querySelector<HTMLElement>("[data-today]");
    if (el && box.current) box.current.scrollLeft = el.offsetLeft - box.current.clientWidth * 0.7;
  }, []);
  const groups = [...Map.groupBy(cells, (r) => r.group)];

  return (
    <div ref={box} className="sheet overflow-x-auto" tabIndex={0} role="region" aria-label="Habits this month">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-raised" scope="col"><span className="sr-only">Habit</span></th>
            {days.map((d) => (
              <th key={d} scope="col" data-today={d === today || undefined} className={`pt-2 pb-1 text-center text-xs font-normal ${d === today ? "font-bold text-ink" : "text-soft"}`}>
                <span className="block" aria-hidden>{WEEKDAYS[weekday(d)][0]}</span>
                <span>{Number(d.slice(8))}</span>
              </th>
            ))}
            <th scope="col" className="px-3 pt-2 pb-1 text-right text-xs font-normal text-soft max-sm:hidden">Kept</th>
          </tr>
        </thead>
        {groups.map(([group, items]) => (
          <tbody key={group}>
            {group && (
              <tr><th scope="rowgroup" colSpan={days.length + 2} className="pt-3 pb-1 text-left font-semibold"><span className="sticky left-3 sm:left-4">{group}</span></th></tr>
            )}
            {items.map((row) => {
              const due = row.cells.filter((c) => c.credit !== null && c.day <= today && !(c.day === today && c.credit === 0));
              const kept = due.reduce((s, c) => s + (c.credit ?? 0), 0);
              return (
                <tr key={row.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 max-w-28 min-w-24 truncate bg-raised py-1 pr-2 pl-3 text-left font-normal sm:max-w-44 sm:min-w-36 sm:pl-4 min-[1400px]:max-w-56">
                    <Link href={`/habits/${row.id}`} className="hover:underline">{row.title}</Link>
                  </th>
                  {row.cells.map((c) => (
                    <td key={c.day} className="py-px text-center">
                      <button
                        type="button"
                        disabled={c.day > today}
                        aria-pressed={c.state === "done"}
                        aria-label={`${row.title}, ${shortDay(c.day)}: ${words(c, today)}`}
                        title={`${shortDay(c.day)}: ${words(c, today)}`}
                        className="grid h-7 w-full min-w-6 place-content-center rounded-[3px] hover:enabled:bg-sunk disabled:cursor-default pointer-coarse:h-9 pointer-coarse:min-w-8"
                        onClick={() => {
                          const done = c.state !== "done";
                          act(
                            () => logHabit({ habitId: row.id, day: c.day, state: done ? "done" : "clear", value: done ? row.target : null }),
                            undefined,
                            () => setCell({ id: row.id, day: c.day, done }),
                          );
                        }}
                      >
                        <Mark cell={c} future={c.day > today} today={c.day === today} />
                      </button>
                    </td>
                  ))}
                  <td className="nums px-3 text-right whitespace-nowrap text-soft max-sm:hidden">{due.length ? `${Math.round((kept / due.length) * 100)}%` : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function Mark({ cell, future, today }: { cell: Cell; future: boolean; today: boolean }) {
  const base = "block size-4 rounded-[3px]";
  if (cell.state === "done") {
    return <span className={`${base} bg-mark-fill`} style={{ opacity: cell.credit !== null && cell.credit < 1 ? 0.35 + cell.credit * 0.45 : 1 }} />;
  }
  if (cell.state === "reserve") return <span className="block h-0.5 w-3 rounded bg-line-strong" />;
  if (future || cell.off || cell.credit === null) return <span className="block size-1 rounded-full bg-line" />;
  // Today is not over, so an empty box must not look like a miss.
  return <span className={`${base} border-[1.5px] ${today && cell.state !== "missed" ? "border-dashed border-line-strong" : "border-line-strong/60"}`} />;
}

"use client";

import Link from "next/link";
import { moveItem } from "@/app/actions";
import { useAct } from "@/components/ui";
import { addDays, inlineDay } from "@/domain/dates";
import type { TodayData } from "@/server/today";

/** Unfinished promises. Each gets a decision, because silently copying them forward is how lists rot. */
export function Leftovers({ items, today }: { items: TodayData["leftovers"]; today: string }) {
  const [act, pending] = useAct();
  if (!items.length) return null;
  return (
    <section aria-labelledby="left-title" className="mb-6">
      <h2 id="left-title" className="h2">Left from before</h2>
      <p className="mb-2 text-soft">Decide each one: do it today, give it a day, or let it go.</p>
      <ul className="sheet divide-y divide-line">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
            <div className="min-w-48 flex-1">
              <Link href={`/tasks/${i.taskId}`} className="hover:underline">{i.title}</Link>
              <p className="text-[0.8125rem] text-soft">
                Planned {inlineDay(i.day, today)}
                {i.moves > 0 && `, moved ${i.moves} ${i.moves === 1 ? "time" : "times"} already`}
              </p>
            </div>
            <div className="flex gap-1.5">
              <button className="btn" disabled={pending} onClick={() => act(() => moveItem({ id: i.id, to: "today" }))}>Today</button>
              <label className="btn relative">
                Later
                <input
                  type="date"
                  aria-label={`Pick a later day for "${i.title}"`}
                  min={addDays(today, 1)}
                  disabled={pending}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  onChange={(e) => e.target.value && e.target.value > today && act(() => moveItem({ id: i.id, to: e.target.value }))}
                />
              </label>
              <button className="btn btn-bare btn-danger" disabled={pending} onClick={() => act(() => moveItem({ id: i.id, to: "drop" }))}>Drop</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

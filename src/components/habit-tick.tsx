"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic } from "react";
import { logHabit } from "@/app/actions";
import { Menu, type MenuItem, useAct } from "@/components/ui";
import type { HabitView } from "@/server/habits";

type State = "done" | "missed" | "reserve" | "clear";

/** One habit on one day: a tick, or a number for habits with a target. */
export function HabitTick({ view, day, streak }: { view: HabitView; day: string; streak?: boolean }) {
  const { habit, log, summary, reservesLeft } = view;
  const [act] = useAct();
  const router = useRouter();
  const [state, setState] = useOptimistic<State>(log?.state ?? "clear");
  const save = (next: State, value?: number | null) =>
    act(() => logHabit({ habitId: habit.id, day, state: next, value }), undefined, () => setState(next));
  const amount = habit.target !== null;
  const unit = summary.streakUnit === "week" ? "wk" : "d";

  const menu: MenuItem[] = [
    { label: "Edit", onSelect: () => router.push(`/habits/${habit.id}#edit`) },
    ...(state !== "reserve" ? [{ label: `Use a reserve day (${reservesLeft} left)`, onSelect: () => save("reserve") }] : []),
    ...(state !== "missed" ? [{ label: "Mark as missed", onSelect: () => save("missed") }] : []),
    ...(state !== "clear" ? [{ label: "Clear", onSelect: () => save("clear") }] : []),
  ];

  return (
    <li className="flex min-h-9 items-center gap-2.5 py-0.5">
      <input
        type="checkbox"
        className="tick"
        aria-label={`${habit.title}: kept`}
        checked={state === "done"}
        onChange={(e) => save(e.target.checked ? "done" : "clear", e.target.checked ? habit.target : null)}
      />
      <Link href={`/habits/${habit.id}`} className="min-w-0 flex-1 truncate hover:underline">{habit.title}</Link>
      {state === "reserve" && <span className="text-[0.8125rem] text-soft">Reserve</span>}
      {state === "missed" && <span className="text-[0.8125rem] text-soft">Missed</span>}
      {amount && (
        <label className="flex items-center gap-1 text-[0.8125rem] text-soft">
          <input
            key={log?.value ?? "none"}
            className="w-12 rounded border border-line-strong bg-raised px-1 py-0.5 text-right text-ink pointer-coarse:min-h-9 pointer-coarse:text-base"
            inputMode="decimal"
            aria-label={`${habit.title}: amount`}
            defaultValue={log?.state === "done" ? (log.value ?? "") : ""}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            onBlur={(e) => {
              const text = e.target.value.trim();
              const value = Number(text);
              if (text && !Number.isNaN(value) && value !== log?.value) save("done", value);
              if (!text && log?.state === "done") save("clear");
            }}
          />
          <span>{habit.kind === "avoid" ? "max " : "/ "}{habit.target} {habit.unit}</span>
        </label>
      )}
      {streak && summary.streak > 1 && (
        <span className="text-[0.8125rem] text-soft" title="Current streak">{summary.streak}{unit}</span>
      )}
      <Menu label={`More for "${habit.title}"`} items={menu} />
    </li>
  );
}

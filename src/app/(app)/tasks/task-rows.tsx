"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic } from "react";
import { archiveTask, deleteTask, duplicateTask, planTask, toggleTask } from "@/app/actions";
import { CategoryTag } from "@/components/bits";
import { Due } from "@/components/due";
import { Menu, useAct, useToast } from "@/components/ui";
import { duration, inlineDay, shortDay } from "@/domain/dates";
import { IMPORTANCE } from "@/domain/priority";

export interface TaskRowView {
  id: string; title: string; status: "open" | "done" | "missed" | "archived"; importance: number;
  estimateMin: number | null; dueDate: string | null; startDate: string | null; completedDay: string | null;
  category: { name: string; color: number } | null; goal: string | null;
  repeats: boolean; steps: number; stepsDone: number; planned: boolean;
}

export function TaskRows({ rows, today, view }: { rows: TaskRowView[]; today: string; view: string }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => <Row key={row.id} row={row} today={today} view={view} />)}
    </ul>
  );
}

function Row({ row, today, view }: { row: TaskRowView; today: string; view: string }) {
  const [act, pending] = useAct();
  const toast = useToast();
  const router = useRouter();
  const [done, setDone] = useOptimistic(row.status === "done");
  const open = row.status === "open";
  return (
    <li className="flex items-start gap-3 py-2.5 pr-2 pl-4">
      {row.status === "open" || row.status === "done" ? (
        <input
          type="checkbox"
          className="tick mt-px"
          aria-label={`Done: ${row.title}`}
          checked={done}
          onChange={(e) => {
            const next = e.target.checked;
            act(() => toggleTask({ id: row.id, done: next }), () => next && toast("Done, and added to today"), () => setDone(next));
          }}
        />
      ) : (
        <span className="w-16 shrink-0 text-[0.8125rem] text-soft">{row.status === "missed" ? "Skipped" : "Archived"}</span>
      )}
      <div className="min-w-0 flex-1">
        <Link href={`/tasks/${row.id}`} className="hover:underline">{row.title}</Link>
        <div className="flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-soft empty:hidden">
          {row.importance !== 2 && <span className={row.importance === 4 ? "font-semibold text-ink" : row.importance === 3 ? "font-medium text-ink" : ""}>{IMPORTANCE[row.importance]}</span>}
          {row.category && <CategoryTag {...row.category} />}
          {row.goal && <span className="max-w-52 truncate">{row.goal}</span>}
          {row.estimateMin && <span>{duration(row.estimateMin)}</span>}
          {row.steps > 0 && <span>{row.stepsDone} of {row.steps} steps</span>}
          {row.repeats && <span>Repeats</span>}
          {view === "later" && row.startDate && <span>Starts {inlineDay(row.startDate, today)}</span>}
          {open && row.dueDate && <Due date={row.dueDate} today={today} />}
          {row.completedDay && <span>Finished {shortDay(row.completedDay, today)}</span>}
        </div>
      </div>
      {open &&
        (row.planned ? (
          <span className="mt-px text-[0.8125rem] whitespace-nowrap text-soft">On today</span>
        ) : (
          <button className="btn -my-1 max-sm:hidden" disabled={pending} onClick={() => act(() => planTask({ taskId: row.id }), () => toast("Added to today"))}>
            Do today
          </button>
        ))}
      <div className="-my-1.5">
        <Menu
          label={`More for "${row.title}"`}
          items={[
            ...(open && !row.planned ? [{ label: "Do today", onSelect: () => act(() => planTask({ taskId: row.id }), () => toast("Added to today")) }] : []),
            { label: "Open", onSelect: () => router.push(`/tasks/${row.id}`) },
            { label: "Duplicate", onSelect: () => act(() => duplicateTask({ id: row.id }), (id) => router.push(`/tasks/${id}`)) },
            ...(open ? [{ label: "Archive", onSelect: () => act(() => archiveTask({ id: row.id, archived: true })) }] : []),
            ...(row.status === "archived" || row.status === "missed"
              ? [
                  { label: "Put back", onSelect: () => act(() => archiveTask({ id: row.id, archived: false })) },
                  { label: "Delete for good", danger: true, onSelect: () => act(() => deleteTask({ id: row.id }), () => toast("Deleted")) },
                ]
              : []),
          ]}
        />
      </div>
    </li>
  );
}

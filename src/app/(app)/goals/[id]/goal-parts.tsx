"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic } from "react";
import { addMilestone, addTask, deleteGoal, deleteMilestone, deleteProgress, logProgress, setGoalStatus, setMilestone } from "@/app/actions";
import { ConfirmButton, useAct, useToast } from "@/components/ui";
import { relativeDay } from "@/domain/dates";

export function Milestones({ goalId, items, today }: {
  goalId: string; today: string; items: { id: string; title: string; done: boolean; dueDate: string | null; tasks: { done: number; total: number } | null }[];
}) {
  const [act, pending] = useAct();
  const [list, setList] = useOptimistic(items);
  return (
    <>
      <ul className="mb-2">
        {list.map((m) => (
          <li key={m.id} className="flex min-h-10 items-center gap-3 border-b border-line last:border-0">
            <input
              type="checkbox" className="tick" id={`m-${m.id}`} checked={m.done}
              onChange={(e) => { const done = e.target.checked; act(() => setMilestone({ id: m.id, done }), undefined, () => setList(list.map((x) => (x.id === m.id ? { ...x, done } : x)))); }}
            />
            <label htmlFor={`m-${m.id}`} className={`min-w-0 flex-1 ${m.done ? "text-soft line-through" : ""}`}>{m.title}</label>
            {m.tasks && <span className="text-[0.8125rem] whitespace-nowrap text-soft">{m.tasks.done} of {m.tasks.total} tasks</span>}
            {m.dueDate && !m.done && <span className={`text-[0.8125rem] whitespace-nowrap ${m.dueDate < today ? "text-clay" : "text-soft"}`}>{relativeDay(m.dueDate, today)}</span>}
            <button className="btn btn-bare btn-icon text-soft" aria-label={`Remove milestone "${m.title}"`} onClick={() => act(() => deleteMilestone({ id: m.id }))}><X size={16} /></button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const form = new FormData(el);
          act(() => addMilestone({ goalId, title: String(form.get("title")), dueDate: String(form.get("dueDate")) || null }), () => el.reset());
        }}
      >
        <input className="input min-w-48 flex-1" name="title" aria-label="New milestone" placeholder="Next milestone" required maxLength={200} />
        <input className="input w-40" type="date" name="dueDate" aria-label="Milestone date" />
        <button className="btn" disabled={pending}>Add</button>
      </form>
    </>
  );
}

export function LinkedTask({ goalId, milestones }: { goalId: string; milestones: { id: string; title: string }[] }) {
  const [act, pending] = useAct();
  return (
    <form
      className="mt-2 flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const el = e.currentTarget;
        const form = new FormData(el);
        act(() => addTask({ plan: false, task: { title: String(form.get("title")), goalId, milestoneId: String(form.get("milestoneId") ?? "") || null } }), () => el.reset());
      }}
    >
      <input className="input min-w-48 flex-1" name="title" aria-label="New task for this goal" placeholder="Next task for this goal" required maxLength={200} />
      {milestones.length > 0 && (
        <select className="input w-44" name="milestoneId" aria-label="Milestone"><option value="">No milestone</option>{milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select>
      )}
      <button className="btn" disabled={pending}>Add</button>
    </form>
  );
}

export function NumberProgress({ goalId, unit, logs, today }: { goalId: string; unit: string; today: string; logs: { id: string; day: string; amount: number }[] }) {
  const [act, pending] = useAct();
  return (
    <section>
      <h2 className="h2 mb-2">Log progress</h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          act(() => logProgress({ goalId, amount: Number(new FormData(el).get("amount")) }), () => el.reset());
        }}
      >
        <input className="input w-28" type="number" step="any" name="amount" aria-label={`Amount${unit ? ` in ${unit}` : ""}`} placeholder="+ 5" required />
        <button className="btn" disabled={pending}>Add{unit && ` ${unit}`}</button>
      </form>
      <ul className="mt-2">
        {logs.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-3">
            <span className="text-soft">{relativeDay(l.day, today)}</span>
            <span className="ml-auto">{l.amount > 0 ? "+" : ""}{l.amount}</span>
            <button className="btn btn-bare btn-icon text-soft" aria-label={`Remove ${l.amount} from ${relativeDay(l.day, today)}`} onClick={() => act(() => deleteProgress({ id: l.id }))}><X size={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GoalActions({ id, status }: { id: string; status: "active" | "done" | "archived" }) {
  const [act, pending] = useAct();
  const toast = useToast();
  const router = useRouter();
  const set = (next: typeof status, text: string) => act(() => setGoalStatus({ id, status: next }), (note) => toast(note ?? text));
  return (
    <div className="flex flex-wrap gap-2">
      {status === "active" ? (
        <>
          <button className="btn btn-main" disabled={pending} onClick={() => set("done", "Goal reached")}>Mark as reached</button>
          <button className="btn" disabled={pending} onClick={() => set("archived", "Archived")}>Archive</button>
        </>
      ) : (
        <button className="btn" disabled={pending} onClick={() => set("active", "Active again")}>Make active again</button>
      )}
      <ConfirmButton question="Milestones go too. Tasks and habits stay." confirm="Delete the goal" pending={pending} onConfirm={() => act(() => deleteGoal({ id }), () => { toast("Deleted"); router.push("/goals"); })}>Delete</ConfirmButton>
    </div>
  );
}

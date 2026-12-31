"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef } from "react";
import { addSubtask, archiveTask, deleteSubtask, deleteTask, duplicateTask, planTask, setSubtask, toggleTask } from "@/app/actions";
import { ConfirmButton, useAct, useToast } from "@/components/ui";

export function Steps({ taskId, steps }: { taskId: string; steps: { id: string; title: string; done: boolean }[] }) {
  const [act] = useAct();
  const [items, setItems] = useOptimistic(steps);
  const input = useRef<HTMLInputElement>(null);
  return (
    <section aria-labelledby="steps-title">
      <h2 id="steps-title" className="h2 mb-1">Steps</h2>
      <ul>
        {items.map((s) => (
          <li key={s.id} className="flex min-h-9 items-center gap-3">
            <input
              type="checkbox"
              className="tick"
              id={`step-${s.id}`}
              checked={s.done}
              onChange={(e) => {
                const done = e.target.checked;
                act(() => setSubtask({ id: s.id, done }), undefined, () => setItems(items.map((x) => (x.id === s.id ? { ...x, done } : x))));
              }}
            />
            <label htmlFor={`step-${s.id}`} className={`flex-1 ${s.done ? "text-soft line-through" : ""}`}>{s.title}</label>
            <button className="btn btn-bare btn-icon text-soft" aria-label={`Remove step "${s.title}"`} onClick={() => act(() => deleteSubtask({ id: s.id }))}><X size={16} /></button>
          </li>
        ))}
      </ul>
      <form
        className="mt-1 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const title = input.current!.value.trim();
          if (title) act(() => addSubtask({ taskId, title }), () => { input.current!.value = ""; input.current!.focus(); });
        }}
      >
        <input ref={input} className="input" aria-label="New step" placeholder="Smallest next step" maxLength={200} />
        <button className="btn">Add</button>
      </form>
    </section>
  );
}

export function TaskActions({ id, title, status, repeats, planned }: {
  id: string; title: string; status: "open" | "done" | "missed" | "archived"; repeats: boolean; planned: boolean;
}) {
  const [act, pending] = useAct();
  const toast = useToast();
  const router = useRouter();
  const gone = (text: string) => () => { toast(text); router.push("/tasks"); };
  return (
    <div className="flex flex-wrap gap-2">
      {status === "open" && <button className="btn btn-main" disabled={pending} onClick={() => act(() => toggleTask({ id, done: true }), () => toast("Done"))}>Mark as done</button>}
      {status === "done" && <button className="btn" disabled={pending} onClick={() => act(() => toggleTask({ id, done: false }))}>Not done after all</button>}
      {status === "open" && !planned && <button className="btn" disabled={pending} onClick={() => act(() => planTask({ taskId: id }), () => toast("Added to today"))}>Do today</button>}
      {status === "open" && <Link className="btn" href={`/focus?task=${id}`}>Focus on it</Link>}
      <button className="btn" disabled={pending} onClick={() => act(() => duplicateTask({ id }), (copy) => router.push(`/tasks/${copy}`))}>Duplicate</button>
      {status === "open" && <button className="btn" disabled={pending} onClick={() => act(() => archiveTask({ id, archived: true }), gone("Archived"))}>Archive</button>}
      {(status === "archived" || status === "missed") && <button className="btn" disabled={pending} onClick={() => act(() => archiveTask({ id, archived: false }))}>Put back</button>}
      {repeats && <ConfirmButton question="This and all future ones go." confirm="Stop repeating" pending={pending} onConfirm={() => act(() => deleteTask({ id, stopRepeating: true }), gone("Repeat stopped"))}>Stop repeating</ConfirmButton>}
      <ConfirmButton question={repeats ? "Only this one goes." : "This can't be undone."} confirm={`Delete "${title.length > 24 ? `${title.slice(0, 24)}…` : title}"`} pending={pending} onConfirm={() => act(() => deleteTask({ id }), gone("Deleted"))}>Delete</ConfirmButton>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createGoal, editGoal } from "@/app/actions";
import { Choice, Dialog, Field, useAct, useToast } from "@/components/ui";
import type { Goal } from "@/server/goals";

const HORIZONS = [{ value: "long", label: "Long term" }, { value: "month", label: "This month" }, { value: "week", label: "This week" }] as const;

export function GoalForm({ goal, parents, parentId, onDone }: {
  goal?: Goal; parents: { id: string; title: string }[]; parentId?: string; onDone?: () => void;
}) {
  const [act, pending] = useAct();
  const toast = useToast();
  const router = useRouter();
  const [horizon, setHorizon] = useState<Goal["horizon"]>(goal?.horizon ?? (parentId ? "month" : "long"));
  const [mode, setMode] = useState<Goal["progressMode"]>(goal?.progressMode ?? "work");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (key: string) => String(form.get(key) ?? "").trim();
        const input = {
          title: get("title"), why: get("why"), horizon, progressMode: mode,
          parentId: get("parentId") || null, dueDate: get("dueDate") || null,
          targetValue: mode === "number" ? Number(get("targetValue")) : null, unit: mode === "number" ? get("unit") : "",
        };
        if (goal) act(() => editGoal({ id: goal.id, goal: input }), () => { toast("Saved"); onDone?.(); });
        else act(() => createGoal(input), (id) => { onDone?.(); router.push(`/goals/${id}`); });
      }}
    >
      <Field label="Goal"><input className="input text-base" name="title" defaultValue={goal?.title} required maxLength={200} data-focus={goal ? undefined : ""} /></Field>
      <Field label="Why it matters"><textarea className="input" name="why" defaultValue={goal?.why} maxLength={1000} /></Field>
      <Choice label="Horizon" options={HORIZONS} value={horizon} onChange={setHorizon} />
      <Choice label="Measure progress by" options={[{ value: "work", label: "Milestones and tasks" }, { value: "number", label: "A number" }]} value={mode} onChange={setMode} />
      {mode === "number" && (
        <div className="flex gap-3">
          <Field label="Target"><input className="input w-32" type="number" step="any" min={0.01} name="targetValue" defaultValue={goal?.targetValue ?? ""} required /></Field>
          <Field label="Unit"><input className="input w-40" name="unit" defaultValue={goal?.unit} maxLength={30} placeholder="problems" /></Field>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Target date"><input className="input" type="date" name="dueDate" defaultValue={goal?.dueDate ?? ""} /></Field>
        {parents.length > 0 && (
          <Field label="Part of">
            <select className="input" name="parentId" defaultValue={goal?.parentId ?? parentId ?? ""}>
              <option value="">Nothing bigger</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </Field>
        )}
      </div>
      <button className="btn btn-main" disabled={pending}>{goal ? "Save changes" : "Add goal"}</button>
    </form>
  );
}

export function GoalDialog({ label, title, main, ...props }: { label: string; title: string; main?: boolean } & Parameters<typeof GoalForm>[0]) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={`btn ${main ? "btn-main" : ""}`} onClick={() => setOpen(true)}>{label}</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}><GoalForm {...props} onDone={() => setOpen(false)} /></Dialog>
    </>
  );
}

"use client";

import { useState } from "react";
import { editTask } from "@/app/actions";
import { Choice, Field, useAct, useToast } from "@/components/ui";
import { Weekdays } from "@/components/weekdays";
import { clock, weekday } from "@/domain/dates";
import { DIFFICULTY, ENERGY, IMPORTANCE } from "@/domain/priority";
import type { RecurrenceRule } from "@/domain/recurrence";

const options = (labels: readonly string[]) => labels.slice(1).map((label, i) => ({ value: i + 1, label }));

export interface TaskFormValues {
  id: string; title: string; description: string; notes: string; importance: number; difficulty: number; energy: number;
  categoryId: string | null; goalId: string | null; milestoneId: string | null;
  estimateMin: number | null; startDate: string | null; dueDate: string | null; startMin: number | null; tags: string[]; rule: RecurrenceRule | null;
}

export function TaskForm({ task, categories, goals, milestones, today, weekStartsOn }: {
  task: TaskFormValues; today: string; weekStartsOn: number;
  categories: { id: string; name: string }[];
  goals: { id: string; title: string }[];
  milestones: { id: string; title: string; goalId: string }[];
}) {
  const [act, pending] = useAct();
  const toast = useToast();
  const [importance, setImportance] = useState(task.importance);
  const [difficulty, setDifficulty] = useState(task.difficulty);
  const [energy, setEnergy] = useState(task.energy);
  const [goalId, setGoalId] = useState(task.goalId ?? "");
  const [rule, setRule] = useState(task.rule);
  const goalMilestones = milestones.filter((m) => m.goalId === goalId);

  return (
    <form
      className="sheet space-y-5 p-4 md:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (key: string) => String(form.get(key) ?? "").trim();
        act(
          () =>
            editTask({
              id: task.id,
              task: {
                title: get("title"),
                description: get("description"),
                notes: get("notes"),
                importance,
                difficulty,
                energy,
                categoryId: get("categoryId") || null,
                goalId: goalId || null,
                milestoneId: get("milestoneId") || null,
                estimateMin: get("estimateMin") ? Number(get("estimateMin")) : null,
                startDate: get("startDate") || null,
                dueDate: get("dueDate") || null,
                startMin: get("time") ? Number(get("time").slice(0, 2)) * 60 + Number(get("time").slice(3)) : null,
                tags: get("tags").split(/[\s,]+/).map((t) => t.replace(/^#/, "")).filter(Boolean),
                rule,
              },
            }),
          () => toast("Saved"),
        );
      }}
    >
      <Field label="Title"><input className="input text-base" name="title" defaultValue={task.title} required maxLength={200} /></Field>
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <Choice label="Importance" options={options(IMPORTANCE)} value={importance} onChange={setImportance} />
        <Choice label="Difficulty" options={options(DIFFICULTY)} value={difficulty} onChange={setDifficulty} />
        <Choice label="Energy it takes" options={options(ENERGY)} value={energy} onChange={setEnergy} />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Date"><input className="input" type="date" name="dueDate" defaultValue={task.dueDate ?? ""} /></Field>
        <Field label="Time"><input className="input" type="time" name="time" defaultValue={task.startMin === null ? "" : clock(task.startMin)} /></Field>
        <Field label="Hide until"><input className="input" type="date" name="startDate" defaultValue={task.startDate ?? ""} /></Field>
        <Field label="Minutes it takes"><input className="input" type="number" min={1} max={1440} name="estimateMin" defaultValue={task.estimateMin ?? ""} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          <select className="input" name="categoryId" defaultValue={task.categoryId ?? ""}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Tags" hint="Separate them with spaces."><input className="input" name="tags" defaultValue={task.tags.join(" ")} /></Field>
        {goals.length > 0 && (
          <Field label="Goal it serves">
            <select className="input" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">None</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </Field>
        )}
        {goalMilestones.length > 0 && (
          <Field label="Milestone">
            <select className="input" name="milestoneId" defaultValue={task.milestoneId ?? ""}>
              <option value="">None</option>
              {goalMilestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
          </Field>
        )}
      </div>
      <Repeat rule={rule} onChange={setRule} today={today} weekStartsOn={weekStartsOn} />
      <Field label="Description"><textarea className="input" name="description" defaultValue={task.description} maxLength={5000} /></Field>
      <Field label="Notes while working"><textarea className="input" name="notes" defaultValue={task.notes} maxLength={5000} /></Field>
      <button className="btn btn-main" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
    </form>
  );
}

function Repeat({ rule, onChange, today, weekStartsOn }: {
  rule: RecurrenceRule | null; onChange: (rule: RecurrenceRule | null) => void; today: string; weekStartsOn: number;
}) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <Field label="Repeat">
        <select
          className="input w-48"
          value={rule?.type ?? ""}
          onChange={(e) =>
            onChange(
              e.target.value === "daily" ? { type: "daily", every: 1 }
              : e.target.value === "weekly" ? { type: "weekly", weekdays: [weekday(today)] }
              : e.target.value === "monthly" ? { type: "monthly", day: Number(today.slice(8)) }
              : null,
            )
          }
        >
          <option value="">Never</option>
          <option value="daily">Every few days</option>
          <option value="weekly">On certain weekdays</option>
          <option value="monthly">Once a month</option>
        </select>
      </Field>
      {rule?.type === "daily" && (
        <Field label="Days between">
          <input className="input w-24" type="number" min={1} max={365} value={rule.every} onChange={(e) => onChange({ ...rule, every: Math.max(1, Number(e.target.value)) })} />
        </Field>
      )}
      {rule?.type === "weekly" && (
        <Weekdays label="On" value={rule.weekdays} onChange={(weekdays) => onChange({ ...rule, weekdays })} weekStartsOn={weekStartsOn} />
      )}
      {rule?.type === "monthly" && (
        <Field label="Day of the month" hint="Short months use their last day.">
          <input className="input w-24" type="number" min={1} max={31} value={rule.day} onChange={(e) => onChange({ ...rule, day: Math.min(31, Math.max(1, Number(e.target.value))) })} />
        </Field>
      )}
    </div>
  );
}

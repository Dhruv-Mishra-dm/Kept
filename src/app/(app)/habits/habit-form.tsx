"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createHabit, editHabit } from "@/app/actions";
import { REMINDER_HINT } from "@/components/device";
import { Choice, Field, useAct, useToast } from "@/components/ui";
import { Weekdays } from "@/components/weekdays";
import { addDays } from "@/domain/dates";
import { DIFFICULTY } from "@/domain/priority";
import type { HabitInput } from "@/lib/validation";

type Existing = { id: string } & { [K in keyof HabitInput]-?: Exclude<HabitInput[K], undefined> };

export function HabitForm({ habit, today, weekStartsOn, goals, categories, groups }: {
  habit?: Existing; today: string; weekStartsOn: number; groups: string[];
  goals: { id: string; title: string }[]; categories: { id: string; name: string }[];
}) {
  const [act, pending] = useAct();
  const toast = useToast();
  const router = useRouter();
  const [kind, setKind] = useState(habit?.kind ?? "build");
  const [schedule, setSchedule] = useState(habit?.schedule ?? "days");
  const [weekdays, setWeekdays] = useState(habit?.weekdays ?? [0, 1, 2, 3, 4, 5, 6]);
  const [difficulty, setDifficulty] = useState(habit?.difficulty ?? 2);
  const [measured, setMeasured] = useState((habit?.target ?? null) !== null);
  const [endDate, setEndDate] = useState(habit?.endDate ?? "");

  return (
    <form
      className="sheet max-w-2xl space-y-5 p-4 md:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (key: string) => String(form.get(key) ?? "").trim();
        const input: HabitInput = {
          title: get("title"),
          cue: get("cue"),
          kind,
          schedule,
          weekdays: schedule === "days" ? weekdays : undefined,
          timesPerWeek: schedule === "weekly" ? Number(get("timesPerWeek")) : undefined,
          target: measured ? Number(get("target")) : null,
          unit: measured ? get("unit") : "",
          difficulty,
          grouping: get("grouping"),
          reminder: get("reminder") || null,
          categoryId: get("categoryId") || null,
          goalId: get("goalId") || null,
          endDate: endDate || null,
        };
        if (habit) act(() => editHabit({ id: habit.id, habit: input }), () => toast("Saved"));
        else act(() => createHabit(input), () => { toast("Habit added"); router.push("/habits"); });
      }}
    >
      <Field label="Habit"><input className="input text-base" name="title" defaultValue={habit?.title} placeholder="Read 10 pages" required maxLength={200} autoFocus={!habit} /></Field>
      <Field label="When and where" hint="Habits stick faster when they follow something you already do.">
        <input className="input" name="cue" defaultValue={habit?.cue} placeholder="After breakfast, at my desk" maxLength={200} />
      </Field>
      <Choice label="Kind" value={kind} onChange={setKind} options={[{ value: "build", label: "Do it" }, { value: "avoid", label: "Avoid or limit it" }]} />
      <div className="space-y-3">
        <Choice label="How often" value={schedule} onChange={setSchedule} options={[{ value: "days", label: "On set days" }, { value: "weekly", label: "Some times a week" }]} />
        {schedule === "days" ? (
          <Weekdays label="Days" hideLabel value={weekdays} onChange={setWeekdays} weekStartsOn={weekStartsOn} />
        ) : (
          <Field label="Times a week"><input className="input w-24" type="number" min={1} max={7} name="timesPerWeek" defaultValue={habit?.timesPerWeek ?? 3} required /></Field>
        )}
      </div>
      <div>
        <label className="flex items-center gap-3">
          <input type="checkbox" className="tick" checked={measured} onChange={(e) => setMeasured(e.target.checked)} />
          {kind === "build" ? "Count an amount" : "Allow up to an amount"}
        </label>
        {measured && (
          <div className="mt-3 flex gap-3">
            <Field label={kind === "build" ? "Target" : "Limit"}><input className="input w-28" type="number" min={0.1} step="any" name="target" defaultValue={habit?.target ?? ""} required /></Field>
            <Field label="Unit"><input className="input w-32" name="unit" defaultValue={habit?.unit} placeholder={kind === "build" ? "pages" : "minutes"} maxLength={20} /></Field>
          </div>
        )}
      </div>
      <Choice label="Difficulty" options={DIFFICULTY.slice(1).map((label, i) => ({ value: i + 1, label }))} value={difficulty} onChange={setDifficulty} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Group" hint="A heading such as Morning.">
          <input className="input" name="grouping" list="habit-groups" defaultValue={habit?.grouping} maxLength={40} />
          <datalist id="habit-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </Field>
        <Field label="Reminder" hint={REMINDER_HINT}>
          <input className="input" type="time" name="reminder" defaultValue={habit?.reminder ?? ""} />
        </Field>
        <Field label="Category">
          <select className="input" name="categoryId" defaultValue={habit?.categoryId ?? ""}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        {goals.length > 0 && (
          <Field label="Goal it serves">
            <select className="input" name="goalId" defaultValue={habit?.goalId ?? ""}>
              <option value="">None</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </Field>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Ends on" hint="Leave empty to keep going.">
          <input className="input w-44" type="date" min={today} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <button type="button" className="btn mb-6" onClick={() => setEndDate(addDays(today, 29))}>Make it a 30-day challenge</button>
      </div>
      <button className="btn btn-main" disabled={pending}>{habit ? "Save changes" : "Add habit"}</button>
    </form>
  );
}

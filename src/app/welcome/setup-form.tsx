"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { completeSetup } from "@/app/actions";
import { Choice, Field, useAct } from "@/components/ui";

const STARTERS = ["Read for 10 minutes", "Exercise", "Study or practise a skill", "Tidy up for 5 minutes", "Phone away before bed"];
const FOCUS = [
  { value: 0, label: "Off" }, { value: 60, label: "1h" }, { value: 120, label: "2h" }, { value: 180, label: "3h" }, { value: 240, label: "4h" },
];
const never = () => () => {};

export function SetupForm({ zones }: { zones: string[] }) {
  const [act, pending] = useAct();
  const router = useRouter();
  const here = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "UTC");
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState(120);
  const [habits, setHabits] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const timezone = picked ?? here;

  return (
    <form
      className="mt-8 space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        const all = [...habits, own.trim()].filter(Boolean);
        act(() => completeSetup({ timezone, focusTargetMin: focus, habits: all }), () => router.push("/today"));
      }}
    >
      <Field label="Your time zone" hint="Your day runs from 4am to 4am, so late nights count for the day you're still in.">
        <select className="input" value={timezone} onChange={(e) => setPicked(e.target.value)}>
          {!zones.includes(timezone) && <option value={timezone}>{timezone.replaceAll("_", " ")}</option>}
          {zones.map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}
        </select>
      </Field>
      <div>
        <Choice label="Focused work you aim for each day" options={FOCUS} value={focus} onChange={setFocus} />
        <p className="mt-1 text-[0.8125rem] text-soft">Off means focus time never affects your score.</p>
      </div>
      <fieldset>
        <legend className="mb-1 font-medium">Habits to start with</legend>
        <p className="mb-3 text-soft">One or two is plenty. You can skip this.</p>
        <div className="space-y-2.5">
          {STARTERS.map((title) => (
            <label key={title} className="flex items-center gap-3">
              <input
                type="checkbox"
                className="tick"
                checked={habits.includes(title)}
                onChange={(e) => setHabits(e.target.checked ? [...habits, title] : habits.filter((h) => h !== title))}
              />
              {title}
            </label>
          ))}
        </div>
        <Field label="Or write your own" className="mt-4">
          <input className="input" value={own} maxLength={200} onChange={(e) => setOwn(e.target.value)} />
        </Field>
      </fieldset>
      <button className="btn btn-main" disabled={pending}>{pending ? "Setting up…" : "Start"}</button>
    </form>
  );
}

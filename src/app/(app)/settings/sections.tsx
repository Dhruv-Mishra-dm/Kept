"use client";

import { useState, useSyncExternalStore } from "react";
import { addMetric, removeCategory, removeMetric, saveCategory, saveSettings, saveWeights } from "@/app/actions";
import { Choice, Field, useAct, useToast } from "@/components/ui";
import { Weekdays } from "@/components/weekdays";
import { DEFAULT_WEIGHTS, PART_LABELS, type PartKey, type ScoreWeights } from "@/domain/scoring";

const Section = ({ id, title, text, children }: { id: string; title: string; text?: string; children: React.ReactNode }) => (
  <section id={id} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="h2">{title}</h2>
    {text && <p className="max-w-[65ch] text-soft">{text}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

type SettingsInput = Parameters<typeof saveSettings>[0];

export function General({ settings, timezone }: { settings: SettingsInput; timezone: string }) {
  const [act, pending] = useAct();
  const toast = useToast();
  const [weekStartsOn, setWeek] = useState(settings.weekStartsOn);
  const [rest, setRest] = useState(settings.restWeekdays);
  return (
    <Section id="days" title="Days and planning">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const num = (key: string) => Number(form.get(key));
          act(
            () =>
              saveSettings({
                dayStartHour: num("dayStartHour"), weekStartsOn, restWeekdays: rest,
                focusTargetMin: num("focusTargetMin"), taskLimit: num("taskLimit"),
                focusMin: num("focusMin"), shortBreakMin: num("shortBreakMin"), longBreakMin: num("longBreakMin"),
              }),
            () => toast("Saved"),
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="A new day starts at" hint={`By the clock where you are, now ${timezone.replaceAll("_", " ")}. It follows you when you travel.`}>
            <select className="input" name="dayStartHour" defaultValue={settings.dayStartHour}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((h) => <option key={h} value={h}>{h === 0 ? "Midnight" : `${h} am`}</option>)}
            </select>
          </Field>
          <Field label="Tasks that count each day" hint="More than this on a plan are a bonus.">
            <input className="input" type="number" name="taskLimit" min={3} max={12} defaultValue={settings.taskLimit} required />
          </Field>
          <Field label="Focus target in minutes" hint="0 leaves focus out of the score.">
            <input className="input" type="number" name="focusTargetMin" min={0} max={360} step={5} defaultValue={settings.focusTargetMin} required />
          </Field>
        </div>
        <Choice label="Week starts on" options={[{ value: 1, label: "Monday" }, { value: 0, label: "Sunday" }, { value: 6, label: "Saturday" }]} value={weekStartsOn} onChange={(v) => setWeek(v as 0 | 1 | 6)} />
        <div>
          <Weekdays label="Weekly rest days" value={rest} onChange={setRest} weekStartsOn={weekStartsOn} />
          <p className="mt-1 text-[0.8125rem] text-soft">Nothing is expected on these, and they stay out of your averages.</p>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Focus session"><input className="input" type="number" name="focusMin" min={5} max={180} defaultValue={settings.focusMin} required /></Field>
          <Field label="Short break"><input className="input" type="number" name="shortBreakMin" min={1} max={60} defaultValue={settings.shortBreakMin} required /></Field>
          <Field label="Long break"><input className="input" type="number" name="longBreakMin" min={1} max={120} defaultValue={settings.longBreakMin} required /></Field>
        </div>
        <button className="btn btn-main" disabled={pending}>Save</button>
      </form>
    </Section>
  );
}

export function Weights({ weights, custom }: { weights: ScoreWeights; custom: boolean }) {
  const [act, pending] = useAct();
  const toast = useToast();
  const [values, setValues] = useState(weights);
  const total = Object.values(values).reduce((a, b) => a + b, 0);
  return (
    <Section id="weights" title="Score weights" text="What each part of the day is worth. Changes apply from today. Stored scores keep the weights they were given.">
      <form onSubmit={(e) => { e.preventDefault(); act(() => saveWeights(values), () => toast("Saved")); }}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {(Object.keys(DEFAULT_WEIGHTS) as PartKey[]).map((k) => (
            <Field key={k} label={PART_LABELS[k]} hint={total ? `${Math.round((values[k] / total) * 100)}% of the score` : "–"}>
              <input className="input" type="number" min={0} max={100} value={values[k]} onChange={(e) => setValues({ ...values, [k]: Number(e.target.value) })} />
            </Field>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button className="btn btn-main" disabled={pending}>Save weights</button>
          {custom && <button type="button" className="btn" disabled={pending} onClick={() => act(() => saveWeights(null), () => toast("Back to the defaults"))}>Use the defaults</button>}
        </div>
      </form>
    </Section>
  );
}

export function Categories({ items }: { items: { id: string; name: string; color: number }[] }) {
  const [act, pending] = useAct();
  const toast = useToast();
  return (
    <Section id="categories" title="Categories" text="Removing one hides it from lists. Finished work keeps it.">
      <ul>
        {items.map((c) => (
          <li key={c.id} className="flex items-center gap-2 border-b border-line py-1.5">
            <Swatch value={c.color} label={`Colour of ${c.name}`} onChange={(color) => act(() => saveCategory({ ...c, color }))} />
            <input
              key={c.name}
              className="input border-transparent bg-transparent hover:border-line-strong focus:border-line-strong"
              aria-label={`Name of ${c.name}`}
              defaultValue={c.name}
              maxLength={40}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (!name) e.target.value = c.name;
                else if (name !== c.name) act(() => saveCategory({ ...c, name }), () => toast("Renamed"));
              }}
            />
            <button className="btn btn-bare" disabled={pending} aria-label={`Remove ${c.name}`} onClick={() => act(() => removeCategory({ id: c.id }))}>Remove</button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          act(() => saveCategory({ name: String(new FormData(el).get("name")), color: items.length % 8 }), () => el.reset());
        }}
      >
        <input className="input max-w-xs" name="name" aria-label="New category" placeholder="New category" maxLength={40} required />
        <button className="btn" disabled={pending}>Add</button>
      </form>
    </Section>
  );
}

const COLORS = ["Blue", "Orange", "Teal", "Yellow", "Pink", "Green", "Violet", "Red"];
function Swatch({ value, label, onChange }: { value: number; label: string; onChange: (n: number) => void }) {
  return (
    <span className="relative grid size-8.5 shrink-0 place-content-center rounded-md has-focus-visible:outline-2 has-focus-visible:outline-ink">
      <span aria-hidden className="size-3.5 rounded-full" style={{ background: `var(--c${value % 8})` }} />
      <select aria-label={label} className="absolute inset-0 cursor-pointer opacity-0" value={value % 8} onChange={(e) => onChange(Number(e.target.value))}>
        {COLORS.map((c, i) => <option key={c} value={i}>{c}</option>)}
      </select>
    </span>
  );
}

export function Numbers({ items }: { items: { id: string; name: string; unit: string }[] }) {
  const [act, pending] = useAct();
  return (
    <Section id="numbers" title="Daily numbers" text="Things you measure once a day, such as sleep or weight. They show on Today and in the journal, and never affect the score.">
      <ul className="max-w-md">
        {items.map((m) => (
          <li key={m.id} className="flex items-center justify-between border-b border-line py-1">
            <span>{m.name}{m.unit && <span className="text-soft"> ({m.unit})</span>}</span>
            <button className="btn btn-bare" disabled={pending} aria-label={`Remove ${m.name}`} onClick={() => act(() => removeMetric({ id: m.id }))}>Remove</button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const form = new FormData(el);
          act(() => addMetric({ name: String(form.get("name")), unit: String(form.get("unit")) }), () => el.reset());
        }}
      >
        <input className="input" name="name" aria-label="Name" placeholder="Screen time" maxLength={30} required />
        <input className="input w-24 shrink-0" name="unit" aria-label="Unit" placeholder="h" maxLength={10} />
        <button className="btn" disabled={pending}>Add</button>
      </form>
    </Section>
  );
}

const THEMES = [{ value: "system", label: "Same as device" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }];
const nothing = () => () => {};

export function Appearance({ theme }: { theme: string }) {
  const [value, setValue] = useState(theme);
  const [asked, setAsked] = useState<string | null>(null);
  const known = useSyncExternalStore(nothing, () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission), () => "default");
  const permission = asked ?? known;
  return (
    <Section id="appearance" title="Appearance and reminders">
      <Choice
        label="Theme"
        options={THEMES}
        value={value}
        onChange={(next) => {
          setValue(next);
          document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
          if (next === "system") delete document.documentElement.dataset.theme;
          else document.documentElement.dataset.theme = next;
        }}
      />
      <div className="mt-5">
        <p className="font-medium">Notifications</p>
        <p className="mb-2 max-w-[65ch] text-soft">For habit reminders and when the focus timer ends. They work only while the app is open in a tab, because there is no push service.</p>
        {permission === "granted" ? <p>On for this browser.</p>
          : permission === "denied" ? <p>Blocked for this browser. Allow them in the browser&rsquo;s settings for this site.</p>
          : permission === "unsupported" ? <p>This browser doesn&rsquo;t support them.</p>
          : <button className="btn" onClick={async () => setAsked(await Notification.requestPermission())}>Turn on notifications</button>}
      </div>
    </Section>
  );
}

export function Data() {
  return (
    <Section id="data" title="Your data" text="Everything is kept in one file on this computer. Nothing is sent anywhere.">
      <div className="flex flex-wrap gap-2">
        <a className="btn" href="/api/export" download>Export everything (JSON)</a>
        <a className="btn" href="/api/export?format=csv" download>Export tasks (CSV)</a>
      </div>
    </Section>
  );
}

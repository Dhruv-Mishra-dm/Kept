"use client";

import { useEffect, useRef, useState } from "react";
import { deleteDistraction, deleteFocus, discardFocus, finishFocus, logDistraction, logFocus, pauseFocus, startFocus } from "@/app/actions";
import type { RunningTimer } from "@/components/shell";
import { Choice, ConfirmButton, Field, useAct, useToast } from "@/components/ui";
import { X } from "lucide-react";
import { notify } from "@/lib/notify";

type TaskOption = { id: string; title: string; today: boolean };

/** Null until the browser takes over, because server and browser clocks never agree. */
function useNow(active: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick);
    const id = setInterval(tick, 500);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [active]);
  return now;
}
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Even-width digits stop the clock from jumping, but would also stretch the colon. */
const Clock = ({ text }: { text: string }) => {
  const [m, s] = text.split(":");
  return <>{m}<span className="[font-variant-numeric:normal]">:</span>{s}</>;
};

export function FocusTimer({ running, taskTitle, tasks, lengths, breaks, doneToday, initialTask }: {
  running: RunningTimer | null; taskTitle: string | null; tasks: TaskOption[]; initialTask: string;
  lengths: { focus: number }; breaks: { short: number; long: number }; doneToday: number;
}) {
  const [act, pending] = useAct();
  const toast = useToast();
  const presets = [...new Set([15, lengths.focus, 50, 90])].sort((a, b) => a - b);
  const [minutes, setMinutes] = useState(lengths.focus);
  const [taskId, setTaskId] = useState(initialTask);
  const [breakEnds, setBreakEnds] = useState<number | null>(null);
  const now = useNow(!!running || breakEnds !== null);
  const rang = useRef<number | null>(null);

  const left = running && now !== null ? running.plannedMin * 60_000 - ((running.pausedAt ?? now) - running.startedAt - running.pausedMs) : null;
  const breakLeft = breakEnds !== null && now !== null ? breakEnds - now : null;

  useEffect(() => {
    if (breakLeft !== null && breakLeft <= 0 && rang.current !== breakEnds) {
      rang.current = breakEnds;
      notify("Break is over");
    }
  }, [breakLeft, breakEnds]);

  if (running) {
    return (
      <div className="sheet p-5 md:p-8">
        <p className="text-soft">{running.pausedAt ? "Paused" : left !== null && left <= 0 ? "Time is up. Finish, or keep going a little." : "Focusing"}</p>
        <p className="text-lg font-semibold">{taskTitle ?? "No task chosen"}</p>
        <p className="nums my-4 text-7xl leading-none font-bold tracking-tight md:text-8xl" role="timer" aria-label="Time left">
          <Clock text={left === null ? mmss(running.plannedMin * 60_000) : left > 0 ? mmss(left) : `+${mmss(-left)}`} />
        </p>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const accomplished = String(new FormData(e.currentTarget).get("accomplished") ?? "");
            act(() => finishFocus({ accomplished }), (note) => {
              toast(note ?? "Logged");
              // A session too short to log hasn't earned a break.
              if (left !== null && running.plannedMin * 60_000 - left >= 30_000) setBreakEnds(Date.now() + ((doneToday + 1) % 4 === 0 ? breaks.long : breaks.short) * 60_000);
            });
          }}
        >
          <Field label="What did you get done?"><input className="input" name="accomplished" maxLength={500} /></Field>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-main" disabled={pending}>Finish and log</button>
            <button type="button" className="btn" disabled={pending} onClick={() => act(() => pauseFocus({ paused: !running.pausedAt }))}>{running.pausedAt ? "Resume" : "Pause"}</button>
            <ConfirmButton question="Nothing will be logged." confirm="Discard the session" pending={pending} onConfirm={() => act(() => discardFocus({}))}>Discard</ConfirmButton>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="sheet p-5 md:p-8">
      {breakEnds !== null && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
          <p><b className="nums text-2xl font-bold">{breakLeft !== null && <Clock text={mmss(breakLeft)} />}</b> <span className="text-soft">{breakLeft !== null && breakLeft <= 0 ? "Break is over." : "Break. Stand up and look at something far away."}</span></p>
          <button className="btn btn-bare" onClick={() => setBreakEnds(null)}>{breakLeft !== null && breakLeft <= 0 ? "Clear" : "Skip the break"}</button>
        </div>
      )}
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => startFocus({ taskId: taskId || null, plannedMin: minutes }), () => setBreakEnds(null));
        }}
      >
        <Field label="Working on">
          <select className="input text-base" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">No particular task</option>
            {tasks.some((t) => t.today) && <optgroup label="On today's plan">{tasks.filter((t) => t.today).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
            {tasks.some((t) => !t.today) && <optgroup label="Other open tasks">{tasks.filter((t) => !t.today).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
          </select>
        </Field>
        <div className="flex flex-wrap items-end gap-3">
          <Choice label="Minutes" options={presets.map((n) => ({ value: n, label: n }))} value={minutes} onChange={setMinutes} />
          <Field label="Or your own"><input className="input w-24" type="number" min={5} max={180} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} required /></Field>
        </div>
        <button className="btn btn-main min-h-11 px-6 text-base" disabled={pending}>Start</button>
      </form>
    </div>
  );
}

export function ManualLog({ tasks, today, yesterday }: { tasks: TaskOption[]; today: string; yesterday: string }) {
  const [act, pending] = useAct();
  const toast = useToast();
  return (
    <details>
      <summary className="font-medium">Log time you forgot to track</summary>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const form = new FormData(el);
          const get = (key: string) => String(form.get(key) ?? "");
          act(
            () => logFocus({ day: get("day"), minutes: Number(get("minutes")), taskId: get("taskId") || null, accomplished: get("accomplished") }),
            () => { el.reset(); toast("Logged"); },
          );
        }}
      >
        <Field label="Minutes"><input className="input" type="number" name="minutes" min={1} max={600} required /></Field>
        <Field label="Day"><select className="input" name="day"><option value={today}>Today</option><option value={yesterday}>Yesterday</option></select></Field>
        <Field label="Task" className="sm:col-span-2">
          <select className="input" name="taskId"><option value="">None</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
        </Field>
        <Field label="What got done" className="sm:col-span-2"><input className="input" name="accomplished" maxLength={500} /></Field>
        <div><button className="btn" disabled={pending}>Log it</button></div>
      </form>
    </details>
  );
}

export function Distractions({ items, labels }: { items: { id: string; label: string; minutes: number }[]; labels: string[] }) {
  const [act, pending] = useAct();
  return (
    <section aria-labelledby="lost-title">
      <h2 id="lost-title" className="h2">Distractions today</h2>
      <p className="mb-2 text-soft">Writing one down makes it easier to let go. It never affects your score.</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const form = new FormData(el);
          act(() => logDistraction({ label: String(form.get("label")), minutes: Number(form.get("minutes") || 0) }), () => el.reset());
        }}
      >
        <input className="input" name="label" list="distraction-labels" placeholder="What was it?" aria-label="Distraction" maxLength={60} required />
        <datalist id="distraction-labels">{labels.map((l) => <option key={l} value={l} />)}</datalist>
        <input className="input w-20 shrink-0" type="number" name="minutes" min={0} max={600} placeholder="min" aria-label="Minutes lost" />
        <button className="btn" disabled={pending}>Add</button>
      </form>
      <ul className="mt-2">
        {items.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">{d.label}{d.minutes > 0 && <span className="text-soft">, {d.minutes} min</span>}</span>
            <button className="btn btn-bare btn-icon text-soft" aria-label={`Remove "${d.label}"`} onClick={() => act(() => deleteDistraction({ id: d.id }))}><X size={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RemoveSession({ id, label }: { id: string; label: string }) {
  const [act, pending] = useAct();
  return <button className="btn btn-bare btn-icon text-soft" disabled={pending} aria-label={label} onClick={() => act(() => deleteFocus({ id }))}><X size={16} /></button>;
}

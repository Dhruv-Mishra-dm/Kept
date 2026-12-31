"use client";

import { useRef, useState } from "react";
import { addTasks } from "@/app/actions";
import { useAct, useToast } from "@/components/ui";
import { clock, type Day, duration, shortDay, WEEKDAYS, weekday } from "@/domain/dates";
import { parseQuickAdd } from "@/domain/quick-add";
import { describeRule, ordinal, type RecurrenceRule } from "@/domain/recurrence";

type Repeat = "never" | "daily" | "weekdays" | "weekly" | "monthly";

const ruleFor = (repeat: Repeat, day: Day): RecurrenceRule | undefined =>
  repeat === "daily" ? { type: "daily", every: 1 }
  : repeat === "weekdays" ? { type: "weekly", weekdays: [1, 2, 3, 4, 5] }
  : repeat === "weekly" ? { type: "weekly", weekdays: [weekday(day)] }
  : repeat === "monthly" ? { type: "monthly", day: Number(day.slice(8)) }
  : undefined;

/** One line makes one task. A pasted list makes one task for each line, and a line may name its own day. */
export function AddTasks({ day, today, categories }: { day: Day; today: Day; categories: { id: string; name: string }[] }) {
  const [text, setText] = useState("");
  const [time, setTime] = useState("");
  const [repeat, setRepeat] = useState<Repeat>("never");
  const [act, pending] = useAct();
  const toast = useToast();
  const box = useRef<HTMLTextAreaElement>(null);

  const startMin = time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : undefined;
  const tasks = text.split("\n").map((line) => line.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean).map((line) => {
    const found = parseQuickAdd(line, today, categories, day);
    const dueDate = found.dueDate ?? day;
    // Waits out of the way until its day, then puts itself on the plan.
    return { startMin, rule: ruleFor(repeat, dueDate), ...found, dueDate, startDate: dueDate };
  });
  const [first] = tasks;
  const read = first && [
    first.dueDate !== day && shortDay(first.dueDate, today),
    first.startMin !== undefined && clock(first.startMin),
    first.rule && describeRule(first.rule),
    first.estimateMin && duration(first.estimateMin),
  ].filter(Boolean);

  const submit = () => {
    if (!tasks.length || pending) return;
    act(() => addTasks({ tasks }), () => {
      if (tasks.length > 1) toast(`${tasks.length} tasks added`);
      else if (first.dueDate !== day) toast(`Added on ${shortDay(first.dueDate, today)}`);
      setText("");
      setTime("");
      setRepeat("never");
      box.current?.focus();
    });
  };

  return (
    <form className="sheet p-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <textarea
        ref={box}
        className="input min-h-0 resize-none"
        rows={1}
        aria-label="New task"
        aria-describedby="add-hint"
        placeholder="Add a task"
        enterKeyHint="done"
        value={text}
        maxLength={20_000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          submit();
        }}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <input className="input w-32 flex-none" type="time" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} />
        <select className="input min-w-0 flex-1" aria-label="Repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
          <option value="never">Once</option>
          <option value="daily">Every day</option>
          <option value="weekdays">Monday to Friday</option>
          <option value="weekly">Every {WEEKDAYS[weekday(day)]}</option>
          <option value="monthly">Monthly on the {ordinal(Number(day.slice(8)))}</option>
        </select>
        <button className="btn btn-main" disabled={pending || !tasks.length}>{tasks.length > 1 ? `Add ${tasks.length}` : "Add"}</button>
      </div>
      <p id="add-hint" className="mt-2 text-[0.8125rem] text-soft" aria-live="polite">
        {tasks.length > 1 ? `${tasks.length} tasks. A line without a date goes on ${shortDay(day, today)}.`
          : read?.length ? <><span className="font-medium text-ink">{first.title}</span>, {read.join(", ")}</>
          : "Enter saves it. You can paste a whole list, one task a line."}
      </p>
    </form>
  );
}

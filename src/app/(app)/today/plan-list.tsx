"use client";

import {
  closestCenter, DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, useSensor, useSensors,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Highlighter } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState } from "react";
import {
  arrangePlan, commitPlan, draftPlan, moveItem, planTask, reopenPlan, setActual, setStart, toggleTask, unplan,
} from "@/app/actions";
import { QUICK_ADD_HINT } from "@/components/device";
import { CategoryTag, Empty } from "@/components/bits";
import { Due } from "@/components/due";
import { Dialog, Field, Menu, type MenuItem, useAct } from "@/components/ui";
import { addDays, clock, duration } from "@/domain/dates";
import type { PlanItemView, TodayData } from "@/server/today";

type Data = Pick<TodayData, "day" | "isToday" | "items" | "committed" | "rest" | "suggestions" | "typical"> & { taskLimit: number };

const topFirst = (items: PlanItemView[]) =>
  [...items].sort((a, b) => (a.topRank ?? 9) - (b.topRank ?? 9));

export function PlanList({ day, isToday, items: saved, committed, rest, suggestions, typical, taskLimit }: Data) {
  const [act, pending] = useAct();
  const [items, setItems] = useOptimistic(saved);
  const [dialog, setDialog] = useState<{ kind: "move" | "time"; item: PlanItemView } | null>(null);
  const router = useRouter();
  const today = isToday ? day : addDays(day, 1);
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const top = items.filter((i) => i.topRank !== null);
  const arrange = (next: PlanItemView[]) => {
    let rank = 0;
    const ranked = topFirst(next).map((i) => (i.topRank === null ? i : { ...i, topRank: ++rank }));
    act(
      () => arrangePlan({ day, ids: ranked.map((i) => i.id), top: ranked.filter((i) => i.topRank).map((i) => i.id) }),
      undefined,
      () => setItems(ranked),
    );
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const at = (id: unknown) => items.findIndex((i) => i.id === id);
    const moved = arrayMove(items, at(active.id), at(over.id));
    let rank = 0;
    arrange(moved.map((i) => (i.topRank === null ? i : { ...i, topRank: ++rank })));
  };
  const toggleTop = (item: PlanItemView) =>
    arrange(items.map((i) => (i.id === item.id ? { ...i, topRank: item.topRank ? null : 3.5 } : i)));
  const toggle = (item: PlanItemView, done: boolean) =>
    act(
      () => toggleTask({ id: item.taskId!, done, day }),
      undefined,
      () => setItems(items.map((i) => (i.id === item.id ? { ...i, outcome: done ? "done" : "open" } : i))),
    );

  const menuFor = (item: PlanItemView): MenuItem[] => {
    const open = item.outcome === "open" && !!item.taskId;
    return [
      ...(item.taskId ? [{ label: "Open task", onSelect: () => router.push(`/tasks/${item.taskId}`) }] : []),
      ...(open ? [{ label: "Focus on it", onSelect: () => router.push(`/focus?task=${item.taskId}`) }] : []),
      ...(open ? [{ label: item.startMin === null ? "Set a time" : "Change the time", onSelect: () => setDialog({ kind: "time", item }) }] : []),
      ...(open
        ? [
            { label: isToday ? "Move to tomorrow" : "Move to today", onSelect: () => act(() => moveItem({ id: item.id, to: addDays(day, 1) })) },
            { label: "Move to another day", onSelect: () => setDialog({ kind: "move", item }) },
          ]
        : []),
      ...(item.outcome === "open" ? [{ label: "Take off the plan", onSelect: () => act(() => unplan({ id: item.id })) }] : []),
      ...(open ? [{ label: "Drop the task", danger: true, onSelect: () => act(() => moveItem({ id: item.id, to: "drop" })) }] : []),
    ];
  };

  const planned = items.filter((i) => i.outcome !== "dropped" && i.outcome !== "moved" && !i.late);
  const minutes = planned.reduce((sum, i) => sum + (i.estimateMin ?? 0), 0);
  const unknown = planned.filter((i) => !i.estimateMin).length;
  const over = typical !== null && minutes > typical * 1.25;

  return (
    <section aria-labelledby="plan-title">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="plan-title" className="h2">{committed ? "The plan" : "What is today for?"}</h2>
        {committed && isToday && !items.some((i) => i.outcome === "done" && !i.late) && (
          <button className="btn btn-bare" disabled={pending} onClick={() => act(() => reopenPlan({}))}>Change the plan</button>
        )}
      </div>

      <div className="sheet">
        {items.length === 0 ? (
          <Empty title={rest ? "Rest day" : isToday ? "Nothing planned yet" : "Nothing was planned"}>
            {rest
              ? "Nothing is expected, and today stays out of your averages."
              : isToday
                ? `Pick tasks from the list below, ${QUICK_ADD_HINT}.`
                : "Work you finished without a plan still counts as done, just not towards a score."}
          </Empty>
        ) : (
          <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
              <ul className="divide-y divide-line">
                {items.map((item) => (
                  <Row
                    key={item.id}
                    item={item}
                    today={today}
                    committed={committed}
                    canTop={!committed && item.importance >= 2 && (item.topRank !== null || top.length < 3)}
                    onTop={() => toggleTop(item)}
                    onToggle={(done) => toggle(item, done)}
                    onActual={(actualMin) => act(() => setActual({ id: item.taskId!, actualMin }))}
                    menu={menuFor(item)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}

        {!committed && isToday && items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line px-4 py-3">
            <div className="max-w-[48ch]">
              <p>
                <b className="font-semibold">{duration(minutes)}</b> planned
                {unknown > 0 && <span className="text-soft">, {unknown} without an estimate</span>}
                {typical !== null && <span className="text-soft">. You usually finish about {duration(typical)}</span>}.
              </p>
              {over ? (
                <p className="font-medium text-clay">That is {duration(minutes - typical)} more than usual. Consider moving something.</p>
              ) : planned.length > taskLimit ? (
                <p className="text-soft">Only the {taskLimit} most important count. The rest are a bonus.</p>
              ) : top.length === 0 && items.some((i) => i.importance >= 2) ? (
                <p className="text-soft">Highlight up to three that matter most.</p>
              ) : null}
            </div>
            <button className="btn btn-main" disabled={pending} onClick={() => act(() => commitPlan({}))}>Commit to this plan</button>
          </div>
        )}
      </div>

      {isToday && suggestions.length > 0 && (
        <div className="mt-5">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="font-semibold">{committed ? "Other open tasks" : "Open tasks, most pressing first"}</h3>
            {!committed && items.length === 0 && (
              <button className="btn btn-bare" disabled={pending} onClick={() => act(() => draftPlan({}))}>Pick for me</button>
            )}
          </div>
          <ul>
            {suggestions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 border-b border-line py-1.5 last:border-0">
                <button className="btn btn-icon" aria-label={`Plan "${s.title}" for today`} disabled={pending} onClick={() => act(() => planTask({ taskId: s.id }))}>
                  <PlusSmall />
                </button>
                <Link href={`/tasks/${s.id}`} className="min-w-0 flex-1 truncate hover:underline">{s.title}</Link>
                <span className="hidden gap-3 text-[0.8125rem] text-soft sm:flex">
                  {s.category && <CategoryTag {...s.category} />}
                  {s.estimateMin && <span>{duration(s.estimateMin)}</span>}
                </span>
                {s.dueDate && <Due date={s.dueDate} today={today} />}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.kind === "time" ? `When will you do "${dialog.item.title}"?` : `Move "${dialog?.item.title ?? ""}"`}
      >
        {dialog && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("value") ?? "");
              const { item, kind } = dialog;
              setDialog(null);
              if (kind === "move") return act(() => moveItem({ id: item.id, to: value }));
              const [h, m] = value.split(":").map(Number);
              act(() => setStart({ id: item.id, startMin: value ? h * 60 + m : null }));
            }}
          >
            {dialog.kind === "move" ? (
              <Field label="New day"><input className="input" type="date" name="value" min={today} defaultValue={addDays(today, 1)} required /></Field>
            ) : (
              <Field label="Start time" hint="Leave it empty to remove the time.">
                <input className="input" type="time" name="value" defaultValue={dialog.item.startMin === null ? "" : clock(dialog.item.startMin)} />
              </Field>
            )}
            <div className="mt-4 flex justify-end"><button className="btn btn-main">Save</button></div>
          </form>
        )}
      </Dialog>
    </section>
  );
}

function Row({ item, today, committed, canTop, onTop, onToggle, onActual, menu }: {
  item: PlanItemView; today: string; committed: boolean; canTop: boolean;
  onTop: () => void; onToggle: (done: boolean) => void; onActual: (minutes: number | null) => void; menu: MenuItem[];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const done = item.outcome === "done";
  const gone = item.outcome === "moved" || item.outcome === "dropped" || !item.taskId;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group flex items-start gap-2.5 py-2.5 pr-2 pl-1.5 first:rounded-t-[9px] ${isDragging ? "relative z-10 bg-raised shadow-[0_8px_24px_rgb(10_16_13/0.18)]" : ""}`}
    >
      <button
        ref={setActivatorNodeRef}
        className="mt-px shrink-0 cursor-grab touch-none rounded text-soft opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
        {...attributes}
        {...listeners}
        aria-label={`Reorder "${item.title}"`}
      >
        <GripVertical size={16} />
      </button>
      <input
        type="checkbox"
        className="tick mt-px"
        aria-label={`Done: ${item.title}`}
        checked={done}
        disabled={gone && !done}
        onChange={(e) => onToggle(e.target.checked)}
      />
      <div className="min-w-0 flex-1">
        <p className={`${item.topRank ? "font-semibold" : ""} ${gone && !done ? "text-soft line-through" : ""}`}>
          {item.taskId ? (
            <Link href={`/tasks/${item.taskId}`} className={item.topRank ? "hl" : "hover:underline"}>{item.title}</Link>
          ) : (
            <span className={item.topRank ? "hl" : ""}>{item.title}</span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-soft empty:hidden">
          {item.outcome === "moved" && <span>Moved to another day</span>}
          {item.outcome === "dropped" && <span>Dropped</span>}
          {item.startMin !== null && <span className="font-medium text-ink">{clock(item.startMin)}</span>}
          {item.category && <CategoryTag {...item.category} />}
          {item.estimateMin && !done && <span>{duration(item.estimateMin)}</span>}
          {item.estimateMin && done && <Took estimate={item.estimateMin} actual={item.actualMin} onSave={onActual} />}
          {item.steps > 0 && <span>{item.stepsDone} of {item.steps} steps</span>}
          {item.dueDate && item.dueDate !== today && !done && <Due date={item.dueDate} today={today} />}
          {item.repeats && <span>Repeats</span>}
          {item.late && committed && <span>Added later</span>}
        </div>
      </div>
      {!committed && !done && (
        <button
          className="btn btn-bare btn-icon -my-1.5 aria-pressed:bg-hl aria-pressed:text-ink"
          aria-pressed={item.topRank !== null}
          aria-label={`Top three: ${item.title}`}
          title={item.importance < 2 ? "Low-importance tasks can't be in the top three" : "One of the top three"}
          disabled={!canTop}
          onClick={onTop}
        >
          <Highlighter size={17} />
        </button>
      )}
      {committed && (
        <span
          className={`nums mt-px w-9 text-right ${done ? "font-semibold text-mark" : "text-soft"}`}
          title={done ? `Adds ${item.worth} to the score` : `Worth ${item.worth} if finished`}
        >
          {item.worth > 0 && !(gone && !done) ? `+${item.worth}` : ""}
        </span>
      )}
      <div className="-my-1.5"><Menu label={`More for "${item.title}"`} items={menu} /></div>
    </li>
  );
}

function Took({ estimate, actual, onSave }: { estimate: number; actual: number | null; onSave: (m: number | null) => void }) {
  return (
    <label className="inline-flex items-center gap-1">
      Took
      <input
        key={actual}
        className="w-11 rounded border border-line-strong bg-raised px-1 text-right text-ink pointer-coarse:min-h-9 pointer-coarse:w-14 pointer-coarse:text-base"
        inputMode="numeric"
        aria-label="Minutes it took"
        defaultValue={actual ?? ""}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={(e) => {
          const text = e.target.value.trim();
          const value = text ? Number(text) : null;
          if (value !== actual && !Number.isNaN(value)) onSave(value);
        }}
      />
      of {estimate} min
    </label>
  );
}

const PlusSmall = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M7 1.5v11M1.5 7h11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>
);

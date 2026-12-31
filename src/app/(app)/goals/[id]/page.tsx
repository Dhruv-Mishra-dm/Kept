import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Meter } from "@/components/bits";
import { duration, longDay, inlineDay, relativeDay } from "@/domain/dates";
import { getGoalDetail, goalOptions } from "@/server/goals";
import { getCtx } from "@/server/session";
import { GoalDialog } from "../goal-form";
import { GoalActions, LinkedTask, Milestones, NumberProgress } from "./goal-parts";

export const metadata: Metadata = { title: "Goal" };

export default async function GoalPage({ params }: PageProps<"/goals/[id]">) {
  const ctx = await getCtx();
  const { id } = await params;
  const [view, options] = await Promise.all([getGoalDetail(ctx, id), goalOptions(ctx)]);
  if (!view) notFound();
  const { goal, progress, current } = view;
  const facts = [
    goal.progressMode === "number" && `${current} of ${goal.targetValue} ${goal.unit}`.trim(),
    goal.dueDate && `due ${longDay(goal.dueDate)}`,
    view.doneTasks > 0 && `${view.doneTasks} ${view.doneTasks === 1 ? "task" : "tasks"} finished`,
    view.focusMin > 0 && `${duration(view.focusMin)} of focus`,
    view.lastTouched && `last worked on ${inlineDay(view.lastTouched, ctx.today)}`,
  ].filter(Boolean);

  return (
    <>
      <p className="mb-2 text-soft">
        <Link href="/goals" className="link">All goals</Link>
        {view.parent && <> / <Link href={`/goals/${view.parent.goal.id}`} className="link">{view.parent.goal.title}</Link></>}
      </p>
      <header className="mb-7">
        <div className="flex items-start justify-between gap-4">
          <h1 className="h1">{goal.title}</h1>
          <p className="text-2xl font-bold">{Math.round(progress * 100)}%</p>
        </div>
        {goal.why && <p className="mt-1 max-w-[70ch] whitespace-pre-line text-soft">{goal.why}</p>}
        <div className="my-3"><Meter value={progress} label="Progress" /></div>
        <p className="mb-4 text-soft">{facts.length ? `${facts.join(", ")}.` : "No work on it yet."}</p>
        <div className="flex flex-wrap gap-2">
          <GoalActions id={id} status={goal.status} />
          <GoalDialog label="Edit" title="Edit goal" goal={goal} parents={options.filter((o) => o.id !== id)} />
          {goal.status === "active" && <GoalDialog label="Add a smaller goal" title="New goal" parentId={id} parents={options} />}
        </div>
      </header>
      <div className="grid items-start gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        <div className="min-w-0 space-y-9">
          <section>
            <h2 className="h2 mb-1">Milestones</h2>
            <Milestones goalId={id} today={ctx.today} items={view.milestones.map((m) => ({ id: m.id, title: m.title, done: !!m.completedAt, dueDate: m.dueDate, tasks: m.tasks && { done: m.tasks.done, total: m.tasks.total } }))} />
          </section>
          <section>
            <h2 className="h2 mb-1">Tasks</h2>
            <ul>
              {view.linkedTasks.map((t) => (
                <li key={t.id} className="flex justify-between gap-4 border-b border-line py-1.5 last:border-0">
                  <Link href={`/tasks/${t.id}`} className={`min-w-0 truncate hover:underline ${t.status === "open" ? "" : "text-soft"}`}>{t.title}</Link>
                  <span className="whitespace-nowrap text-soft">{t.status === "done" ? "Done" : t.status === "open" ? (t.dueDate ? relativeDay(t.dueDate, ctx.today) : "Open") : "Archived"}</span>
                </li>
              ))}
            </ul>
            <LinkedTask goalId={id} milestones={view.milestones.filter((m) => !m.completedAt)} />
          </section>
        </div>
        <aside aria-label="Around this goal" className="space-y-7">
          {goal.progressMode === "number" && <NumberProgress goalId={id} unit={goal.unit} logs={view.logs} today={ctx.today} />}
          {view.children.length > 0 && (
            <section>
              <h2 className="h2 mb-1">Smaller goals</h2>
              <ul>{view.children.map((c) => <li key={c.goal.id} className="py-1.5"><span className="flex justify-between gap-3"><Link href={`/goals/${c.goal.id}`} className="min-w-0 truncate hover:underline">{c.goal.title}</Link><span>{Math.round(c.progress * 100)}%</span></span><span className="mt-1 block"><Meter value={c.progress} label={c.goal.title} /></span></li>)}</ul>
            </section>
          )}
          <section>
            <h2 className="h2 mb-1">Habits</h2>
            {view.linkedHabits.length ? (
              <ul>{view.linkedHabits.map((h) => <li key={h.id} className="py-0.5"><Link href={`/habits/${h.id}`} className="hover:underline">{h.title}</Link></li>)}</ul>
            ) : (
              <p className="text-soft">Link a habit from its settings and keeping it counts as work on this goal.</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

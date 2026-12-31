import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { duration, inlineDay, shortDay } from "@/domain/dates";
import { describeRule, nextOccurrence } from "@/domain/recurrence";
import { listCategories } from "@/server/account";
import { goalOptions, milestoneOptions } from "@/server/goals";
import { getCtx } from "@/server/session";
import { getTask, plannedToday } from "@/server/tasks";
import { TaskForm } from "./task-form";
import { Steps, TaskActions } from "./task-parts";

export const metadata: Metadata = { title: "Task" };
const OUTCOME = { open: "Not finished", done: "Done", moved: "Moved", dropped: "Dropped" } as const;
const STATUS = { open: "Open", done: "Done", missed: "Skipped", archived: "Archived" } as const;

export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const ctx = await getCtx();
  const { id } = await params;
  const [found, categories, goals, milestones, planned] = await Promise.all([
    getTask(ctx, id), listCategories(ctx), goalOptions(ctx), milestoneOptions(ctx), plannedToday(ctx),
  ]);
  if (!found) notFound();
  const { task, steps, tags, repeat, history, sessions, planned: days } = found;
  const focused = sessions.reduce((sum, s) => sum + s.minutes, 0);
  const next = repeat && nextOccurrence(repeat.rule, repeat.startDate, ctx.today);
  const facts = [
    STATUS[task.status],
    task.completedDay && `finished ${inlineDay(task.completedDay, ctx.today)}`,
    task.actualMin && `took ${duration(task.actualMin)}`,
    repeat && describeRule(repeat.rule).replace(/^./, (c) => c.toLowerCase()),
    next && `comes back ${inlineDay(next, ctx.today)}`,
    task.postponeCount > 0 && `moved ${task.postponeCount} ${task.postponeCount === 1 ? "time" : "times"}`,
  ].filter(Boolean);

  return (
    <>
      <p className="mb-2"><Link href="/tasks" className="link text-soft">All tasks</Link></p>
      <header className="mb-5">
        <h1 className="h1">{task.title}</h1>
        <p className="mt-0.5 mb-3 text-soft">{facts.join(", ")}</p>
        <TaskActions id={id} title={task.title} status={task.status} repeats={!!repeat} planned={planned.has(id)} />
      </header>
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18.5rem] lg:grid-rows-[auto_1fr] [&>form]:lg:row-span-2">
        <TaskForm
          key={`${id}-${task.status}`}
          today={ctx.today}
          weekStartsOn={ctx.settings.weekStartsOn}
          categories={categories}
          goals={goals}
          milestones={milestones}
          task={{ ...task, tags, rule: repeat?.rule ?? null }}
        />
        <div className="max-lg:order-first"><Steps taskId={id} steps={steps} /></div>
        <aside aria-label="History" className="space-y-7">
          {days.length > 0 && (
            <section>
              <h2 className="h2 mb-1">On the plan</h2>
              <ul>{days.map((d) => <Line key={d.day} left={shortDay(d.day, ctx.today)} right={OUTCOME[d.outcome]} />)}</ul>
            </section>
          )}
          {focused > 0 && (
            <section>
              <h2 className="h2 mb-1">Focus, {duration(focused)}</h2>
              <ul>{sessions.map((s) => <Line key={s.id} left={shortDay(s.day, ctx.today)} right={duration(s.minutes)} note={s.accomplished} />)}</ul>
            </section>
          )}
          {history.length > 1 && (
            <section>
              <h2 className="h2 mb-1">Every occurrence</h2>
              <ul>{history.map((h) => <Line key={h.id} left={shortDay(h.date!, ctx.today)} right={STATUS[h.status]} href={h.id === id ? undefined : `/tasks/${h.id}`} />)}</ul>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function Line({ left, right, note, href }: { left: string; right: string; note?: string; href?: string }) {
  return (
    <li className="py-0.5">
      <span className="flex justify-between gap-3">
        {href ? <Link href={href} className="hover:underline">{left}</Link> : <span>{left}</span>}
        <span className="text-soft">{right}</span>
      </span>
      {note && <span className="block text-[0.8125rem] text-soft">{note}</span>}
    </li>
  );
}

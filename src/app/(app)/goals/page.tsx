import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Meter, PageHead } from "@/components/bits";
import { Tabs } from "@/components/tabs";
import { daysBetween, relativeDay } from "@/domain/dates";
import { param } from "@/lib/params";
import { type GoalView, listGoals } from "@/server/goals";
import { getCtx } from "@/server/session";
import { GoalDialog } from "./goal-form";

export const metadata: Metadata = { title: "Goals" };
const HORIZONS = { long: "Long term", month: "This month", week: "This week" } as const;
const VIEWS = { active: "Active", done: "Reached", archived: "Archived" } as const;

export default async function GoalsPage({ searchParams }: PageProps<"/goals">) {
  const ctx = await getCtx();
  const asked = param(await searchParams, "view");
  const view = asked && asked in VIEWS ? (asked as keyof typeof VIEWS) : "active";
  const all = await listGoals(ctx);
  const shown = all.filter((g) => g.goal.status === view);
  const parents = all.filter((g) => g.goal.status === "active").map((g) => ({ id: g.goal.id, title: g.goal.title }));

  return (
    <>
      <PageHead title="Goals"><GoalDialog main label="New goal" title="New goal" parents={parents} /></PageHead>
      <Tabs label="Goal lists" active={view} tabs={Object.entries(VIEWS).map(([key, label]) => ({ key, label, href: `/goals?view=${key}`, count: all.filter((g) => g.goal.status === key).length }))} />
      {shown.length === 0 && (
        <div className="sheet">
          {view === "active" ? (
            <Empty title="No active goals">Add one, split it into milestones, then link tasks and habits to it. Work on a linked task counts towards the day&rsquo;s score.</Empty>
          ) : (
            <Empty title={view === "done" ? "None reached yet" : "Nothing archived"} />
          )}
        </div>
      )}
      {(Object.keys(HORIZONS) as (keyof typeof HORIZONS)[]).map((h) => {
        const goals = shown.filter((g) => g.goal.horizon === h);
        if (!goals.length) return null;
        return (
          <section key={h} className="mb-8">
            <h2 className="h2 mb-2">{HORIZONS[h]}</h2>
            <ul className="sheet divide-y divide-line">{goals.map((g) => <Row key={g.goal.id} view={g} today={ctx.today} parent={all.find((p) => p.goal.id === g.goal.parentId)?.goal.title} />)}</ul>
          </section>
        );
      })}
    </>
  );
}

function Row({ view, today, parent }: { view: GoalView; today: string; parent?: string }) {
  const { goal, progress, current, milestones, lastTouched } = view;
  const next = milestones.find((m) => !m.completedAt);
  const quiet = goal.status === "active" && lastTouched && daysBetween(lastTouched, today) >= 14;
  const facts = [
    parent && `Part of ${parent}`,
    goal.progressMode === "number" && `${current} of ${goal.targetValue} ${goal.unit}`.trim(),
    next && `Next: ${next.title}`,
    view.openTasks > 0 && `${view.openTasks} open ${view.openTasks === 1 ? "task" : "tasks"}`,
    quiet && `No work for ${daysBetween(lastTouched, today)} days`,
  ].filter(Boolean);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1.5 px-4 py-3 md:grid-cols-[minmax(0,1fr)_10rem_3rem_7rem]">
      <div className="min-w-0">
        <Link href={`/goals/${goal.id}`} className="font-medium hover:underline">{goal.title}</Link>
        <p className="truncate text-[0.8125rem] text-soft empty:hidden">{facts.join(", ")}</p>
      </div>
      <span className="max-md:order-3 max-md:col-span-2"><Meter value={progress} label={goal.title} /></span>
      <span className="text-right font-semibold">{Math.round(progress * 100)}%</span>
      <span className={`text-right text-[0.8125rem] max-md:hidden ${goal.dueDate && goal.dueDate < today && goal.status === "active" ? "text-clay" : "text-soft"}`}>{goal.dueDate ? relativeDay(goal.dueDate, today) : ""}</span>
    </li>
  );
}

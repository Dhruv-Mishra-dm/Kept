import type { Metadata } from "next";
import { Empty, PageHead } from "@/components/bits";
import { Filters } from "@/components/filters";
import { Tabs } from "@/components/tabs";
import { IMPORTANCE } from "@/domain/priority";
import { param } from "@/lib/params";
import { listCategories } from "@/server/account";
import { goalOptions } from "@/server/goals";
import { getCtx } from "@/server/session";
import { listTags, listTasks, plannedToday, type TaskFilter } from "@/server/tasks";
import { TaskRows } from "./task-rows";

export const metadata: Metadata = { title: "Tasks" };

const VIEWS = { open: "Open", later: "Later", done: "Done", archived: "Archived" } as const;
const EMPTY: Record<TaskFilter["view"], [string, string]> = {
  open: ["No open tasks", "Press Q to add one. It takes a date, a length and a priority in the same line."],
  later: ["Nothing is waiting", "Tasks with a start date in the future stay here until that day."],
  done: ["Nothing finished yet", "Finished tasks are kept here for good."],
  archived: ["Nothing archived", "Dropped tasks and skipped repeats end up here."],
};
const LIMIT = 200;

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const ctx = await getCtx();
  const params = await searchParams;
  const asked = param(params, "view");
  const view = asked && asked in VIEWS ? (asked as TaskFilter["view"]) : "open";
  const filter: TaskFilter = {
    view,
    category: param(params, "category"),
    goal: param(params, "goal"),
    tag: param(params, "tag"),
    importance: Number(param(params, "importance")) || undefined,
    q: param(params, "q"),
  };
  const [rows, planned, categories, goals, tags] = await Promise.all([
    listTasks(ctx, filter, LIMIT),
    plannedToday(ctx),
    listCategories(ctx),
    goalOptions(ctx),
    listTags(ctx),
  ]);
  const filtered = !!(filter.category || filter.goal || filter.tag || filter.importance || filter.q);
  const [title, text] = EMPTY[view];

  return (
    <>
      <PageHead title="Tasks" />
      <Tabs label="Task lists" active={view} tabs={Object.entries(VIEWS).map(([key, label]) => ({ key, label, href: `/tasks?view=${key}` }))} />
      <Filters
        search="Search titles"
        filters={[
          { name: "category", label: "Category", options: categories.map((c) => ({ value: c.id, label: c.name })) },
          { name: "importance", label: "Importance", options: IMPORTANCE.slice(1).map((label, i) => ({ value: String(i + 1), label })) },
          { name: "goal", label: "Goal", options: goals.map((g) => ({ value: g.id, label: g.title })) },
          { name: "tag", label: "Tag", options: tags.map((t) => ({ value: t, label: `#${t}` })) },
        ]}
      />
      <div className="sheet mt-4">
        {rows.length ? (
          <TaskRows
            today={ctx.today}
            view={view}
            rows={rows.map(({ task, category, goalTitle, rule, seriesEnded, steps, stepsDone }) => ({
              id: task.id,
              title: task.title,
              status: task.status,
              importance: task.importance,
              estimateMin: task.estimateMin,
              dueDate: task.dueDate,
              startDate: task.startDate,
              completedDay: task.completedDay,
              category: category && { name: category.name, color: category.color },
              goal: goalTitle,
              repeats: !!rule && !seriesEnded,
              steps,
              stepsDone,
              planned: planned.has(task.id),
            }))}
          />
        ) : filtered ? (
          <Empty title="No task matches">Try fewer filters.</Empty>
        ) : (
          <Empty title={title}>{text}</Empty>
        )}
      </div>
      {rows.length === LIMIT && <p className="mt-3 text-soft">Showing the first {LIMIT}. Use the filters to narrow it down.</p>}
    </>
  );
}

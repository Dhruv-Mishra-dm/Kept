import type { Metadata } from "next";
import { Meter, PageHead } from "@/components/bits";
import { addDays, duration, relativeDay } from "@/domain/dates";
import { param } from "@/lib/params";
import { getRunning, listDistractions, listSessions } from "@/server/focus";
import { getCtx } from "@/server/session";
import { getTask, listTasks, plannedToday } from "@/server/tasks";
import { Distractions, FocusTimer, ManualLog, RemoveSession } from "./focus-timer";

export const metadata: Metadata = { title: "Focus" };

export default async function FocusPage({ searchParams }: PageProps<"/focus">) {
  const ctx = await getCtx();
  const [running, sessions, distractions, open, planned] = await Promise.all([
    getRunning(ctx), listSessions(ctx), listDistractions(ctx, 100), listTasks(ctx, { view: "open" }), plannedToday(ctx),
  ]);
  const current = running?.taskId ? await getTask(ctx, running.taskId) : null;
  const tasks = open.map((r) => ({ id: r.task.id, title: r.task.title, today: planned.has(r.task.id) }));
  const asked = param(await searchParams, "task");
  const today = sessions.filter((s) => s.session.day === ctx.today);
  const minutes = today.reduce((sum, s) => sum + s.session.minutes, 0);
  const target = ctx.settings.focusTargetMin;
  const yesterday = addDays(ctx.today, -1);

  return (
    <>
      <PageHead title="Focus" />
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        <div className="min-w-0 space-y-6">
          <FocusTimer
            running={running ? { startedAt: running.startedAt.getTime(), pausedMs: running.pausedMs, pausedAt: running.pausedAt?.getTime() ?? null, plannedMin: running.plannedMin } : null}
            taskTitle={current?.task.title ?? null}
            tasks={tasks}
            initialTask={tasks.some((t) => t.id === asked) ? asked! : (tasks.find((t) => t.today)?.id ?? "")}
            lengths={{ focus: ctx.settings.focusMin }}
            breaks={{ short: ctx.settings.shortBreakMin, long: ctx.settings.longBreakMin }}
            doneToday={today.filter((s) => !s.session.manual).length}
          />
          <ManualLog tasks={tasks} today={ctx.today} yesterday={yesterday} />
        </div>
        <aside aria-label="Today so far" className="space-y-7">
          <section>
            <h2 className="h2 mb-1">Today</h2>
            <p className="mb-2"><b className="font-semibold">{duration(minutes)}</b>{target > 0 && <span className="text-soft"> of {duration(target)}</span>}</p>
            {target > 0 && <Meter value={Math.min(1, minutes / target)} label="Focus target" />}
            {target > 0 && minutes >= target && <p className="mt-2 text-soft">Target reached. More won&rsquo;t raise the score, so rest counts too.</p>}
          </section>
          <Distractions items={distractions.filter((d) => d.day === ctx.today)} labels={[...new Set(distractions.map((d) => d.label))].slice(0, 8)} />
        </aside>
      </div>
      <section className="mt-9">
        <h2 className="h2 mb-1">Sessions</h2>
        {sessions.length ? (
          <ul className="max-w-3xl">
            {sessions.map(({ session: s, taskTitle }) => (
              <li key={s.id} className="flex items-start gap-4 border-b border-line py-2 last:border-0">
                <span className="w-20 shrink-0 text-soft">{relativeDay(s.day, ctx.today)}</span>
                <span className="min-w-0 flex-1">{taskTitle ?? "No task"}{s.accomplished && <span className="block text-soft">{s.accomplished}</span>}</span>
                <span className="whitespace-nowrap">{duration(s.minutes)}</span>
                <span className="-my-1.5 w-8.5">{s.day >= yesterday && <RemoveSession id={s.id} label={`Remove ${duration(s.minutes)} on ${taskTitle ?? "no task"}`} />}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft">Your finished sessions are listed here.</p>
        )}
      </section>
    </>
  );
}

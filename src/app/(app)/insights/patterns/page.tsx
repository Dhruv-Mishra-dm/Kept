import type { Metadata } from "next";
import Link from "next/link";
import { Rows } from "@/components/rows";
import { clock, duration, shortDay } from "@/domain/dates";
import { getPatterns, getTypicalMinutes } from "@/server/insights";
import { getCtx } from "@/server/session";
import { listTasks } from "@/server/tasks";
import { InsightsNav } from "../nav";

export const metadata: Metadata = { title: "Patterns" };

export default async function PatternsPage() {
  const ctx = await getCtx();
  const [p, typical, open] = await Promise.all([getPatterns(ctx), getTypicalMinutes(ctx), listTasks(ctx, { view: "open" })]);
  const demanding = open.filter((r) => r.task.energy === 3).slice(0, 4);
  const light = open.filter((r) => r.task.energy === 1).slice(0, 4);

  return (
    <>
      <InsightsNav active="patterns" />
      <p className="mb-7 max-w-[65ch] text-soft">Worked out from your last 90 days. Each one waits until there is enough to go on, and says how much that is.</p>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <section>
          <h2 className="h2">What a usual day holds</h2>
          {typical === null ? (
            <Waiting>Needs five planned days with estimates or times.</Waiting>
          ) : (
            <p className="mt-1">You finish about <b className="font-semibold">{duration(typical)}</b> of planned work a day. Planning compares each new plan with this.</p>
          )}
        </section>

        <section>
          <h2 className="h2">When you focus best</h2>
          {p.window ? (
            <p className="mt-1">
              <b className="font-semibold">{clock(p.window.fromHour * 60)} to {clock(p.window.toHour * 60)}</b> holds {Math.round(p.window.share * 100)}% of your timed focus, from {p.window.n} sessions. Put the hardest task there.
            </p>
          ) : (
            <Waiting>Needs eight timed focus sessions. You have {p.sessions}.</Waiting>
          )}
          {(demanding.length > 0 || light.length > 0) && (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <TaskList title="For your best hours" tasks={demanding} />
              <TaskList title="For when you're tired" tasks={light} />
            </div>
          )}
        </section>

        <section>
          <h2 className="h2 mb-1">How your estimates hold up</h2>
          {p.bias.length ? (
            <ul className="space-y-1.5">
              {p.bias.map((b) => (
                <li key={b.category}>
                  <b className="font-semibold">{b.category}</b>{" "}
                  {b.ratio >= 1.1 ? `takes ${b.ratio}× your estimate. A 60-minute guess is nearer ${duration(b.ratio * 60)}.` : b.ratio <= 0.9 ? `takes ${b.ratio}× your estimate, so you can plan it tighter.` : "matches your estimates well."}{" "}
                  <span className="text-soft">From {b.n} tasks.</span>
                </li>
              ))}
            </ul>
          ) : (
            <Waiting>Needs three finished tasks in a category with both an estimate and a time.</Waiting>
          )}
        </section>

        <section>
          <h2 className="h2 mb-1">What keeps getting postponed</h2>
          {p.postponed.length ? (
            <>
              <ul>
                {p.postponed.map((t) => (
                  <li key={t.id} className="flex justify-between gap-4 py-1">
                    <Link href={`/tasks/${t.id}`} className="min-w-0 truncate hover:underline">{t.title}</Link>
                    <span className="whitespace-nowrap text-soft">moved {t.count} times</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-soft">Moving a task three times usually means it is too big, unclear, or not yours to do. Shrink the first step, or drop it.</p>
            </>
          ) : (
            <p className="text-soft">Nothing has been moved more than once.</p>
          )}
          {p.debt.count > 0 && (
            <p className="mt-3">
              Carried over right now: <b className="font-semibold">{p.debt.count} {p.debt.count === 1 ? "task" : "tasks"}</b>
              {p.debt.minutes > 0 && <>, about {duration(p.debt.minutes)}</>}
              {p.debt.oldest && <>, the oldest from {shortDay(p.debt.oldest, ctx.today)}</>}.
            </p>
          )}
        </section>

        {p.postponedByCategory.length > 0 && (
          <section>
            <h2 className="h2 mb-1">Where postponing happens</h2>
            <Rows rows={p.postponedByCategory.map((c) => ({ key: c.category, label: c.category, share: c.moves / p.postponedByCategory[0].moves, value: `${c.moves} ${c.moves === 1 ? "move" : "moves"}` }))} />
          </section>
        )}
      </div>
    </>
  );
}

const Waiting = ({ children }: { children: React.ReactNode }) => <p className="mt-1 text-soft">{children}</p>;

function TaskList({ title, tasks }: { title: string; tasks: { task: { id: string; title: string } }[] }) {
  if (!tasks.length) return null;
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <ul>{tasks.map(({ task }) => <li key={task.id} className="truncate py-0.5"><Link href={`/tasks/${task.id}`} className="hover:underline">{task.title}</Link></li>)}</ul>
    </div>
  );
}

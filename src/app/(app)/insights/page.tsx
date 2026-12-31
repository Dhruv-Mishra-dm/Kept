import type { Metadata } from "next";
import { type Bar, Bars } from "@/components/chart";
import { Filters } from "@/components/filters";
import { Facts, Rows } from "@/components/rows";
import { addDays, duration, range, shortDay, startOfWeek } from "@/domain/dates";
import { IMPORTANCE } from "@/domain/priority";
import { param } from "@/lib/params";
import { listCategories } from "@/server/account";
import { goalOptions } from "@/server/goals";
import { activeHabits } from "@/server/habits";
import { average, getAnalytics, getKeptRate } from "@/server/insights";
import { getCtx } from "@/server/session";
import { InsightsNav } from "./nav";

export const metadata: Metadata = { title: "Insights" };
const RANGES = { "7": "7 days", "30": "30 days", "90": "90 days", "365": "A year" } as const;
const percent = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  const ctx = await getCtx();
  const params = await searchParams;
  const asked = param(params, "range");
  const length = asked && asked in RANGES ? Number(asked) : 30;
  const from = addDays(ctx.today, 1 - length);
  const filters = {
    from,
    to: ctx.today,
    category: param(params, "category"),
    importance: Number(param(params, "importance")) || undefined,
    goal: param(params, "goal"),
    habit: param(params, "habit"),
  };
  const [data, kept, categories, goals, habits] = await Promise.all([
    getAnalytics(ctx, filters), getKeptRate(ctx), listCategories(ctx), goalOptions(ctx), activeHabits(ctx),
  ]);

  // A year of days would be hairlines, so long ranges are drawn by week.
  const weekly = length > 92;
  const days = range(from, ctx.today);
  const slots = weekly
    ? [...Map.groupBy(days, (d) => startOfWeek(d, ctx.settings.weekStartsOn))].map(([start, all]) => ({ key: start, label: `Week of ${shortDay(start)}`, days: new Set(all) }))
    : days.map((d) => ({ key: d, label: shortDay(d), days: new Set([d]) }));
  const bars = (make: (slot: (typeof slots)[number]) => Omit<Bar, "key" | "label">): Bar[] =>
    slots.map((s) => ({ key: s.key, label: s.label, ...make(s) }));
  const within = <T extends { day: string }>(rows: T[], slot: { days: Set<string> }) => rows.filter((r) => slot.days.has(r.day));

  const deadlines = data.deadlines.met + data.deadlines.missed;
  const most = Math.max(...data.categories.map((c) => c.minutes || 0), 1);
  const mostCount = Math.max(...data.categories.map((c) => c.count), 1);
  const timed = data.categories.some((c) => c.minutes > 0);
  const credits = data.habits.flatMap((h) => h.credits);

  return (
    <>
      <InsightsNav active="overview" />
      <Filters
        filters={[
          { name: "range", label: "Range", fallback: "30", options: Object.entries(RANGES).map(([value, label]) => ({ value, label })) },
          { name: "category", label: "Category", options: categories.map((c) => ({ value: c.id, label: c.name })) },
          { name: "importance", label: "Importance", options: IMPORTANCE.slice(1).map((label, i) => ({ value: String(i + 1), label })) },
          { name: "goal", label: "Goal", options: goals.map((g) => ({ value: g.id, label: g.title })) },
          { name: "habit", label: "Habit", options: habits.map((h) => ({ value: h.id, label: h.title })) },
        ]}
      />
      <p className="mt-2 mb-6 text-soft">
        {shortDay(from, ctx.today)} to today.
        {data.taskFiltered && " The daily score covers the whole day, so it is hidden while tasks are filtered."}
      </p>

      <Facts
        items={[
          ...(data.taskFiltered ? [] : [{ label: "Average score", value: data.average ?? "–", note: `${data.scoredDays} ${data.scoredDays === 1 ? "day" : "days"} with a plan` }]),
          { label: "Planned tasks done", value: percent(data.done, data.planned), note: `${data.done} of ${data.planned}` },
          { label: "Focus", value: duration(data.focusMin), note: `${duration(data.focusMin / length)} a day` },
          { label: "Deadlines met", value: percent(data.deadlines.met, deadlines), note: `${data.deadlines.met} of ${deadlines}` },
          { label: "Promises kept", value: kept.value === null ? "–" : `${kept.value}%`, note: kept.value === null ? `needs ${kept.daysLeft} more days` : "last 30 days" },
        ]}
      />

      <div className="mt-9 grid gap-x-12 gap-y-10 lg:grid-cols-2">
        {!data.taskFiltered && (
          <div className="lg:col-span-2">
            <Bars
              title={weekly ? "Average score by week" : "Daily score"}
              mark
              max={100}
              empty="Plan a day and finish something on it. The score shows up here the next morning."
              data={bars((s) => {
                const rows = within(data.scores, s).filter((r) => r.kind === "scored" && r.score !== null);
                const rest = within(data.scores, s).some((r) => r.kind === "rest");
                return {
                  value: average(rows.map((r) => r.score!)),
                  note: weekly ? undefined : (rows[0]?.result.band ?? (rest ? "rest day" : undefined)),
                  href: !weekly && within(data.scores, s).length ? `/insights/day/${s.key}` : undefined,
                };
              })}
            />
          </div>
        )}
        <Bars
          title="Planned tasks"
          legend={["Done", "Planned"]}
          empty="No planned tasks in this range."
          data={bars((s) => {
            const rows = within(data.plan, s);
            return rows.length ? { value: sum(rows.map((r) => r.done)), of: sum(rows.map((r) => r.planned)) } : { value: null };
          })}
        />
        <Bars
          title="Focus, in hours"
          unit="h"
          empty="No focus time in this range."
          data={bars((s) => {
            const rows = within(data.focus, s);
            return { value: rows.length ? sum(rows.map((r) => r.minutes)) / 60 : null };
          })}
        />
        <section>
          <h2 className="h2 mb-1">{timed ? "Where the time went" : "What got done"}</h2>
          {data.categories.length ? (
            <Rows
              rows={data.categories.map((c) => ({
                key: c.category,
                label: c.category,
                share: timed ? c.minutes / most : c.count / mostCount,
                value: `${c.count} ${c.count === 1 ? "task" : "tasks"}${timed ? `, ${duration(c.minutes)}` : ""}`,
              }))}
            />
          ) : (
            <p className="text-soft">Nothing finished in this range.</p>
          )}
        </section>
        <section>
          <h2 className="h2 mb-1">Habits</h2>
          {data.habits.length ? (
            <Rows
              rows={data.habits.map((h) => ({
                key: h.id, label: h.title, share: h.kept / h.due, value: `${percent(h.kept, h.due)} of ${h.due}`, href: `/habits/${h.id}`,
              }))}
            />
          ) : (
            <p className="text-soft">No habits were due in this range.</p>
          )}
        </section>
        {credits.length > 0 && (
          <Bars
            title="Habits kept, in percent"
            unit="%"
            max={100}
            empty="No habits were due in this range."
            data={bars((s) => {
              const rows = within(credits, s);
              return { value: rows.length ? (sum(rows.map((r) => r.credit)) / rows.length) * 100 : null };
            })}
          />
        )}
        {data.wasted.length > 0 && (
          <section>
            <h2 className="h2 mb-1">Distractions</h2>
            <Rows
              rows={data.wasted.map((d) => ({
                key: d.label, label: d.label, share: d.count / data.wasted[0].count, value: `${d.count} times${d.minutes ? `, ${duration(d.minutes)}` : ""}`,
              }))}
            />
          </section>
        )}
      </div>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Bars } from "@/components/chart";
import { addDays, duration, isDay, longDay, shortDay, startOfWeek, WEEKDAYS, weekday } from "@/domain/dates";
import { param } from "@/lib/params";
import { getWeek } from "@/server/insights";
import { getCtx } from "@/server/session";
import { InsightsNav } from "../nav";
import { WeekNote } from "./week-note";

export const metadata: Metadata = { title: "Weekly review" };

export default async function WeekPage({ searchParams }: PageProps<"/insights/week">) {
  const ctx = await getCtx();
  const thisWeek = startOfWeek(ctx.today, ctx.settings.weekStartsOn);
  const asked = param(await searchParams, "start");
  const start = asked && isDay(asked) && asked <= ctx.today ? startOfWeek(asked, ctx.settings.weekStartsOn) : thisWeek;
  const w = await getWeek(ctx, start);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const rate = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
  const habit = (x: typeof w.now) => {
    const due = x.habits.reduce((s, h) => s + h.due, 0);
    return rate(x.habits.reduce((s, h) => s + h.kept, 0), due);
  };
  const tops = (t: typeof w.tops) => (t.made ? `${t.kept} of ${t.made}` : "–");
  const compare: [string, string, string][] = [
    ["Average score", String(w.now.average ?? "–"), String(w.before.average ?? "–")],
    ["Top-three tasks done", tops(w.tops), tops(w.topsBefore)],
    ["Planned tasks done", rate(w.now.done, w.now.planned), rate(w.before.done, w.before.planned)],
    ["Habits kept", habit(w.now), habit(w.before)],
    ["Focus", duration(w.now.focusMin), duration(w.before.focusMin)],
    ["Deadlines missed", String(w.now.deadlines.missed), String(w.before.deadlines.missed)],
  ];
  const changes = [
    ...w.improved.slice(0, 3).map((c) => `${c.title}: ${c.now} times, up from ${c.before}.`),
    ...w.slipped.slice(0, 3).map((c) => `${c.title}: ${c.now} times, down from ${c.before}.`),
  ];

  return (
    <>
      <InsightsNav active="week" />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{shortDay(start)} to {shortDay(w.end)}{!w.ended && ", so far"}</h2>
        <nav aria-label="Week" className="flex gap-1.5">
          <Link className="btn" href={`/insights/week?start=${addDays(start, -7)}`}>Week before</Link>
          {start < thisWeek && <Link className="btn" href={`/insights/week?start=${addDays(start, 7)}`}>Week after</Link>}
        </nav>
      </div>
      <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-2">
        <Bars
          title="Daily score"
          mark
          max={100}
          empty="No scored days this week."
          data={days.map((d) => {
            const row = w.now.scores.find((s) => s.day === d);
            return { key: d, label: `${WEEKDAYS[weekday(d)]} ${shortDay(d)}`, value: row?.score ?? null, note: row?.kind === "rest" ? "rest day" : (row?.result.band ?? undefined), href: row ? `/insights/day/${d}` : undefined };
          })}
        />
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-line text-[0.8125rem] text-soft">
              <th className="py-1.5 font-normal"><span className="sr-only">Measure</span></th>
              <th className="py-1.5 text-right font-normal">This week</th>
              <th className="py-1.5 text-right font-normal">{w.ended ? "Week before" : "Same days last week"}</th>
            </tr>
          </thead>
          <tbody>
            {compare.map(([k, a, b]) => (
              <tr key={k} className="border-b border-line last:border-0"><th scope="row" className="py-2 font-normal">{k}</th><td className="py-2 text-right font-semibold">{a}</td><td className="py-2 text-right text-soft">{b}</td></tr>
            ))}
          </tbody>
        </table>
        <section>
          <h2 className="h2 mb-1">What stands out</h2>
          <ul className="space-y-1.5">
            {w.best && <li>Best day: <Link className="link" href={`/insights/day/${w.best.day}`}>{longDay(w.best.day)}</Link>, {w.best.score}.</li>}
            {w.worst && w.worst.day !== w.best?.day && <li>Hardest day: <Link className="link" href={`/insights/day/${w.worst.day}`}>{longDay(w.worst.day)}</Link>, {w.worst.score}.</li>}
            {changes.map((c) => <li key={c}>{c}</li>)}
            {w.neglected.length > 0 && <li>No work for two weeks on: {w.neglected.join(", ")}.</li>}
            {w.postponed.length > 0 && <li>Moved more than once: {w.postponed.join(", ")}.</li>}
            {!w.best && !changes.length && !w.neglected.length && !w.postponed.length && <li className="text-soft">Not enough recorded yet to say.</li>}
          </ul>
        </section>
        <section>
          <h2 className="h2 mb-1">{w.ended ? "For the week after" : "For the days left"}</h2>
          {w.advice.length ? (
            <ul className="space-y-1.5">{w.advice.map((a) => <li key={a}>{a}</li>)}</ul>
          ) : (
            <p className="text-soft">Suggestions need at least one scored day.</p>
          )}
        </section>
        <div className="lg:col-span-2"><WeekNote key={start} weekStart={start} reflection={w.note?.reflection ?? ""} nextFocus={w.note?.nextFocus ?? ""} /></div>
      </div>
    </>
  );
}

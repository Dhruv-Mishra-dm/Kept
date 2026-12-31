import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHead } from "@/components/bits";
import { Filters } from "@/components/filters";
import { addDays, lastOfMonth, longDay, MONTHS, range, shortDay, WEEKDAYS, weekday } from "@/domain/dates";
import { param } from "@/lib/params";
import { daysIn, listJournal, listMetrics } from "@/server/journal";
import { scoresBetween } from "@/server/score";
import { getCtx } from "@/server/session";
import { MetricCell } from "./metric-cell";

export const metadata: Metadata = { title: "Journal" };

export default async function JournalPage({ searchParams }: PageProps<"/journal">) {
  const ctx = await getCtx();
  const params = await searchParams;
  const q = param(params, "q");
  if (q) return <Results q={q} found={await listJournal(ctx, q)} today={ctx.today} />;

  const thisMonth = ctx.today.slice(0, 7);
  const asked = param(params, "month");
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= thisMonth ? asked : thisMonth;
  const first = `${month}-01`;
  const last = `${month}-${String(lastOfMonth(first)).padStart(2, "0")}`;
  const end = last < ctx.today ? last : ctx.today;
  const [rows, metrics, scores] = await Promise.all([daysIn(ctx, first, end), listMetrics(ctx, first), scoresBetween(ctx, first, end)]);
  const name = (m: string) => MONTHS[Number(m.slice(5)) - 1];
  const previous = addDays(first, -1).slice(0, 7);
  const next = addDays(last, 1).slice(0, 7);

  return (
    <>
      <PageHead title="Journal"><Filters filters={[]} search="Search your words" /></PageHead>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="h2">{name(month)} {month.slice(0, 4)}</h2>
        <nav aria-label="Month" className="flex gap-1.5">
          <Link className="btn" href={`/journal?month=${previous}`}>{name(previous)}</Link>
          {next <= thisMonth && <Link className="btn" href={`/journal?month=${next}`}>{name(next)}</Link>}
        </nav>
      </div>
      <div className="sheet overflow-x-auto" tabIndex={0} role="region" aria-label="Days this month">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-line text-[0.8125rem] text-soft [&>th]:py-2 [&>th]:font-normal">
              <th className="pl-4">Day</th>
              <th className="px-3 text-right">Score</th>
              {metrics.map(({ metric }) => <th key={metric.id} className="px-2 text-right whitespace-nowrap">{metric.name}{metric.unit && ` (${metric.unit})`}</th>)}
              <th className="px-3 text-right">Mood</th>
              <th className="w-full min-w-56 pr-4 pl-3">Moment</th>
            </tr>
          </thead>
          <tbody>
            {range(first, end).reverse().map((day) => {
              const row = rows.find((r) => r.day === day);
              const score = scores.find((s) => s.day === day);
              return (
                <tr key={day} className="border-b border-line last:border-0">
                  <th scope="row" className="py-1.5 pl-4 font-normal whitespace-nowrap">
                    <Link href={`/insights/day/${day}`} className="hover:underline"><span className="text-soft">{WEEKDAYS[weekday(day)]}</span> {Number(day.slice(8))}</Link>
                  </th>
                  <td className="nums px-3 text-right font-semibold text-mark">{score?.score ?? <span className="font-normal text-soft">{score?.kind === "rest" ? "Rest" : "–"}</span>}</td>
                  {metrics.map(({ metric, logs }) => (
                    <td key={metric.id} className="px-2 text-right"><MetricCell metricId={metric.id} day={day} label={`${metric.name}, ${shortDay(day)}`} value={logs.find((l) => l.day === day)?.value ?? null} /></td>
                  ))}
                  <td className="px-3 text-right">{row?.mood ?? <span className="text-soft">–</span>}</td>
                  <td className="pr-4 pl-3">{row?.moment || row?.wentWell || (day >= addDays(ctx.today, -1) ? <Link className="link text-soft" href={day === ctx.today ? "/today" : `/today?day=${day}`}>Write about it</Link> : "")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[0.8125rem] text-soft">Numbers can be typed straight into the table, for any day. Choose what to track in <Link className="link" href="/settings#numbers">Settings</Link>.</p>
    </>
  );
}

function Results({ q, found, today }: { q: string; found: Awaited<ReturnType<typeof listJournal>>; today: string }) {
  return (
    <>
      <PageHead title="Journal"><Filters filters={[]} search="Search your words" /></PageHead>
      <h2 className="h2 mb-2">{found.length} {found.length === 1 ? "day mentions" : "days mention"} &ldquo;{q}&rdquo;</h2>
      {found.length ? (
        <ul className="max-w-3xl">
          {found.map((d) => (
            <li key={d.day} className="border-b border-line py-3 last:border-0">
              <Link href={`/insights/day/${d.day}`} className="font-semibold hover:underline">{longDay(d.day)}{d.day.slice(0, 4) !== today.slice(0, 4) && ` ${d.day.slice(0, 4)}`}</Link>
              {[d.moment, d.wentWell, d.gotInWay, d.lesson].filter(Boolean).map((t, i) => <p key={i} className="max-w-[70ch] whitespace-pre-line">{t}</p>)}
            </li>
          ))}
        </ul>
      ) : (
        <div className="sheet"><Empty title="Nothing found">Try a shorter word.</Empty></div>
      )}
    </>
  );
}

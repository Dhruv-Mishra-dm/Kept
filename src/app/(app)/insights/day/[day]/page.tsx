import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScoreStrip } from "@/components/score";
import { addDays, duration, isDay, longDay } from "@/domain/dates";
import { PART_LABELS, topThree } from "@/domain/scoring";
import { getDay } from "@/server/journal";
import { liveScore, storedScore } from "@/server/score";
import { getCtx } from "@/server/session";

export const metadata: Metadata = { title: "A day's marks" };

export default async function ReceiptPage({ params }: PageProps<"/insights/day/[day]">) {
  const ctx = await getCtx();
  const { day } = await params;
  if (!isDay(day) || day > ctx.today) notFound();
  const [stored, review] = await Promise.all([storedScore(ctx, day), getDay(ctx, day)]);
  const live = !stored && day === ctx.today ? await liveScore(ctx, day) : null;
  const { inputs, result } = stored ?? live ?? {};
  const top = new Set(inputs ? topThree(inputs.plan).map((p) => p.id) : []);
  const editable = day >= addDays(ctx.today, -1);
  const words = review ? ([["Moment", review.moment], ["Went well", review.wentWell], ["Got in the way", review.gotInWay], ["Next time", review.lesson]] as const).filter(([, t]) => t) : [];

  return (
    <div className="max-w-3xl">
      <nav className="mb-2 flex justify-between gap-4 text-soft" aria-label="Days">
        <Link className="link" href={`/insights/day/${addDays(day, -1)}`}>Day before</Link>
        {day < ctx.today && <Link className="link" href={`/insights/day/${addDays(day, 1)}`}>Day after</Link>}
      </nav>
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="h1">{longDay(day)} {day.slice(0, 4)}</h1>
          <p className="mt-0.5 text-soft">
            {!result ? "Nothing was recorded on this day." : result.kind === "rest" ? "A rest day, left out of every average." : result.kind === "partial" ? "No plan that day, so it is shown but left out of averages." : !stored ? "Still running." : editable ? "Stored, and still open for corrections." : "Stored and final."}
            {editable && <> <Link className="link" href={day === ctx.today ? "/today" : `/today?day=${day}`}>Correct it</Link></>}
          </p>
        </div>
        {result && result.score !== null && (
          <div className="text-right">
            <p className="text-4xl leading-none font-bold tracking-tight text-mark">{result.score}</p>
            <p className="mt-1 text-[0.8125rem] text-soft">{result.band ?? "No plan"}</p>
          </div>
        )}
      </header>

      {result && inputs && result.kind !== "rest" && (
        <>
          <div className="mt-4"><ScoreStrip parts={result.parts} compact /></div>
          <table className="mt-6 w-full text-left">
            <caption className="h2 mb-1 text-left">How it adds up</caption>
            <thead><tr className="border-b border-line text-[0.8125rem] text-soft"><th className="py-1.5 font-normal">Part</th><th className="py-1.5 text-right font-normal">Achieved</th><th className="py-1.5 text-right font-normal">Marks</th></tr></thead>
            <tbody>
              {result.parts.map((p) => (
                <tr key={p.key} className="border-b border-line">
                  <th scope="row" className="py-2 font-normal">{PART_LABELS[p.key]}</th>
                  <td className="py-2 text-right text-soft">{p.value === null ? "Didn't apply" : `${Math.round(p.value * 100)}%`}</td>
                  <td className="py-2 pl-4 text-right whitespace-nowrap">{p.available ? <><b className="font-semibold text-mark">{p.points.toFixed(1)}</b><span className="text-soft"> of {p.available.toFixed(1)}</span></> : <span className="text-soft">–</span>}</td>
                </tr>
              ))}
              <tr className="border-b border-line"><th scope="row" className="py-2 font-semibold">Added up</th><td /><td className="py-2 text-right font-semibold">{result.base?.toFixed(1)}</td></tr>
              <tr><th scope="row" className="py-2 font-normal">Highest the day could be</th><td className="py-2 text-right text-soft">set by the top three</td><td className="py-2 text-right">{Number(result.ceiling.toFixed(1))}</td></tr>
            </tbody>
          </table>

          {inputs.plan.length > 0 && (
            <section className="mt-8">
              <h2 className="h2 mb-1">The plan</h2>
              <ul>
                {[...inputs.plan].sort((a, b) => Number(top.has(b.id)) - Number(top.has(a.id)) || b.importance - a.importance).map((p) => (
                  <li key={p.id} className="flex justify-between gap-4 border-b border-line py-1.5 last:border-0">
                    <span className={p.done ? "" : "text-soft"}><span className={top.has(p.id) ? "hl font-semibold text-ink" : ""}>{p.title}</span>{p.late && " (added later)"}</span>
                    <span className="whitespace-nowrap text-soft">{p.done ? "Done" : "Not done"}{p.done && p.estimateMin && p.actualMin ? `, ${duration(p.actualMin)} against ${duration(p.estimateMin)}` : ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {inputs.habits.length > 0 && (
            <section className="mt-8">
              <h2 className="h2 mb-1">Habits due</h2>
              <ul>{inputs.habits.map((h) => <li key={h.id} className="flex justify-between gap-4 border-b border-line py-1.5 last:border-0"><span>{h.title}</span><span className="text-soft">{h.credit === 1 ? "Kept" : h.credit ? `${Math.round(h.credit * 100)}%` : "Not kept"}</span></li>)}</ul>
            </section>
          )}
          {stored && <p className="mt-6 text-[0.8125rem] text-soft">Rules version {stored.algorithm}{stored.revision > 1 && `, corrected ${stored.revision - 1} ${stored.revision === 2 ? "time" : "times"}`}.</p>}
        </>
      )}
      {words.length > 0 && (
        <section className="mt-8">
          <h2 className="h2 mb-1">What you wrote</h2>
          <dl className="space-y-3">{words.map(([k, t]) => <div key={k}><dt className="text-[0.8125rem] text-soft">{k}</dt><dd className="max-w-[70ch] whitespace-pre-line">{t}</dd></div>)}</dl>
        </section>
      )}
    </div>
  );
}

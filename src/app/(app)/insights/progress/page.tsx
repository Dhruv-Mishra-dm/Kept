import { Check } from "lucide-react";
import type { Metadata } from "next";
import { duration, shortDay } from "@/domain/dates";
import { CLOSE_XP, GOAL_XP, LOW_TASKS_PER_DAY, MILESTONE_XP, TASK_XP_PER_DAY, WEEK_XP } from "@/domain/xp";
import { ACHIEVEMENTS, listAchievements } from "@/server/achievements";
import { getRecords } from "@/server/insights";
import { getCtx } from "@/server/session";
import { getLevel, recentXp } from "@/server/xp";
import { InsightsNav } from "../nav";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage() {
  const ctx = await getCtx();
  const [level, recent, have, records] = await Promise.all([getLevel(ctx), recentXp(ctx), listAchievements(ctx), getRecords(ctx)]);
  const earned = new Map(have.map((a) => [a.key, a.day]));
  const bests: [string, string][] = [
    ...(records.best ? [["Best day", `${records.best.score} on ${shortDay(records.best.day, ctx.today)}`] as [string, string]] : []),
    ...(records.week ? [["Best week", `${records.week.average} on average, from ${shortDay(records.week.week, ctx.today)}`] as [string, string]] : []),
    ...(records.streak ? [["Longest habit streak", `${records.streak.length} ${records.streak.unit}s, ${records.streak.title}`] as [string, string]] : []),
    ...(records.focus ? [["Most focus in a day", `${duration(records.focus.minutes)} on ${shortDay(records.focus.day, ctx.today)}`] as [string, string]] : []),
    ...(records.tasks ? [["Most tasks that mattered in a day", `${records.tasks.count} on ${shortDay(records.tasks.day, ctx.today)}`] as [string, string]] : []),
  ];

  return (
    <>
      <InsightsNav active="progress" />
      <section className="mb-9 max-w-xl">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight">Level {level.level}</h2>
          <p className="text-soft">{level.span - level.into} XP to level {level.level + 1}</p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-sunk" role="img" aria-label={`${level.into} of ${level.span} XP towards the next level`}>
          <div className="h-full rounded-full bg-mark-fill" style={{ width: `${(level.into / level.span) * 100}%` }} />
        </div>
        <p className="mt-2 text-soft">{level.total.toLocaleString("en")} XP in all. Points never expire, and a bad day never takes any away.</p>
      </section>

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <section>
          <h2 className="h2 mb-1">Achievements, {earned.size} of {ACHIEVEMENTS.length}</h2>
          <ul>
            {ACHIEVEMENTS.map((a) => {
              const day = earned.get(a.key);
              return (
                <li key={a.key} className="flex gap-3 border-b border-line py-2 last:border-0">
                  <span aria-hidden className={`mt-0.5 grid size-5 shrink-0 place-content-center rounded-full ${day ? "bg-mark text-raised" : "border border-line-strong"}`}>{day && <Check size={13} strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1"><b className="font-semibold">{a.title}</b><span className="block text-soft">{a.text}</span></span>
                  <span className="whitespace-nowrap text-soft">{day ? shortDay(day, ctx.today) : <span className="sr-only">Not yet</span>}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <div className="space-y-9">
          <section>
            <h2 className="h2 mb-1">Personal records</h2>
            {bests.length ? (
              <dl>{bests.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1"><dt className="text-soft">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
            ) : (
              <p className="text-soft">Your first finished day sets the first one.</p>
            )}
          </section>
          <section>
            <h2 className="h2 mb-1">Latest points</h2>
            {recent.length ? (
              <ul>
                {recent.map((e) => (
                  <li key={e.key} className="flex justify-between gap-4 py-1">
                    <span className="min-w-0 truncate">{e.label}</span>
                    <span className="nums whitespace-nowrap"><b className="font-semibold text-mark">+{e.amount}</b> <span className="text-soft">{shortDay(e.day, ctx.today)}</span></span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-soft">Finish something and it appears here.</p>
            )}
          </section>
          <section>
            <h2 className="h2 mb-1">How points work</h2>
            <p className="max-w-[60ch] text-soft">
              Important and hard tasks pay the most, up to {TASK_XP_PER_DAY} a day. Low-importance tasks pay 2 each for the first {LOW_TASKS_PER_DAY}. Habits pay 3 to 8, focus pays 1 for every 5 minutes up to your daily target, closing a day pays {CLOSE_XP}, five closed days in a week {WEEK_XP}, a milestone {MILESTONE_XP} and a goal {GOAL_XP}. Each thing pays once.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}

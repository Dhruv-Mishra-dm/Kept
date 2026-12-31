import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, clock, type Day, localDay, range, weekday } from "@/domain/dates";
import { getCalendar } from "./calendar";
import type { Ctx } from "./context";
import { getRunning } from "./focus";
import { dueReminders } from "./habits";
import { timedTasks } from "./plan";

export interface Reminder { id: string; title: string; body: string; /** Local clock time, without a zone. */ at: string }

/** Reminders keep ringing this long without the app being opened. */
const DAYS_AHEAD = 90;

/** Everything that should ring from now on, in order of time. */
export async function upcoming(ctx: Ctx): Promise<Reminder[]> {
  const last = addDays(ctx.today, DAYS_AHEAD);
  const [tasksToday, habitsToday, later, habits, focus] = await Promise.all([
    timedTasks(ctx),
    dueReminders(ctx),
    getCalendar(ctx, addDays(ctx.today, 1), last),
    db
      .select()
      .from(schema.habits)
      .where(and(eq(schema.habits.userId, ctx.userId), isNotNull(schema.habits.reminder), isNull(schema.habits.archivedAt))),
    getRunning(ctx),
  ]);
  // A day that starts at 04:00 still has its 01:00 on the next calendar date.
  const at = (day: Day, time: string) => `${Number(time.slice(0, 2)) < ctx.settings.dayStartHour ? addDays(day, 1) : day}T${time}:00`;
  const one = (day: Day, x: { id: string; title: string; at: string }): Reminder => ({ id: `${day}:${x.id}`, title: x.title, body: `Planned for ${x.at}`, at: at(day, x.at) });

  const list = [...tasksToday, ...habitsToday].map((x) => one(ctx.today, x));
  for (const e of later) if (e.startMin !== null && !e.done) list.push(one(e.day, { id: e.id, title: e.title, at: clock(e.startMin) }));
  for (const day of range(addDays(ctx.today, 1), last)) {
    for (const h of habits) {
      if (h.startDate > day || (h.endDate && h.endDate < day)) continue;
      if (h.schedule === "days" && !h.weekdays.includes(weekday(day))) continue;
      list.push(one(day, { id: h.id, title: h.title, at: h.reminder! }));
    }
  }
  if (focus && !focus.pausedAt) {
    const end = new Date(focus.startedAt.getTime() + focus.pausedMs + focus.plannedMin * 60_000);
    const zone = ctx.settings.timezone;
    list.push({ id: `focus:${focus.id}`, title: "Focus time is up", body: "", at: `${localDay(end, zone, 0)}T${end.toLocaleTimeString("en-GB", { timeZone: zone })}` });
  }
  return list.sort((a, b) => a.at.localeCompare(b.at));
}

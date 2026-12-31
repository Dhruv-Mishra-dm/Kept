import type { Metadata } from "next";
import { addDays, isDay, lastOfMonth, startOfWeek } from "@/domain/dates";
import { param } from "@/lib/params";
import { listCategories } from "@/server/account";
import { getCalendar } from "@/server/calendar";
import { getCtx } from "@/server/session";
import { Calendar } from "./calendar";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const ctx = await getCtx();
  const asked = param(await searchParams, "month");
  const month = asked && isDay(`${asked}-01`) ? asked : ctx.today.slice(0, 7);
  const first = `${month}-01`;
  const from = startOfWeek(first, ctx.settings.weekStartsOn);
  const to = addDays(startOfWeek(addDays(first, lastOfMonth(first) - 1), ctx.settings.weekStartsOn), 6);
  const [entries, categories] = await Promise.all([getCalendar(ctx, from, to), listCategories(ctx)]);
  return (
    <Calendar
      key={month}
      month={month}
      from={from}
      to={to}
      today={ctx.today}
      entries={entries}
      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
    />
  );
}

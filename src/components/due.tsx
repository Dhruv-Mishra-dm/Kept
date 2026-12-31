import { inlineDay, shortDay } from "@/domain/dates";

/** "Today" reads better as "Due today"; "Fri" and "12 Jan" keep their capital. */

export function Due({ date, today }: { date: string; today: string }) {
  const late = date < today;
  return (
    <span className={`text-[0.8125rem] whitespace-nowrap ${late ? "font-medium text-clay" : "text-soft"}`}>
      {late ? `Overdue, ${shortDay(date, today)}` : `Due ${inlineDay(date, today)}`}
    </span>
  );
}

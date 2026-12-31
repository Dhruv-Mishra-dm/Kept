/** Calendar days are "YYYY-MM-DD" strings. They sort and compare correctly as text. */
export type Day = string;

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const toUtc = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsIn(instant: Date, timezone: string) {
  let format = formatters.get(timezone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    formatters.set(timezone, format);
  }
  const get: Record<string, number> = {};
  for (const part of format.formatToParts(instant)) get[part.type] = Number(part.value);
  return get;
}

/** The day an instant belongs to, for someone whose day starts at `dayStartHour`. */
export function localDay(instant: Date, timezone: string, dayStartHour: number): Day {
  const p = partsIn(instant, timezone);
  const day = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  return p.hour < dayStartHour ? addDays(day, -1) : day;
}

export function localMinutes(instant: Date, timezone: string): number {
  const p = partsIn(instant, timezone);
  return p.hour * 60 + p.minute;
}

/** Zones have several names ("Asia/Calcutta", "Asia/Kolkata"), so compare what they show: now, and in the other half of the year. */
export function sameClock(a: string, b: string, now: Date): boolean {
  return [0, 91, 182, 273].every((ahead) => {
    const at = new Date(now.getTime() + ahead * DAY_MS);
    return localDay(at, a, 0) === localDay(at, b, 0) && localMinutes(at, a) === localMinutes(at, b);
  });
}

export const addDays = (day: Day, n: number): Day => fromUtc(toUtc(day) + n * DAY_MS);
export const daysBetween = (from: Day, to: Day): number => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
/** 0 = Sunday. */
export const weekday = (day: Day): number => new Date(toUtc(day)).getUTCDay();
export const startOfWeek = (day: Day, weekStartsOn: number): Day =>
  addDays(day, -((weekday(day) - weekStartsOn + 7) % 7));
export const lastOfMonth = (day: Day): number =>
  new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();

export function range(from: Day, to: Day): Day[] {
  const days: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

export function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value)) && fromUtc(toUtc(value)) === value;
}

export function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "Today", "Tomorrow", "Fri", or "12 Jan". */
export function relativeDay(day: Day, today: Day): string {
  const diff = daysBetween(today, day);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return WEEKDAYS[weekday(day)];
  return shortDay(day, today);
}

/** For the middle of a sentence: "today", but still "Mon" and "28 Dec". */
export const inlineDay = (day: Day, today: Day): string => relativeDay(day, today).replace(/^To|^Yes/, (s) => s.toLowerCase());

export function shortDay(day: Day, today?: Day): string {
  const text = `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
  return today && day.slice(0, 4) !== today.slice(0, 4) ? `${text} ${day.slice(0, 4)}` : text;
}

export const longDay = (day: Day): string =>
  new Date(toUtc(day)).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

export function clock(minutes: number): string {
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}

/** 95 becomes "1h 35m". */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}m`;
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
}

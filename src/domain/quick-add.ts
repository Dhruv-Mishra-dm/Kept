import { addDays, type Day, isDay, MONTHS, weekday, WEEKDAYS } from "./dates";
import type { RecurrenceRule } from "./recurrence";

export interface QuickAdd {
  title: string;
  dueDate?: Day;
  /** Minutes after midnight. */
  startMin?: number;
  estimateMin?: number;
  importance?: number;
  categoryId?: string;
  tags: string[];
  rule?: RecurrenceRule;
}

const WD = "(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)";
const MO = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const wd = (s: string) => WEEKDAYS.findIndex((d) => s.toLowerCase().startsWith(d.toLowerCase()));
const mo = (s: string) => MONTHS.findIndex((m) => s.toLowerCase().startsWith(m.toLowerCase())) + 1;

/**
 * Reads "Finish report fri 90m !high #coding every week"-style input. Put words in quotes to keep them as they are.
 * `day` is the day it is being written for, when that is not today.
 */
export function parseQuickAdd(text: string, today: Day, categories: { id: string; name: string }[], day = today): QuickAdd {
  const quoted: string[] = [];
  let rest = ` ${text.replace(/"([^"]+)"/g, (_, q: string) => `\u0000${quoted.push(q) - 1}\u0000`)} `;
  const found: Omit<QuickAdd, "title"> = { tags: [] };

  /** Tries `pattern` as whole words. The match is removed only if `accept` agrees. */
  const take = (pattern: string, accept: (m: RegExpMatchArray) => boolean | void) => {
    const match = rest.match(new RegExp(`(?<=\\s)${pattern}(?=\\s)`, "iu"));
    if (match && accept(match) !== false) rest = rest.replace(match[0], " ");
  };
  const due = (day: Day) => {
    if (found.dueDate || !isDay(day)) return false;
    found.dueDate = day;
  };

  // Repeats first: "every monday" must not be read as the date "monday".
  take("every\\s+weekday", () => void (found.rule = { type: "weekly", weekdays: [1, 2, 3, 4, 5] }));
  take(`every\\s+(${WD}(?:(?:\\s*,\\s*|\\s+and\\s+|\\s+)${WD})*)`, (m) => {
    const days = m[1].split(/[\s,]+/).map(wd).filter((d) => d >= 0);
    found.rule = { type: "weekly", weekdays: [...new Set(days)].sort() };
  });
  take("every\\s+(\\d{1,3})\\s+days", (m) => {
    if (+m[1] < 1 || +m[1] > 365) return false;
    found.rule = { type: "daily", every: +m[1] };
  });
  take("(?:every\\s+month|monthly)\\s+on\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?", (m) => {
    if (+m[1] < 1 || +m[1] > 31) return false;
    found.rule = { type: "monthly", day: +m[1] };
  });
  take("(?:every\\s*day|daily)", () => {
    if (found.rule) return false;
    found.rule = { type: "daily", every: 1 };
  });

  const on = "(?:(?:from|on|by|starting)\\s+)?";
  const year4 = "(?:,?\\s+(20\\d{2}))?";
  take(`${on}(\\d{4}-\\d{2}-\\d{2})`, (m) => due(m[1]));
  const monthDay = (month: number, day: number, inYear?: string) => {
    const build = (year: number | string) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const year = Number(today.slice(0, 4));
    return due(build(inYear ?? (build(year) >= today ? year : year + 1)));
  };
  take(`${on}(\\d{1,2})[/.](\\d{1,2})[/.](20\\d{2})`, (m) => monthDay(+m[2], +m[1], m[3]));
  take(`${on}(\\d{1,2})(?:st|nd|rd|th)?\\s+${MO}${year4}`, (m) => monthDay(mo(m[2]), +m[1], m[3]));
  take(`${on}${MO}\\s+(\\d{1,2})(?:st|nd|rd|th)?${year4}`, (m) => monthDay(mo(m[1]), +m[2], m[3]));
  take("in\\s+(\\d{1,3})\\s+(days?|weeks?)", (m) => due(addDays(today, +m[1] * (m[2].startsWith("w") ? 7 : 1))));
  take("(?:today|tod)", () => due(today));
  take("(?:tomorrow|tmr|tom)", () => due(addDays(today, 1)));
  take(`(?:next\\s+|on\\s+|by\\s+)?${WD}`, (m) => due(addDays(today, (wd(m[1]) - weekday(today) + 6) % 7 + 1)));
  // After the dates, so "fri every week" repeats on Fridays.
  take("every\\s+(week|month)", (m) => {
    if (found.rule) return false;
    const from = found.dueDate ?? day;
    found.rule = m[1].toLowerCase() === "week" ? { type: "weekly", weekdays: [weekday(from)] } : { type: "monthly", day: Number(from.slice(8)) };
  });

  take("(?:at\\s+)?(\\d{1,2})(?::([0-5]\\d))?\\s?(am|pm)", (m) => {
    if (+m[1] < 1 || +m[1] > 12) return false;
    found.startMin = ((+m[1] % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0)) * 60 + +(m[2] ?? 0);
  });
  if (found.startMin === undefined) take("(?:at\\s+)?([01]?\\d|2[0-3]):([0-5]\\d)", (m) => void (found.startMin = +m[1] * 60 + +m[2]));

  const minutes = (value: number) => {
    if (value < 1 || value > 1440) return false;
    found.estimateMin = Math.round(value);
  };
  take("(\\d{1,2})h\\s?(\\d{1,2})m?", (m) => minutes(+m[1] * 60 + +m[2]));
  if (!found.estimateMin) take("(\\d{1,2}(?:\\.\\d)?)\\s?(?:h|hrs?|hours?)", (m) => minutes(+m[1] * 60));
  if (!found.estimateMin) take("(\\d{1,4})\\s?(?:m|mins?|minutes?)", (m) => minutes(+m[1]));

  take("!(low|medium|med|high|critical|[1-4])", (m) => {
    const names: Record<string, number> = { low: 1, medium: 2, med: 2, high: 3, critical: 4 };
    found.importance = names[m[1].toLowerCase()] ?? Number(m[1]);
  });

  for (let more = true; more; ) {
    more = false;
    take("#([\\p{L}\\p{N}_-]{1,30})", (m) => {
      more = true;
      const word = m[1].toLowerCase();
      const category = categories.find((c) => c.name.toLowerCase().replace(/\s+/g, "-") === word) ??
        (word.length >= 3 ? categories.find((c) => c.name.toLowerCase().startsWith(word)) : undefined);
      if (category && !found.categoryId) found.categoryId = category.id;
      else if (!found.tags.includes(word)) found.tags.push(word);
    });
  }

  const title = rest
    .replace(/\u0000(\d+)\u0000/g, (_, i) => quoted[+i])
    .replace(/\s+/g, " ")
    .trim();
  return title ? { title, ...found } : { title: text.trim(), tags: [] };
}

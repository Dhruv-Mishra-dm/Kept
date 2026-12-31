import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, type Day, localDay } from "@/domain/dates";
import { DEFAULT_WEIGHTS } from "@/domain/scoring";

export type Settings = typeof schema.settings.$inferSelect;

/** Who is asking, and when. Every service takes one, so none can forget whose data it is touching. */
export interface Ctx {
  userId: string;
  settings: Settings;
  now: Date;
  today: Day;
}

/** A problem worth showing to the person using the app. Anything else is a bug. */
export class UserError extends Error {}

export async function loadCtx(userId: string, now = new Date()): Promise<Ctx | null> {
  const settings = await db.query.settings.findFirst({ where: eq(schema.settings.userId, userId) });
  if (!settings) return null;
  return { userId, settings, now, today: localDay(now, settings.timezone, settings.dayStartHour) };
}

export const weightsOf = (settings: Settings) => settings.weights ?? DEFAULT_WEIGHTS;

/** Today and yesterday can be changed. Older days are sealed. */
export function assertEditable(ctx: Ctx, day: Day) {
  if (day > ctx.today) throw new UserError("That day hasn't happened yet.");
  if (day < addDays(ctx.today, -1)) throw new UserError("That day is sealed. Only today and yesterday can be changed.");
}

import { and, eq, inArray } from "drizzle-orm";
import { type Db, schema, type Tx } from "@/db";
import { type Ctx, UserError } from "./context";

const TABLES = {
  category: schema.categories,
  goal: schema.goals,
  milestone: schema.milestones,
  task: schema.tasks,
  habit: schema.habits,
  metric: schema.metrics,
} as const;

/**
 * Foreign keys prove a row exists, not that it is yours. Any id that arrives from
 * the browser and is stored as a reference goes through here first.
 */
export async function assertOwned(
  q: Db | Tx,
  ctx: Ctx,
  refs: Partial<Record<keyof typeof TABLES, string | null | undefined | string[]>>,
) {
  for (const [name, value] of Object.entries(refs) as [keyof typeof TABLES, string | string[] | null | undefined][]) {
    const ids = [...new Set([value].flat().filter((v): v is string => !!v))];
    if (!ids.length) continue;
    const table = TABLES[name];
    const rows = await q
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.userId, ctx.userId), inArray(table.id, ids)));
    if (rows.length !== ids.length) throw new UserError(`That ${name} no longer exists.`);
  }
}

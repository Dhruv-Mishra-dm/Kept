import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import { run } from "./driver";

/**
 * Stands in for `src/db/index.ts`: the same tables and queries, on the phone's own database file.
 * There is one connection, so everything waits in line. Otherwise a page could read a half-finished change.
 */
let tail: Promise<unknown> = Promise.resolve();
export function inLine<T>(work: () => Promise<T>): Promise<T> {
  const mine = tail.then(work);
  tail = mine.catch(() => {});
  return mine;
}

const inside = drizzle(run, { schema });
export const db = drizzle((sql, params, method) => inLine(() => run(sql, params, method)), { schema });
db.transaction = (work, config) => inLine(() => inside.transaction(work, config));

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export { schema };

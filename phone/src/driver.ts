import { Capacitor, registerPlugin } from "@capacitor/core";

type Method = "run" | "all" | "values" | "get";
interface Sqlite { run(call: { sql: string; params: unknown[] }): Promise<{ rows: unknown[][] }> }
const native = registerPlugin<Sqlite>("Sqlite");

/** In a desktop browser, `vite` answers instead (see vite.config.ts), so the app can be built and tested without a phone. */
async function viaVite(call: { sql: string; params: unknown[] }): Promise<{ rows: unknown[][] }> {
  const answer = await (await fetch("/__sql", { method: "POST", body: JSON.stringify(call) })).json();
  if (answer.error) throw new Error(answer.error);
  return answer;
}

export async function run(sql: string, params: unknown[], method: Method): Promise<{ rows: unknown[] }> {
  const { rows } = await (Capacitor.isNativePlatform() ? native.run({ sql, params }) : viaVite({ sql, params }));
  // Drizzle wants a single row for `get`, and `undefined` when there is none.
  return { rows: method === "get" ? (rows[0] as unknown[]) : rows };
}

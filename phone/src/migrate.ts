import journal from "../../drizzle/meta/_journal.json";
import { run } from "./driver";

const files = import.meta.glob<string>("../../drizzle/*.sql", { query: "?raw", import: "default", eager: true });

/** Same steps and the same bookkeeping table as Drizzle's own runner, which needs Node.js. */
export async function migrate() {
  // The app may have been closed in the middle of a save. The database stays open longer than the page does.
  await run("ROLLBACK", [], "run").catch(() => {});
  await run("PRAGMA foreign_keys = ON", [], "run");
  await run("CREATE TABLE IF NOT EXISTS __drizzle_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, hash text NOT NULL, created_at numeric)", [], "run");
  const { rows } = await run("SELECT max(created_at) FROM __drizzle_migrations", [], "all");
  const last = Number((rows[0] as unknown[])[0] ?? 0);
  for (const { when, tag } of journal.entries) {
    if (when <= last) continue;
    await run("BEGIN", [], "run");
    try {
      for (const step of files[`../../drizzle/${tag}.sql`].split("--> statement-breakpoint")) await run(step, [], "run");
      await run("INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)", [tag, when], "run");
      await run("COMMIT", [], "run");
    } catch (error) {
      await run("ROLLBACK", [], "run");
      throw error;
    }
  }
}

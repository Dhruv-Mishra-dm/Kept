/** Test helpers: a fresh database file per test file, and a clock the test controls. */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Must be set before "@/db" is imported, so import this file first.
process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "kept-test-")), "test.db").replaceAll("\\", "/")}`;

export async function migrateTestDb() {
  const { sql } = await import("drizzle-orm");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const { db } = await import("@/db");
  await db.run(sql`pragma journal_mode = wal`);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const { installSync } = await import("./sync");
  await installSync();
}

let users = 0;
/** Creates a user and returns a function giving their context at any moment. */
export async function person(start: string, timezone = "Asia/Kolkata") {
  const { db, schema } = await import("@/db");
  const { setUp } = await import("./account");
  const { loadCtx } = await import("./context");
  const id = `u${++users}`;
  const now = new Date(start);
  await db.insert(schema.user).values({ id, name: id, email: `${id}@example.com`, createdAt: now, updatedAt: now });
  await setUp(id, { timezone, focusTargetMin: 120 }, now);
  // These tests also cover days that start at 4am, which is still a choice in Settings.
  await db.update(schema.settings).set({ createdAt: now, dayStartHour: 4 });
  return async (iso: string) => (await loadCtx(id, new Date(iso)))!;
}

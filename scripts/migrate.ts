import { pathToFileURL } from "node:url";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import "./env";
import { db } from "../src/db";
import { installSync } from "../src/server/sync";

export async function runMigrations() {
  // Lets reads carry on during a write. Only for a local file: a hosted database manages this itself.
  if ((process.env.DATABASE_URL ?? "file:").startsWith("file:")) await db.run(sql`pragma journal_mode = wal`);
  await migrate(db, { migrationsFolder: "./drizzle" });
  await installSync();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  runMigrations().then(
    () => console.log("Database is up to date."),
    (error) => {
      console.error("Migration failed:", error);
      process.exit(1);
    },
  );
}

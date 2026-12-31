/** Writes a consistent copy of the database file, even while the app is running. */
import { mkdirSync } from "node:fs";
import { sql } from "drizzle-orm";
import "./env";
import { db } from "../src/db";

async function main() {
  if (!(process.env.DATABASE_URL ?? "file:").startsWith("file:")) {
    throw new Error("This backs up a local database file. For Turso, use its own point-in-time restore.");
  }
  mkdirSync("backups", { recursive: true });
  const file = `backups/kept-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.db`;
  await db.run(sql`vacuum into ${file}`);
  console.log(`Saved ${file}`);
}

main().catch((error) => {
  console.error("Backup failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});

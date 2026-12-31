/** Makes a fresh copy runnable: creates .env, then updates the database. Safe to repeat. */
import { copyFileSync, existsSync } from "node:fs";

async function main() {
  if (!existsSync(".env")) copyFileSync(".env.example", ".env");
  // Imported late so it sees the .env written above.
  const { runMigrations } = await import("./migrate");
  await runMigrations();
}

main().catch((error) => {
  console.error("Setup failed:", error);
  process.exit(1);
});

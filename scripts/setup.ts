/** Makes a fresh copy runnable: creates .env with a random secret, then updates the database. Safe to repeat. */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

async function main() {
  if (!existsSync(".env") && !process.env.BETTER_AUTH_SECRET) {
    const secret = randomBytes(32).toString("base64url");
    writeFileSync(".env", readFileSync(".env.example", "utf8").replace(/^BETTER_AUTH_SECRET=.*$/m, `BETTER_AUTH_SECRET=${secret}`));
    console.log("Created .env with a new secret.");
  }
  // Imported late so it sees the .env written above.
  const { runMigrations } = await import("./migrate");
  await runMigrations();
}

main().catch((error) => {
  console.error("Setup failed:", error);
  process.exit(1);
});

/** Usage: npm run password:reset -- you@example.com
 *  Prints a new random password and signs the account out everywhere. */
import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import "./env";
import { db, schema } from "../src/db";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Add the account's email: npm run password:reset -- you@example.com");
  const found = await db.query.user.findFirst({ where: eq(schema.user.email, email) });
  if (!found) throw new Error("No account uses that email.");
  const password = randomBytes(12).toString("base64url");
  await db
    .update(schema.account)
    .set({ password: await hashPassword(password) })
    .where(and(eq(schema.account.userId, found.id), eq(schema.account.providerId, "credential")));
  await db.delete(schema.session).where(eq(schema.session.userId, found.id));
  console.log(`New password: ${password}\nSign in with it, then change it in Settings.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

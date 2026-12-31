import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { serializeWrites } from "./serialize";

function open() {
  const url = process.env.DATABASE_URL ?? "file:./data/kept.db";
  const isFile = url.startsWith("file:");
  if (isFile) mkdirSync(dirname(url.slice(5)), { recursive: true });
  // `timeout` covers other processes, such as a backup running at the same moment.
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, ...(isFile && { timeout: 5000 }) });
  return drizzle(isFile ? serializeWrites(client) : client, { schema });
}

// Next.js reloads modules in development; keep one connection across reloads.
const store = globalThis as unknown as { keptDb?: ReturnType<typeof open> };
export const db = (store.keptDb ??= open());

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export { schema };

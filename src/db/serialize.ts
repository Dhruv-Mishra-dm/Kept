import type { Client, InStatement, Transaction } from "@libsql/client";

const isRead = (stmt: InStatement) => /^\s*(select|pragma)\b/i.test(typeof stmt === "string" ? stmt : stmt.sql);

/**
 * SQLite allows one writer at a time, and a second one fails at once with
 * "database is locked". For a local file, queue writers instead. Reads pass
 * straight through (the file is in WAL mode).
 *
 * Inside `db.transaction(async (tx) => ...)` always write through `tx`: writing
 * through `db` there would wait for the transaction that is waiting for it.
 */
export function serializeWrites(client: Client): Client {
  let tail: Promise<void> = Promise.resolve();
  const acquire = async () => {
    let release!: () => void;
    const previous = tail;
    tail = new Promise((resolve) => (release = resolve));
    await previous;
    return release;
  };
  const locked = async <T>(run: () => Promise<T>): Promise<T> => {
    const release = await acquire();
    try {
      return await run();
    } finally {
      release();
    }
  };

  const execute = client.execute.bind(client) as (stmt: InStatement, args?: never) => ReturnType<Client["execute"]>;
  const batch = client.batch.bind(client);
  const transaction = client.transaction.bind(client);

  client.execute = ((stmt: InStatement, args?: never) =>
    isRead(stmt) ? execute(stmt, args) : locked(() => execute(stmt, args))) as Client["execute"];
  client.batch = ((...args: Parameters<Client["batch"]>) => locked(() => batch(...args))) as Client["batch"];
  client.transaction = (async (mode: "write" | "read" | "deferred" = "write"): Promise<Transaction> => {
    const release = await acquire();
    try {
      const tx = await transaction(mode);
      for (const end of ["commit", "rollback"] as const) {
        const original = tx[end].bind(tx);
        tx[end] = () => original().finally(release);
      }
      const close = tx.close.bind(tx);
      tx.close = () => {
        close();
        release();
      };
      return tx;
    } catch (error) {
      release();
      throw error;
    }
  }) as Client["transaction"];
  return client;
}

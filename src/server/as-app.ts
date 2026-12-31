import { schema, type Tx } from "@/db";

/**
 * Marks `work` as done by the app itself, not by a person. When two devices swap changes, a person's edit always
 * wins over this (see sync.ts). If it fails, the transaction it belongs to puts the mark back.
 */
export async function asApp<T>(tx: Tx, work: () => Promise<T>): Promise<T> {
  await tx.update(schema.syncState).set({ mode: 1 });
  const result = await work();
  await tx.update(schema.syncState).set({ mode: 0 });
  return result;
}

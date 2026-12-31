import { ensureOwner } from "./account";
import { type Ctx, loadCtx } from "./context";
import { rollover } from "./score";

/** The person this app belongs to, at this moment, with everything up to today settled. */
export async function ownerCtx(): Promise<Ctx> {
  const ctx = (await loadCtx(await ensureOwner(Intl.DateTimeFormat().resolvedOptions().timeZone)))!;
  await rollover(ctx);
  return ctx;
}

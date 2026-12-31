import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { type Ctx, UserError } from "./context";
import { getCtx } from "./session";

export type Result = { ok: true; data?: string } | { ok: false; error: string };

export const FAILED = "Something went wrong and nothing was saved. Try again.";

/** Turns a service call into a server action: checked input, readable errors. */
export function action<S extends z.ZodType, T extends string | void>(
  schema: S,
  run: (ctx: Ctx, input: z.output<S>) => Promise<T>,
) {
  return async (input: z.input<S>): Promise<Result> => {
    const ctx = await getCtx();
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
    try {
      const data = await run(ctx, parsed.data);
      await revalidatePath("/", "layout"); // on the phone this redraws the page
      return { ok: true, data: data ?? undefined };
    } catch (error) {
      if (error instanceof UserError) return { ok: false, error: error.message };
      console.error(error);
      return { ok: false, error: FAILED };
    }
  };
}

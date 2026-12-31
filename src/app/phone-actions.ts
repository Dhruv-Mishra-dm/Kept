"use server";

import { z } from "zod";
import { action } from "@/server/action";
import { UserError } from "@/server/context";
import { connectPhone, disconnectPhone, phoneLink } from "@/server/phone";
import { getCtx } from "@/server/session";

export async function getPhone() {
  await getCtx();
  return phoneLink();
}

export const setPhone = action(z.object({ on: z.boolean() }), async (_ctx, { on }) => {
  if (!on) return disconnectPhone();
  try {
    await connectPhone();
  } catch (error) {
    if ((error as { code?: string }).code === "EADDRINUSE") throw new UserError("Another program is using the port that the phone needs (3211). Restart the computer and try again.");
    throw error;
  }
});

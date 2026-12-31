import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { isLocalHost } from "@/lib/local";
import type { Ctx } from "./context";
import { ownerCtx } from "./owner";

/** Every page and every action starts here. There is no sign-in: whoever sits at this computer is the owner. */
export const getCtx = cache(async (): Promise<Ctx> => {
  // The app only listens on this computer. This also stops a website from pointing its own name at it.
  if (!isLocalHost((await headers()).get("host"))) throw new Error("Kept only opens on the computer it runs on.");
  return ownerCtx();
});

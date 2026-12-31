import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { type Ctx, loadCtx } from "./context";
import { rollover } from "./score";

export const getUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return session.user;
});

/** Every page and every action starts here. There is no other way to learn who is asking. */
export const getCtx = cache(async (): Promise<Ctx> => {
  const user = await getUser();
  const ctx = await loadCtx(user.id);
  if (!ctx) redirect("/welcome");
  await rollover(ctx);
  return ctx;
});

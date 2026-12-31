import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ToastProvider } from "@/components/ui";
import { loadCtx } from "@/server/context";
import { getUser } from "@/server/session";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up" };

export default async function WelcomePage() {
  const user = await getUser();
  if (await loadCtx(user.id)) redirect("/today");
  return (
    <main className="mx-auto max-w-xl px-5 py-10 md:py-16">
      <h1 className="h1">Three settings, then your first plan</h1>
      <p className="mt-2 text-soft">All of this can be changed later in Settings.</p>
      <ToastProvider>
        <SetupForm zones={Intl.supportedValuesOf("timeZone")} />
      </ToastProvider>
    </main>
  );
}

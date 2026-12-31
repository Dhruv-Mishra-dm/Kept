import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/bits";
import { activeHabits } from "@/server/habits";
import { getCtx } from "@/server/session";
import { EditList } from "./edit-list";

export const metadata: Metadata = { title: "Edit habits" };

export default async function EditHabitsPage() {
  const habits = await activeHabits(await getCtx());
  return (
    <div className="max-w-2xl">
      <p className="mb-2"><Link href="/habits" className="link text-soft">All habits</Link></p>
      <PageHead title="Edit habits" />
      <EditList habits={habits} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/bits";
import { listCategories } from "@/server/account";
import { goalOptions } from "@/server/goals";
import { listHabits } from "@/server/habits";
import { getCtx } from "@/server/session";
import { HabitForm } from "../habit-form";

export const metadata: Metadata = { title: "New habit" };

export default async function NewHabitPage() {
  const ctx = await getCtx();
  const [goals, categories, habits] = await Promise.all([goalOptions(ctx), listCategories(ctx), listHabits(ctx)]);
  return (
    <>
      <p className="mb-2"><Link href="/habits" className="link text-soft">All habits</Link></p>
      <PageHead title="New habit" />
      <HabitForm
        today={ctx.today}
        weekStartsOn={ctx.settings.weekStartsOn}
        goals={goals}
        categories={categories}
        groups={[...new Set(habits.map((h) => h.habit.grouping).filter(Boolean))]}
      />
    </>
  );
}

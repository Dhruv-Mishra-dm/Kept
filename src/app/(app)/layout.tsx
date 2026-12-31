import { Live } from "@/components/device";
import { DayWatch, FocusAlarm } from "@/components/open-tab";
import { QuickAdd } from "@/components/quick-add";
import { Reminders } from "@/components/reminders";
import { Shell } from "@/components/shell";
import { ToastProvider } from "@/components/ui";
import { listCategories } from "@/server/account";
import { getRunning } from "@/server/focus";
import { dueReminders } from "@/server/habits";
import { timedTasks } from "@/server/plan";
import { getCtx } from "@/server/session";
import { getLevel } from "@/server/xp";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getCtx();
  const [level, running, categories, reminders] = await Promise.all([
    getLevel(ctx), getRunning(ctx), listCategories(ctx), Promise.all([dueReminders(ctx), timedTasks(ctx)]),
  ]);
  const timer = running
    ? {
        startedAt: running.startedAt.getTime(),
        pausedMs: running.pausedMs,
        pausedAt: running.pausedAt?.getTime() ?? null,
        plannedMin: running.plannedMin,
      }
    : null;
  return (
    <ToastProvider>
      <Shell level={level} running={timer}>{children}</Shell>
      <QuickAdd today={ctx.today} categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
      <DayWatch day={ctx.today} timezone={ctx.settings.timezone} dayStartHour={ctx.settings.dayStartHour} />
      <Live />
      <FocusAlarm timer={timer} />
      <Reminders items={reminders.flat()} day={ctx.today} />
    </ToastProvider>
  );
}

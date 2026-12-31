import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageHead } from "@/components/bits";
import { ConnectSettings, DataSettings } from "@/components/device";
import { listCategories } from "@/server/account";
import { weightsOf } from "@/server/context";
import { listMetrics } from "@/server/journal";
import { getCtx } from "@/server/session";
import { Appearance, Categories, General, Numbers, Weights } from "./sections";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await getCtx();
  const [categories, metrics, jar] = await Promise.all([listCategories(ctx), listMetrics(ctx, ctx.today), cookies()]);
  const s = ctx.settings;
  return (
    <>
      <PageHead title="Settings" />
      <div className="max-w-3xl divide-y divide-line [&>section]:py-7 [&>section:first-child]:pt-0">
        <General
          timezone={s.timezone}
          settings={{
            dayStartHour: s.dayStartHour, weekStartsOn: s.weekStartsOn as 0 | 1 | 6, focusTargetMin: s.focusTargetMin, taskLimit: s.taskLimit,
            restWeekdays: s.restWeekdays, focusMin: s.focusMin, shortBreakMin: s.shortBreakMin, longBreakMin: s.longBreakMin,
          }}
        />
        <Weights key={JSON.stringify(s.weights)} weights={weightsOf(s)} custom={s.weights !== null} />
        <Categories items={categories.map((c) => ({ id: c.id, name: c.name, color: c.color }))} />
        <Numbers items={metrics.map(({ metric }) => ({ id: metric.id, name: metric.name, unit: metric.unit }))} />
        <Appearance theme={jar.get("theme")?.value ?? "system"} />
        <ConnectSettings />
        <DataSettings />
      </div>
    </>
  );
}

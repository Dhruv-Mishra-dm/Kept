"use client";

import { logMetric } from "@/app/actions";
import { useAct } from "@/components/ui";
import type { TodayData } from "@/server/today";

export function DayNumbers({ metrics, day }: { metrics: TodayData["metrics"]; day: string }) {
  const [act] = useAct();
  if (!metrics.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3">
      {metrics.map((m) => (
        <label key={m.id} className="block">
          <span className="mb-1 block font-medium">{m.name}{m.unit && <span className="font-normal text-soft"> ({m.unit})</span>}</span>
          <input
            key={m.value}
            className="input"
            inputMode="decimal"
            defaultValue={m.value ?? ""}
            placeholder={m.last === null ? "" : `last ${m.last}`}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
            onBlur={(e) => {
              const text = e.target.value.trim().replace(",", ".");
              const value = text ? Number(text) : null;
              if (value !== m.value && !Number.isNaN(value)) act(() => logMetric({ metricId: m.id, day, value }));
            }}
          />
        </label>
      ))}
    </div>
  );
}

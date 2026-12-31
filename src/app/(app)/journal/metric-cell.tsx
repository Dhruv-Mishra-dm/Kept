"use client";

import { logMetric } from "@/app/actions";
import { useAct } from "@/components/ui";

export function MetricCell({ metricId, day, label, value }: { metricId: string; day: string; label: string; value: number | null }) {
  const [act] = useAct();
  return (
    <input
      key={value}
      className="w-16 rounded border border-transparent bg-transparent px-1.5 py-1 text-right hover:border-line-strong focus:border-line-strong focus:bg-raised pointer-coarse:border-line pointer-coarse:text-base"
      inputMode="decimal"
      aria-label={label}
      defaultValue={value ?? ""}
      placeholder="–"
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      onBlur={(e) => {
        const text = e.target.value.trim().replace(",", ".");
        const next = text ? Number(text) : null;
        if (Number.isNaN(next)) e.target.value = String(value ?? "");
        else if (next !== value) act(() => logMetric({ metricId, day, value: next }));
      }}
    />
  );
}

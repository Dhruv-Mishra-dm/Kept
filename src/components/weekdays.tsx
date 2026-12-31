"use client";

import { WEEKDAYS } from "@/domain/dates";

/** Seven toggles, in the order the week starts for this person. */
export function Weekdays({ label, value, onChange, weekStartsOn, hideLabel }: {
  label: string; value: number[]; onChange: (days: number[]) => void; weekStartsOn: number; hideLabel?: boolean;
}) {
  const order = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "mb-1 font-medium"}>{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {order.map((d) => (
          <label
            key={d}
            className="grid h-8.5 w-11 place-content-center rounded-md border border-line-strong bg-raised has-checked:border-ink has-checked:bg-ink has-checked:text-ground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink pointer-coarse:h-11"
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={value.includes(d)}
              onChange={(e) => onChange(e.target.checked ? [...value, d].sort() : value.filter((x) => x !== d))}
            />
            {WEEKDAYS[d]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

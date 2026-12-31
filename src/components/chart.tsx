"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

export interface Bar { key: string; label: string; value: number | null; of?: number; note?: string; href?: string }

/** Rounds the top of the scale up to something a person would write on an axis. */
function niceMax(max: number): number {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 6, 8, 10].map((m) => m * step).find((n) => n >= max)!;
}

/**
 * Bars over time. `of` draws a pale bar behind (planned) for the solid one (done).
 * Arrow keys move between bars; every value is also in the table below.
 */
export function Bars({ title, data, unit = "", max, mark, legend, empty }: {
  title: string; data: Bar[]; unit?: string; max?: number; mark?: boolean; legend?: [string, string]; empty: string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const router = useRouter();
  const id = useId();
  const values = data.flatMap((d) => [d.value ?? 0, d.of ?? 0]);
  const has = data.some((d) => d.value !== null && (d.value > 0 || d.of));
  const top = max ?? niceMax(Math.max(...values, 1));
  const show = (n: number) => `${Number(n.toFixed(1))}${unit}`;
  const text = (d: Bar) => (d.value === null ? "nothing recorded" : `${show(d.value)}${d.of !== undefined ? ` of ${show(d.of)}` : ""}`);
  const active = at === null ? null : data[at];

  return (
    <figure aria-labelledby={id} className="min-w-0">
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <span id={id} className="h2">{title}</span>
        {legend && has && (
          <span className="flex gap-4 text-[0.8125rem] text-soft">
            <Key className="bg-ink">{legend[0]}</Key>
            <Key className="bg-ink/20">{legend[1]}</Key>
          </span>
        )}
      </figcaption>
      {!has ? (
        <p className="border-y border-line py-10 text-center text-soft">{empty}</p>
      ) : (
        <>
          <div className="relative pt-1 pl-9">
            <div className="absolute inset-x-0 top-1 h-40" aria-hidden>
              {[1, 0.5, 0].map((f) => (
                <div key={f} className="absolute inset-x-0 flex items-center gap-2" style={{ top: `${(1 - f) * 100}%`, transform: "translateY(-50%)" }}>
                  <span className="nums w-7 text-right text-xs text-soft">{Number((top * f).toFixed(1))}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
              ))}
            </div>
            <div
              className="relative flex h-40 gap-0.5"
              tabIndex={0}
              role="group"
              aria-label={`${title}. Use the arrow keys to read each value.`}
              onMouseLeave={() => setAt(null)}
              onBlur={() => setAt(null)}
              onKeyDown={(e) => {
                const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
                if (step) { e.preventDefault(); setAt(Math.min(data.length - 1, Math.max(0, (at ?? (step > 0 ? -1 : data.length)) + step))); }
                if (e.key === "Enter" && active?.href) router.push(active.href);
              }}
            >
              {data.map((d, i) => (
                <div
                  key={d.key}
                  className={`relative flex min-w-0 flex-1 justify-center ${d.href ? "cursor-pointer" : ""}`}
                  onMouseEnter={() => setAt(i)}
                  onClick={() => d.href && router.push(d.href)}
                >
                  {at === i && <span className="absolute inset-0 bg-ink/6" aria-hidden />}
                  <span className="relative h-full w-full max-w-6">
                    {!!d.of && <span className="absolute inset-x-0 bottom-0 rounded-t-[4px] bg-ink/20" style={{ height: `${(d.of / top) * 100}%` }} />}
                    {!!d.value && <span className={`absolute inset-x-0 bottom-0 rounded-t-[4px] ${mark ? "bg-mark-fill" : "bg-ink"}`} style={{ height: `${(Math.min(d.value, top) / top) * 100}%` }} />}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-1 flex h-5 justify-between text-xs text-soft" aria-live="polite">
              {active ? (
                <span className="text-[0.8125rem] text-ink"><b className="font-semibold">{active.label}</b> {text(active)}{active.note ? `, ${active.note}` : ""}</span>
              ) : (
                <><span>{data[0].label}</span>{data.length > 2 && <span>{data[data.length >> 1].label}</span>}{data.length > 1 && <span>{data.at(-1)!.label}</span>}</>
              )}
            </div>
          </div>
          <details className="mt-1">
            <summary className="text-[0.8125rem] text-soft">Show as a table</summary>
            <div className="mt-2 max-h-56 overflow-y-auto">
              <table className="w-full max-w-sm text-left">
                <tbody>
                  {data.map((d) => (
                    <tr key={d.key} className="border-b border-line"><th scope="row" className="py-1 pr-4 font-normal">{d.label}</th><td className="py-1 text-right">{text(d)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </figure>
  );
}

const Key = ({ className, children }: { className: string; children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5"><span aria-hidden className={`size-2.5 rounded-[2px] ${className}`} />{children}</span>
);

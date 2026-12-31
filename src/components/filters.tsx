"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export interface Filter { name: string; label: string; options: { value: string; label: string }[]; /** Chosen when the address says nothing. Leaves out "any". */ fallback?: string }

/** Filters live in the address, so a filtered view can be bookmarked and Back works. */
export function Filters({ filters, search }: { filters: Filter[]; search?: string }) {
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    start(() => router.replace(`${path}?${next}`, { scroll: false }));
  };
  const used = filters.some((f) => params.get(f.name)) || !!params.get("q");

  return (
    <div className={`flex flex-wrap items-center gap-2 transition-opacity ${pending ? "opacity-60" : ""}`} role="search">
      {search && (
        <input
          key={params.get("q") ?? ""}
          type="search"
          className="input w-full sm:w-52"
          aria-label={search}
          placeholder={search}
          defaultValue={params.get("q") ?? ""}
          onKeyDown={(e) => e.key === "Enter" && set("q", e.currentTarget.value.trim())}
          onBlur={(e) => e.target.value.trim() !== (params.get("q") ?? "") && set("q", e.target.value.trim())}
        />
      )}
      {filters.filter((f) => f.options.length > 0).map((f) => (
        <select key={f.name} className="input w-auto max-w-44" aria-label={f.label} value={params.get(f.name) ?? f.fallback ?? ""} onChange={(e) => set(f.name, e.target.value)}>
          {!f.fallback && <option value="">{f.label}: any</option>}
          {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ))}
      {used && (
        <button
          className="btn btn-bare"
          onClick={() => {
            const next = new URLSearchParams(params);
            for (const f of filters) next.delete(f.name);
            next.delete("q");
            start(() => router.replace(`${path}?${next}`, { scroll: false }));
          }}
        >
          Clear
        </button>
      )}
    </div>
  );
}

import Link from "next/link";

/** Ranked amounts as thin bars with the number written beside each. */
export function Rows({ rows }: { rows: { key: string; label: React.ReactNode; share: number; value: string; href?: string }[] }) {
  return (
    <ul>
      {rows.map((r) => (
        <li key={r.key} className="py-1.5">
          <span className="flex justify-between gap-4">
            {r.href ? <Link href={r.href} className="min-w-0 truncate hover:underline">{r.label}</Link> : <span className="min-w-0 truncate">{r.label}</span>}
            <span className="whitespace-nowrap text-soft">{r.value}</span>
          </span>
          <span className="mt-1 block h-1.5 rounded-r-[3px] bg-sunk" aria-hidden>
            <span className="block h-full rounded-r-[3px] bg-ink" style={{ width: `${Math.max(1, r.share * 100)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Facts({ items }: { items: { label: string; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-[0.8125rem] text-soft">{i.label}</dt>
          <dd className="text-xl leading-7 font-semibold">{i.value}</dd>
          {i.note && <dd className="text-[0.8125rem] text-soft">{i.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

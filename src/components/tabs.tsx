import Link from "next/link";

export function Tabs({ label, tabs, active }: { label: string; active: string; tabs: { key: string; label: string; href: string; count?: number }[] }) {
  return (
    <nav aria-label={label} className="mb-4 flex gap-5 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={`-mb-px border-b-2 py-2 whitespace-nowrap pointer-coarse:py-3 ${t.key === active ? "border-ink font-semibold" : "border-transparent text-soft hover:text-ink"}`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 font-normal text-soft">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

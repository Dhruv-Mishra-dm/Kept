import type { ReactNode } from "react";

/** Category identity: a small dot beside the name, so colour is never the only signal. */
export function CategoryTag({ name, color }: { name: string; color: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className="size-2 rounded-full" style={{ background: `var(--c${color % 8})` }} />
      {name}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-[46ch] text-soft">{children}</div>}
    </div>
  );
}

export function Meter({ value, label }: { value: number; label: string }) {
  const percent = Math.round(value * 100);
  return (
    <span role="img" aria-label={`${label}: ${percent}%`} className="block h-1.5 w-full overflow-hidden rounded-full bg-sunk">
      <span className="block h-full rounded-full bg-mark-fill" style={{ width: `${percent}%` }} />
    </span>
  );
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <h1 className="h1">{title}</h1>
      {children}
    </header>
  );
}

/** One part of the settings page. */
export const Section = ({ id, title, text, children }: { id: string; title: string; text?: string; children: React.ReactNode }) => (
  <section id={id} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="h2">{title}</h2>
    {text && <p className="max-w-[65ch] text-soft">{text}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

"use client";

import {
  CalendarDays, ChartNoAxesColumn, Ellipsis, ListChecks, type LucideIcon, NotebookPen, Plus, Repeat, Settings, Sun, Target, Timer,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/app";

const NAV: { href: string; label: string; icon: LucideIcon; phone?: boolean }[] = [
  { href: "/today", label: "Today", icon: Sun, phone: true },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, phone: true },
  { href: "/tasks", label: "Tasks", icon: ListChecks, phone: true },
  { href: "/habits", label: "Habits", icon: Repeat, phone: true },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/insights", label: "Insights", icon: ChartNoAxesColumn },
  { href: "/journal", label: "Journal", icon: NotebookPen },
  { href: "/settings", label: "Settings", icon: Settings },
];

export interface RunningTimer { startedAt: number; pausedMs: number; pausedAt: number | null; plannedMin: number }

export function Shell({ level, running, children }: {
  level: { level: number; total: number; into: number; span: number };
  running: RunningTimer | null;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const on = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[13rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-raised focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside aria-label="Sidebar" className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-shell p-3 text-shell-ink md:flex">
        <p className="px-2.5 pt-2 pb-4 text-lg font-bold">{APP_NAME}</p>
        <OpenQuickAdd className="mb-4 flex min-h-9 items-center gap-2.5 rounded-md border border-shell-line bg-shell-on px-2.5 font-medium">
          <Plus size={17} aria-hidden /> Add a task
          <kbd className="ml-auto font-sans text-[0.8125rem] text-shell-soft">Q</kbd>
        </OpenQuickAdd>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={on(href) ? "page" : undefined}
              className={`flex min-h-9 items-center gap-2.5 rounded-md px-2.5 ${href === "/settings" ? "mt-auto" : ""} ${on(href) ? "bg-shell-on font-semibold" : "text-shell-soft hover:text-shell-ink"}`}
            >
              <Icon size={17} aria-hidden /> {label}
              {href === "/focus" && running && <Elapsed timer={running} />}
            </Link>
          ))}
        </nav>
        <Link href="/insights/progress" className="mt-3 block rounded-md border-t border-shell-line px-2.5 pt-3 pb-1">
          <span className="flex justify-between">
            <span className="font-semibold">Level {level.level}</span>
            <span className="text-shell-soft">{level.total.toLocaleString("en")} XP</span>
          </span>
          <span className="mt-2 block h-1 overflow-hidden rounded-full bg-shell-line" aria-hidden>
            <span className="block h-full bg-shell-ink" style={{ width: `${(level.into / level.span) * 100}%` }} />
          </span>
        </Link>
      </aside>

      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 md:px-8 md:pt-7 md:pb-12">{children}</main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-shell-line bg-shell pb-[env(safe-area-inset-bottom)] text-shell-soft md:hidden">
        {NAV.filter((n) => n.phone).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${on(href) ? "font-semibold text-shell-ink" : ""}`}>
            <Icon size={20} aria-hidden /> {label}
          </Link>
        ))}
        <MoreMenu active={NAV.some((n) => !n.phone && on(n.href))} />
      </nav>
      {/* The calendar has its own box, which adds to the day being looked at. */}
      <OpenQuickAdd label="Add a task" hidden={path === "/calendar"} className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 grid size-13 place-content-center rounded-full bg-ink text-ground shadow-[0_8px_24px_rgb(10_16_13/0.3)] md:hidden">
        <Plus size={24} aria-hidden />
      </OpenQuickAdd>
    </div>
  );
}

function MoreMenu({ active }: { active: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${active ? "font-semibold text-shell-ink" : ""}`} onClick={() => dialog.current?.showModal()}>
        <Ellipsis size={20} aria-hidden /> More
      </button>
      <dialog
        ref={dialog}
        aria-label="More pages"
        onClick={() => dialog.current?.close()}
        className="mt-auto mb-0 w-full max-w-none rounded-t-xl border-t border-line bg-raised p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] text-ink"
      >
        {NAV.filter((n) => !n.phone).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex min-h-12 items-center gap-3 rounded-md px-3 text-base">
            <Icon size={20} aria-hidden /> {label}
          </Link>
        ))}
        <button type="button" className="btn btn-bare mt-1 w-full">Close</button>
      </dialog>
    </>
  );
}

function OpenQuickAdd({ className, label, hidden, children }: { className: string; label?: string; hidden?: boolean; children: React.ReactNode }) {
  if (hidden) return null;
  return (
    <button type="button" aria-label={label} className={className} onClick={() => window.dispatchEvent(new Event("quick-add"))}>
      {children}
    </button>
  );
}

function Elapsed({ timer }: { timer: RunningTimer }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick);
    const id = setInterval(tick, 15_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  if (now === null) return null;
  const minutes = Math.max(0, Math.floor(((timer.pausedAt ?? now) - timer.startedAt - timer.pausedMs) / 60_000));
  return <span className="nums ml-auto text-[0.8125rem] text-shell-ink">{timer.pausedAt ? "paused" : `${minutes}m`}</span>;
}

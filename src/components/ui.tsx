"use client";

import { Ellipsis, X } from "lucide-react";
import {
  createContext, type ReactNode, useCallback, useContext, useEffect, useId, useRef, useState, useTransition,
} from "react";
import type { Result } from "@/server/action";

// ---- Messages and actions

interface Toast { id: number; text: string; bad: boolean }
const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const push = useCallback((text: string, bad = false) => {
    const id = ++next.current;
    // The same message again replaces the old one instead of piling up.
    setToasts((all) => [...all.filter((t) => t.text !== text).slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), bad ? 7000 : 3500);
  }, []);
  return (
    <ToastContext value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.bad ? "alert" : undefined}
            className="pointer-events-auto flex max-w-md items-start gap-3 rounded-lg bg-ink px-4 py-2.5 text-ground shadow-[0_8px_24px_rgb(10_16_13/0.25)] transition-[opacity,transform] duration-200 ease-(--ease-out) starting:translate-y-2 starting:opacity-0"
          >
            <span>{t.text}</span>
            <button aria-label="Dismiss" className="-mr-1 mt-0.5" onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

/** Runs a server action and shows what went wrong, if anything did. */
export function useAct() {
  const toast = useToast();
  const [pending, start] = useTransition();
  const act = useCallback(
    (call: () => Promise<Result>, after?: (data?: string) => void, optimistic?: () => void) =>
      start(async () => {
        optimistic?.();
        try {
          const result = await call();
          if (result.ok) after?.(result.data);
          else toast(result.error, true);
        } catch (error) {
          // Next.js signals a redirect (for example, an expired session) by throwing.
          if (typeof (error as { digest?: unknown })?.digest === "string") throw error;
          toast("Couldn't reach the server, so nothing was saved. Check that it is running.", true);
        }
      }),
    [toast],
  );
  return [act, pending] as const;
}

// ---- Building blocks

export function Field({ label, hint, children, className }: {
  label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.8125rem] text-soft">{hint}</span>}
    </label>
  );
}

/** A row of choices that behaves like radio buttons, because it is made of them. */
export function Choice<T extends string | number>({ label, name, options, value, onChange, hideLabel }: {
  label: string; name?: string; hideLabel?: boolean;
  options: readonly { value: T; label: ReactNode }[]; value: T | null; onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "mb-1 font-medium"}>{label}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-px overflow-hidden rounded-md border border-line-strong bg-line-strong">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-8.5 flex-1 items-center justify-center bg-raised px-3 whitespace-nowrap has-checked:bg-ink has-checked:font-medium has-checked:text-ground has-focus-visible:outline-2 has-focus-visible:-outline-offset-4 has-focus-visible:outline-current pointer-coarse:min-h-11"
          >
            <input type="radio" className="sr-only" name={name ?? id} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Dialog({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) {
      el?.showModal();
      // Opening puts the cursor on the first thing it finds, which is the close button.
      el?.querySelector<HTMLElement>("[data-focus]")?.focus();
    }
    if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-line bg-raised p-0 text-ink shadow-[0_24px_64px_rgb(10_16_13/0.3)] max-md:mt-4"
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="h2">{title}</h2>
            <button type="button" className="btn btn-bare btn-icon -my-1 -mr-2" aria-label="Close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export interface MenuItem { label: string; onSelect: () => void; danger?: boolean }

export function Menu({ label, items, up }: { label: string; items: MenuItem[]; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    const all = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      root.current?.querySelector("button")?.focus();
      if (e.key === "Escape") e.stopPropagation();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      all.at((at + (e.key === "ArrowDown" ? 1 : -1)) % all.length)?.focus();
    }
  };
  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button type="button" className="btn btn-bare btn-icon text-soft" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Ellipsis size={18} />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute right-0 z-30 min-w-44 rounded-lg border border-line bg-raised p-1 shadow-[0_12px_32px_rgb(10_16_13/0.18)] ${up ? "bottom-full mb-1" : "top-full mt-1"}`}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={`block w-full rounded-md px-3 py-1.5 text-left hover:bg-sunk focus:bg-sunk focus:outline-none pointer-coarse:py-2.5 ${item.danger ? "text-clay" : ""}`}
              onClick={() => { setOpen(false); item.onSelect(); }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A button that asks once more before doing something that can't be undone. */
export function ConfirmButton({ children, question, confirm, onConfirm, pending }: {
  children: ReactNode; question: ReactNode; confirm: string; onConfirm: () => void; pending?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="btn btn-danger" onClick={() => setAsking(true)}>{children}</button>;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={confirm}>
      <span className="mr-1">{question}</span>
      <button type="button" className="btn btn-danger" disabled={pending} onClick={onConfirm} autoFocus>{confirm}</button>
      <button type="button" className="btn btn-bare" onClick={() => setAsking(false)}>Keep it</button>
    </div>
  );
}

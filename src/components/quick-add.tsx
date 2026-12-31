"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addTask } from "@/app/actions";
import { Dialog, useAct, useToast } from "@/components/ui";
import { clock, duration, inlineDay } from "@/domain/dates";
import { IMPORTANCE } from "@/domain/priority";
import { parseQuickAdd } from "@/domain/quick-add";
import { describeRule } from "@/domain/recurrence";

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  // After ticking something the checkbox keeps focus, and Q should still work there.
  (el.isContentEditable || el.matches("textarea, select, input:not([type=checkbox], [type=radio], [type=button])"));

/** One line in, one task out. Opens with Q or Ctrl+K from anywhere. */
export function QuickAdd({ today, categories }: { today: string; categories: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [plan, setPlan] = useState<boolean | null>(null);
  const [act, pending] = useAct();
  const toast = useToast();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    const show = () => { setPlan(null); setOpen(true); };
    const onKey = (e: KeyboardEvent) => {
      const combo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      const letter = e.key === "q" && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e.target);
      if (!combo && !letter) return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      show();
    };
    window.addEventListener("quick-add", show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("quick-add", show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const found = parseQuickAdd(text, today, categories);
  const { tags, rule, ...rest } = found;
  const onPlan = plan ?? (found.dueDate ? found.dueDate === today : path === "/today");
  const read = [
    found.dueDate && `Due ${inlineDay(found.dueDate, today)}`,
    found.startMin !== undefined && `at ${clock(found.startMin)}`,
    rule && describeRule(rule),
    found.estimateMin && duration(found.estimateMin),
    found.importance && `${IMPORTANCE[found.importance]} importance`,
    categories.find((c) => c.id === found.categoryId)?.name,
    ...tags.map((t) => `#${t}`),
  ].filter(Boolean);

  const submit = (details: boolean) =>
    act(
      () => addTask({ task: { ...rest, tags, rule }, plan: onPlan }),
      (id) => {
        setText("");
        if (details) {
          setOpen(false);
          router.push(`/tasks/${id}`);
        } else toast(onPlan ? "Added to today" : "Added");
      },
    );

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Add a task">
      <form onSubmit={(e) => { e.preventDefault(); if (found.title) submit(false); }}>
        <input
          className="input text-base"
          aria-label="Task"
          placeholder="Finish report fri 90m !high #college"
          value={text}
          maxLength={300}
          data-focus
          onChange={(e) => setText(e.target.value)}
        />
        <p className="mt-2 min-h-11 text-soft" aria-live="polite">
          {read.length ? (
            <>
              <span className="font-medium text-ink">{found.title || "…"}</span> · {read.join(" · ")}
            </>
          ) : (
            <>You can type a date, a time like 7am, a length like 45m, !high, #tag, or &ldquo;every monday&rdquo;.</>
          )}
        </p>
        <label className="mt-2 flex items-center gap-3">
          <input type="checkbox" className="tick" checked={onPlan} onChange={(e) => setPlan(e.target.checked)} />
          Put it on today&rsquo;s plan
        </label>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-bare" disabled={pending || !found.title} onClick={() => submit(true)}>Add and open</button>
          <button className="btn btn-main" disabled={pending || !found.title}>Add task</button>
        </div>
      </form>
    </Dialog>
  );
}

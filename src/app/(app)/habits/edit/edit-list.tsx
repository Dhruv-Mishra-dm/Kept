"use client";

import Link from "next/link";
import { archiveHabit, createHabit, renameHabit } from "@/app/actions";
import { useAct, useToast } from "@/components/ui";

/** Every habit on one page: change a name, open the rest, take one out, add another. */
export function EditList({ habits }: { habits: { id: string; title: string }[] }) {
  const [act, pending] = useAct();
  const toast = useToast();
  return (
    <>
      <p className="mb-3 text-soft">Click a name to change it. Days, reminder and target are under Details.</p>
      <ul className="border-t border-line">
        {habits.map((h) => (
          <li key={h.id} className="flex items-center gap-1 border-b border-line py-1.5">
            <input
              key={h.title}
              className="input min-w-0 border-transparent bg-transparent hover:border-line-strong focus:border-line-strong"
              aria-label={`Name of ${h.title}`}
              defaultValue={h.title}
              maxLength={200}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={(e) => {
                const title = e.target.value.trim();
                if (!title) e.target.value = h.title;
                else if (title !== h.title) act(() => renameHabit({ id: h.id, title }), () => toast("Renamed"));
              }}
            />
            <Link className="btn btn-bare" href={`/habits/${h.id}#edit`} aria-label={`Details of ${h.title}`}>Details</Link>
            <button
              className="btn btn-bare"
              disabled={pending}
              aria-label={`Remove ${h.title}`}
              onClick={() => act(() => archiveHabit({ id: h.id, archived: true }), () => toast("Removed. You can bring it back from Archived."))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          act(() => createHabit({ title: String(new FormData(el).get("title")), kind: "build", schedule: "days" }), () => el.reset());
        }}
      >
        <input className="input" name="title" aria-label="New habit" placeholder="Add a habit for every day" maxLength={200} required />
        <button className="btn btn-main" disabled={pending}>Add</button>
      </form>
    </>
  );
}

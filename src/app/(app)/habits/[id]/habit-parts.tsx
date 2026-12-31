"use client";

import { useRouter } from "next/navigation";
import { archiveHabit, deleteHabit, logHabit } from "@/app/actions";
import { ConfirmButton, Field, useAct, useToast } from "@/components/ui";

export function HabitActions({ id, archived }: { id: string; archived: boolean }) {
  const [act, pending] = useAct();
  const toast = useToast();
  const router = useRouter();
  return (
    <div className="flex flex-wrap gap-2">
      <button className="btn" disabled={pending} onClick={() => act(() => archiveHabit({ id, archived: !archived }), () => toast(archived ? "Active again" : "Archived. The history is kept."))}>
        {archived ? "Make active again" : "Archive"}
      </button>
      <ConfirmButton question="Its whole history goes too." confirm="Delete the habit" pending={pending} onConfirm={() => act(() => deleteHabit({ id }), () => { toast("Deleted"); router.push("/habits"); })}>
        Delete
      </ConfirmButton>
    </div>
  );
}

export function HabitNote({ habitId, day, state, value, note }: {
  habitId: string; day: string; state: "done" | "missed" | "reserve" | null; value: number | null; note: string;
}) {
  const [act, pending] = useAct();
  const toast = useToast();
  if (!state) return <p className="text-soft">Log the habit today to add a note.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const text = String(new FormData(e.currentTarget).get("note"));
        act(() => logHabit({ habitId, day, state, value, note: text }), () => toast("Note saved"));
      }}
    >
      <Field label="Today"><textarea className="input" name="note" defaultValue={note} maxLength={500} /></Field>
      <button className="btn mt-2" disabled={pending}>Save note</button>
    </form>
  );
}

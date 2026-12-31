"use client";

import { saveWeekNote } from "@/app/actions";
import { Field, useAct, useToast } from "@/components/ui";

export function WeekNote({ weekStart, reflection, nextFocus }: { weekStart: string; reflection: string; nextFocus: string }) {
  const [act, pending] = useAct();
  const toast = useToast();
  return (
    <form
      className="space-y-4 border-t border-line pt-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        act(
          () => saveWeekNote({ weekStart, reflection: String(form.get("reflection")), nextFocus: String(form.get("nextFocus")) }),
          () => toast("Review saved"),
        );
      }}
    >
      <Field label="Your own words on this week"><textarea className="input" name="reflection" defaultValue={reflection} maxLength={3000} /></Field>
      <Field label="The one thing to improve next week"><input className="input" name="nextFocus" defaultValue={nextFocus} maxLength={500} /></Field>
      <button className="btn btn-main" disabled={pending}>Save review</button>
    </form>
  );
}

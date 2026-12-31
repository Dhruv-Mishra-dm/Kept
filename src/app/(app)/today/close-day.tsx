"use client";

import { useState } from "react";
import { saveReview, setRest } from "@/app/actions";
import { Choice, Field, useAct, useToast } from "@/components/ui";
import type { TodayData } from "@/server/today";

const SCALE = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: n }));

/** The evening review. Everything is optional: closing with nothing written still counts. */
export function CloseDay({ data }: { data: Pick<TodayData, "day" | "review" | "closed" | "rest" | "isToday"> }) {
  const { day, review, closed, rest, isToday } = data;
  const [act, pending] = useAct();
  const toast = useToast();
  const [open, setOpen] = useState(!isToday);
  const [mood, setMood] = useState<number | null>(review?.mood ?? null);
  const [energy, setEnergy] = useState<number | null>(review?.energy ?? null);
  const which = isToday ? "today" : "this day";

  if (!open) {
    return (
      <section className="min-w-0 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <div>
          <h2 className="h2">{closed ? "Today is closed" : "Done for today?"}</h2>
          <p className="text-soft">
            {closed ? "Your score is stored. You can still correct things until tomorrow night." : "The day ends by itself. Close it if you want to write a few words about it."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!closed && (
            <button className="btn btn-bare" disabled={pending} onClick={() => act(() => setRest({ day, rest: !rest }))}>
              {rest ? "Not a rest day" : "Make it a rest day"}
            </button>
          )}
          <button className="btn" onClick={() => setOpen(true)}>{closed ? "Edit the review" : "Close the day"}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="min-w-0 border-t border-line pt-5" aria-labelledby="close-title">
      <h2 id="close-title" className="h2 mb-4">{closed ? `Your review of ${which}` : isToday ? "Close the day" : "Close this day"}</h2>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const get = (key: string) => String(form.get(key) ?? "");
          act(
            () =>
              saveReview({
                review: { day, mood, energy, moment: get("moment"), wentWell: get("wentWell"), gotInWay: get("gotInWay"), lesson: get("lesson") },
                close: true,
              }),
            (note) => {
              toast(note ?? (closed ? "Review saved" : "Day closed"));
              if (isToday) setOpen(false);
            },
          );
        }}
      >
        <Field label="One moment worth remembering">
          <input className="input" name="moment" maxLength={500} defaultValue={review?.moment} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="What went well?"><textarea className="input" name="wentWell" maxLength={2000} defaultValue={review?.wentWell} /></Field>
          <Field label="What got in the way?"><textarea className="input" name="gotInWay" maxLength={2000} defaultValue={review?.gotInWay} /></Field>
          <Field label="What will you do differently?"><textarea className="input" name="lesson" maxLength={2000} defaultValue={review?.lesson} /></Field>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <Choice label="Mood, low to high" options={SCALE} value={mood} onChange={setMood} />
          <Choice label="Energy, low to high" options={SCALE} value={energy} onChange={setEnergy} />
        </div>
        <div className="flex gap-2">
          <button className="btn btn-main" disabled={pending}>{closed ? "Save the review" : "Close and store the score"}</button>
          {isToday && <button type="button" className="btn btn-bare" onClick={() => setOpen(false)}>Not yet</button>}
        </div>
      </form>
    </section>
  );
}

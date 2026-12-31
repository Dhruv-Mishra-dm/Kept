"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { RunningTimer } from "@/components/shell";
import { followClock } from "@/app/actions";
import { useToast } from "@/components/ui";
import { localDay, sameClock } from "@/domain/dates";
import { notify } from "@/lib/notify";

/**
 * Keeps a tab that stays open for days on the right day. Ticks carry the day they were drawn with,
 * so without this the first tick of the morning would land on yesterday.
 * It also follows the clock of the device, so the day still ends at midnight after travelling.
 */
export function DayWatch({ day, timezone, dayStartHour }: { day: string; timezone: string; dayStartHour: number }) {
  const router = useRouter();
  const asked = useRef(day);
  const followed = useRef("");
  useEffect(() => {
    let left = Date.now();
    let typed = 0;
    const onKey = () => { typed = Date.now(); };
    const check = () => {
      const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (here && here !== followed.current && !sameClock(here, timezone, new Date())) {
        followed.current = here;
        void followClock({ timezone: here }).catch(() => { followed.current = ""; });
        return;
      }
      const now = localDay(new Date(), timezone, dayStartHour);
      // Once for each new day, so a device with a wrong clock does not reload for ever.
      if (now === day || now === asked.current) return;
      // Reloading would throw away a half-written review, so wait for a pause.
      if (Date.now() - typed < 5 * 60_000) return;
      asked.current = now;
      router.refresh();
    };
    const onChange = () => {
      if (document.visibilityState === "hidden") left = Date.now();
      else if (Date.now() - left > 60_000) router.refresh(); // something may have changed on another device
    };
    check();
    const id = setInterval(check, 15_000);
    window.addEventListener("focus", check);
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onChange);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", check);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onChange);
    };
  }, [day, timezone, dayStartHour, router]);
  return null;
}

/** Announces the end of a focus session, whichever page is open. */
export function FocusAlarm({ timer }: { timer: RunningTimer | null }) {
  const toast = useToast();
  const endsAt = timer && timer.pausedAt === null ? timer.startedAt + timer.pausedMs + timer.plannedMin * 60_000 : null;
  useEffect(() => {
    const left = endsAt === null ? 0 : endsAt - Date.now();
    if (left <= 0) return;
    const id = setTimeout(() => {
      toast("Focus time is up");
      notify("Focus time is up");
    }, left);
    return () => clearTimeout(id);
  }, [endsAt, toast]);
  return null;
}

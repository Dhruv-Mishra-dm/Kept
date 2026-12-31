"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui";
import { notify } from "@/lib/notify";

/** Fires at the time of each habit and task while the app is open. Remembers what it already said today. */
export function Reminders({ items, day }: { items: { id: string; title: string; at: string }[]; day: string }) {
  const toast = useToast();
  useEffect(() => {
    const check = () => {
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      let said: string[] = [];
      try { said = JSON.parse(localStorage.getItem("reminded") ?? "[]"); } catch {}
      said = said.filter((k) => k.startsWith(day));
      for (const item of items) {
        const key = `${day}:${item.id}`;
        // Only within the hour, so opening the app at night does not replay the whole day.
        if (item.at > time || said.includes(key) || minutes(time) - minutes(item.at) > 60) continue;
        said.push(key);
        toast(`Reminder: ${item.title}`);
        notify(item.title, `Planned for ${item.at}`);
      }
      localStorage.setItem("reminded", JSON.stringify(said));
    };
    const first = setTimeout(check, 1000);
    const id = setInterval(check, 30_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [items, day, toast]);
  return null;
}
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

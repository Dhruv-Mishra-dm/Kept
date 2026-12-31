import { Capacitor, registerPlugin } from "@capacitor/core";
import type { Ctx } from "@/server/context";
import { type Reminder, upcoming } from "@/server/upcoming";
import { getPeer, nothingToSend } from "./sync";

export interface AlarmState { notifications: boolean; exact: boolean; unrestricted: boolean }
export const Alarms = registerPlugin<{
  /** `synced`: the computer knows every change made here. `swapped`: when the two last spoke. */
  set(list: { items: Reminder[]; synced: boolean; swapped: number }): Promise<void>;
  /** Where to fetch new reminders while the app is closed. */
  follow(computer: { urls: string[]; key: string }): Promise<void>;
  unfollow(): Promise<void>;
  state(): Promise<AlarmState>;
  waiting(): Promise<{ count: number }>;
  allow(): Promise<AlarmState>;
  test(): Promise<void>;
  unrestrict(): Promise<void>;
  openSettings(): Promise<void>;
}>("Alarms");

let sent = "";
/** Hands the list to Android when it has changed. */
export async function planReminders(ctx: Ctx) {
  if (!Capacitor.isNativePlatform()) return;
  const synced = await nothingToSend();
  const swapped = (await getPeer())?.last ?? 0;
  const items = await upcoming(ctx);
  const list = JSON.stringify([items, synced, swapped]);
  if (list === sent) return;
  await Alarms.set({ items, synced, swapped });
  sent = list;
  // Asked at the first reminder, when it is clear what it is for. Android remembers the answer and does not ask again.
  if (items.length && !(await Alarms.state()).notifications) await Alarms.allow();
}

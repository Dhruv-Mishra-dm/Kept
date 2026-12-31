import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useContext, useEffect, useState, useSyncExternalStore } from "react";
import { Section } from "@/components/bits";
import { ConfirmButton, Dialog } from "@/components/ui";
import { db, schema } from "@/db";
import type { Peer } from "@/db/schema";
import { isKey } from "@/lib/seal";
import { Alarms, type AlarmState } from "./reminders";
import { go, Here } from "./router";
import { Away, connect, disconnect, getPeer, sync, syncStatus } from "./sync";

/** Stands in for `src/components/device.tsx`. */
export const QUICK_ADD_HINT = "or tap + to add a new one";
export const REMINDER_HINT = "Rings on this phone, also without internet.";

export function NotificationSettings() {
  const [state, setState] = useState<AlarmState | null>(null);
  const [testing, setTesting] = useState(false);
  useEffect(() => {
    const read = () => void Alarms.state().then(setState, () => {});
    read();
    // Coming back from Android's own settings.
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, []);
  if (!state) return null;
  return (
    <div className="max-w-[65ch] space-y-3">
      <p className="text-soft">Tasks and habits with a time ring on this phone at that time, without internet and with the app closed.</p>
      {state.notifications ? <p>Notifications are on.</p> : (
        <div>
          <p className="mb-2">Notifications are off, so nothing can ring.</p>
          <button className="btn" onClick={async () => { const next = await Alarms.allow(); setState(next); if (!next.notifications) await Alarms.openSettings(); }}>Turn on notifications</button>
        </div>
      )}
      {!state.exact && <p>This phone does not allow exact alarms for Kept, so reminders can be some minutes late. Allow &ldquo;Alarms &amp; reminders&rdquo; for Kept in Android&rsquo;s settings.</p>}
      {!state.unrestricted && (
        <div>
          <p className="mb-2">Android may put Kept to sleep to save battery. That can stop reminders.</p>
          <button className="btn" onClick={() => void Alarms.unrestrict()}>Don&rsquo;t put Kept to sleep</button>
        </div>
      )}
      <div>
        <button className="btn" disabled={testing || !state.notifications} onClick={async () => { await Alarms.test(); setTesting(true); setTimeout(() => setTesting(false), 65_000); }}>Ring a test in one minute</button>
        {testing && <p className="mt-2 text-soft">Lock the phone now. It should ring in one minute.</p>}
      </div>
    </div>
  );
}

/** Keeps in touch with the computer while the app is on the screen, and answers its code. */
export function Live() {
  const [link, setLink] = useState<Link | null>(null);
  useEffect(() => {
    const look = () => void (document.visibilityState === "visible" && sync());
    look();
    const id = setInterval(look, 10_000);
    document.addEventListener("visibilitychange", look);
    const take = (url: string | undefined) => {
      const next = url ? readLink(url) : null;
      if (next) setLink(next);
    };
    // The address that started the app stays the same until it is closed, so look at it only once.
    if (!started) void App.getLaunchUrl().then((launch) => take(launch?.url));
    started = true;
    const opened = App.addListener("appUrlOpen", ({ url }) => take(url));
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", look);
      void opened.then((o) => o.remove());
    };
  }, []);
  return link ? <ConnectDialog key={link.key + link.url} link={link} onClose={() => setLink(null)} /> : <Silent />;
}
let started = false;

/** Says so when reminders are waiting that this phone would not let through. */
function Silent() {
  const [why, setWhy] = useState<"off" | "battery" | null>(null);
  const { pathname } = useContext(Here);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const look = async () => {
      const [state, { count }] = await Promise.all([Alarms.state(), Alarms.waiting()]);
      setWhy(!count ? null : !state.notifications ? "off" : !state.unrestricted && !localStorage.getItem("batteryAsked") ? "battery" : null);
    };
    void look();
    // Coming back from Android's question or its settings.
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [pathname]);
  if (!why) return null;
  const later = () => { localStorage.setItem("batteryAsked", "1"); setWhy(null); };
  return (
    <div role="alert" className="fixed inset-x-4 bottom-[calc(8.75rem+env(safe-area-inset-bottom))] z-20 rounded-xl border border-line bg-raised p-4 shadow-[0_12px_32px_rgb(10_16_13/0.18)]">
      <p className="font-medium">{why === "off" ? "Reminders can\u2019t ring" : "Keep reminders on time"}</p>
      <p className="mt-0.5 text-soft">{why === "off" ? "Notifications for Kept are turned off on this phone." : "To save battery, Android may stop Kept while it is closed. Allow it to keep running."}</p>
      <div className="mt-3 flex justify-end gap-2">
        {why === "battery" && <button className="btn btn-bare" onClick={later}>Not now</button>}
        {why === "off" ? <button className="btn btn-main" onClick={turnOn}>Turn on</button>
          : <button className="btn btn-main" onClick={() => { later(); void Alarms.unrestrict(); }}>Allow</button>}
      </div>
    </div>
  );
}
/** Android asks only once or twice. After that, only its own settings help. */
const turnOn = async () => {
  if (!(await Alarms.allow()).notifications) await Alarms.openSettings();
};

interface Link { url: string; key: string }
/** Any website can open an address like this, so it must point into the home network, and the person is always asked. */
function readLink(address: string): Link | null {
  const query = new URL(address).searchParams;
  const [url, key] = [query.get("to") ?? "", query.get("key") ?? ""];
  const home = /^http:\/\/(10\.\d+|192\.168|172\.(1[6-9]|2\d|3[01])|169\.254)\.\d+\.\d+:\d+$/;
  return address.startsWith("kept://connect") && home.test(url) && isKey(key) ? { url, key } : null;
}

function ConnectDialog({ link, onClose }: { link: Link; onClose: () => void }) {
  const [own, setOwn] = useState<number | null>(null);
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    void (async () => {
      if ((await getPeer())?.key === link.key) { setAgain(true); return setOwn(0); }
      const { tasks, habits } = schema;
      setOwn((await db.$count(tasks)) + (await db.$count(habits)));
    })();
  }, [link]);
  const start = async () => {
    setBusy(true);
    setError("");
    try {
      await connect({ key: link.key, urls: [link.url] });
      onClose();
      await go("/today", { replace: true });
    } catch (e) {
      console.error(e);
      setError(e instanceof Away && e.refused ? "This code is no longer valid. Scan the one that Kept on your computer shows now."
        : "Your computer did not answer. Are both on the same Wi-Fi, and is Kept open on the computer?");
      setBusy(false);
    }
  };
  if (own === null) return null;
  return (
    <Dialog open onClose={onClose} title={again ? "Find your computer again?" : "Connect to your computer?"}>
      <p>{again ? `Kept looks for your computer at ${new URL(link.url).hostname} and swaps what the two have missed. Nothing on this phone is replaced.`
        : `Everything in Kept on the computer at ${new URL(link.url).hostname} is copied to this phone. After that, the two share every change.`}</p>
      {own > 0 && <p className="mt-3 font-medium">This phone already has {own} {own === 1 ? "task or habit" : "tasks and habits"}. The copy replaces {own === 1 ? "it" : "them"}.</p>}
      {error && <p className="mt-3 text-clay" role="alert">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button className="btn btn-bare" disabled={busy} onClick={onClose}>Not now</button>
        <button className="btn btn-main" disabled={busy} onClick={start}>{busy ? "Copying\u2026" : own > 0 ? "Replace and connect" : "Connect"}</button>
      </div>
    </Dialog>
  );
}

export function ConnectSettings() {
  const { trouble, busy } = useSyncExternalStore(syncStatus.subscribe, syncStatus.get);
  const [peer, setPeer] = useState<Peer | null>();
  useEffect(() => void getPeer().then(setPeer), [busy]);
  return (
    <Section id="computer" title="Computer" text="Everything you do here also appears in Kept on your computer, and the other way round. The two find each other on the same Wi-Fi. Away from it, changes wait.">
      {peer === undefined ? <span /> : !peer ? (
        <p>Not connected. On the computer, open Kept, go to Settings, then Phone, and scan the code there with this phone&rsquo;s camera.</p>
      ) : (
        <div className="space-y-3">
          <p>Last in sync {new Date(peer.last ?? 0).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.</p>
          {trouble === "away" && <p className="text-soft">The computer can&rsquo;t be reached right now. That is fine: changes are swapped as soon as both are on the same Wi-Fi and Kept is open there. If it stays like this at home, scan the code on the computer again.</p>}
          {trouble === "refused" && <p role="alert">The computer no longer knows this phone. Scan the code in its Settings again.</p>}
          {trouble === "failed" && <p role="alert">The last try went wrong. Nothing is lost, and it tries again by itself.</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={busy} onClick={() => void sync()}>{busy ? "Syncing\u2026" : "Sync now"}</button>
            <ConfirmButton question="This phone keeps its copy, but the two stop sharing changes." confirm="Disconnect" onConfirm={async () => { await disconnect(); setPeer(null); }}>Disconnect</ConfirmButton>
          </div>
        </div>
      )}
    </Section>
  );
}

export function DataSettings() {
  return <Section id="data" title="Your data" text="Everything is kept on this phone. Nothing is sent anywhere, except to your own computer if you connect it."><span /></Section>;
}

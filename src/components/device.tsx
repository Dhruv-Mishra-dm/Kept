"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { encode } from "uqr";
import { getPhone, setPhone } from "@/app/phone-actions";
import { Section } from "@/components/bits";
import { ConfirmButton, useAct } from "@/components/ui";

/** The parts of the app that differ between computer and phone. The phone app has its own version: phone/src/device.tsx. */
export const QUICK_ADD_HINT = "or press Q to add a new one";
export const REMINDER_HINT = "Rings on your phone if it is connected. On this computer only while the app is open.";

const nothing = () => () => {};

export function NotificationSettings() {
  const [asked, setAsked] = useState<string | null>(null);
  const known = useSyncExternalStore(nothing, () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission), () => "default");
  const permission = asked ?? known;
  return (
    <>
      <p className="mb-2 max-w-[65ch] text-soft">For habit reminders and when the focus timer ends. On this computer they work only while the app is open. A connected phone rings by itself.</p>
      {permission === "granted" ? <p>On for this browser.</p>
        : permission === "denied" ? <p>Blocked for this browser. Allow them in the browser&rsquo;s settings for this site.</p>
        : permission === "unsupported" ? <p>This browser doesn&rsquo;t support them.</p>
        : <button className="btn" onClick={async () => setAsked(await Notification.requestPermission())}>Turn on notifications</button>}
    </>
  );
}

/** Shows what a phone has changed within a few seconds. */
export function Live() {
  const router = useRouter();
  useEffect(() => {
    let seen: number | null = null;
    const look = async () => {
      if (document.visibilityState === "hidden") return;
      const now = await fetch("/api/news").then((r) => r.json(), () => null) as number | null;
      if (now === null) return;
      if (seen !== null && now !== seen) router.refresh();
      seen = now;
    };
    void look();
    const id = setInterval(look, 4000);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", look);
    };
  }, [router]);
  return null;
}

export function ConnectSettings() {
  const [phone, setLink] = useState<Awaited<ReturnType<typeof getPhone>>>();
  const [shown, setShown] = useState(false);
  const [act, pending] = useAct();
  useEffect(() => {
    const read = () => void getPhone().then(setLink, () => {});
    read();
    const id = setInterval(read, 5000);
    return () => clearInterval(id);
  }, []);
  const set = (on: boolean) => act(() => setPhone({ on }), async () => { setShown(on); setLink(await getPhone()); });
  return (
    <Section id="phone" title="Phone" text="Kept on your Android phone, with everything from here. It works without internet, and reminders ring there even when the app is closed. The two find each other on your own Wi-Fi while Kept is open here.">
      {phone === undefined ? <p className="text-soft">Looking&hellip;</p>
        : !phone ? <button className="btn" disabled={pending} onClick={() => set(true)}>Connect a phone</button>
        : (
          <div className="space-y-4">
            <p>{phone.last ? `Last in sync ${new Date(phone.last).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.` : "No phone has connected yet."}</p>
            {(shown || !phone.last) && (
              <div className="flex flex-wrap items-start gap-5">
                <Code text={phone.code} />
                <ol className="max-w-[38ch] list-decimal space-y-2 pl-5">
                  <li>Put the phone on the same Wi-Fi as this computer.</li>
                  <li>Point the phone&rsquo;s camera at this code and open the address it shows.</li>
                  <li>Download the app there, then tap Connect.</li>
                  {!phone.app && <li>The phone app is missing on this computer. It belongs in the folder &ldquo;data&rdquo;, as kept.apk.</li>}
                </ol>
                <p className="basis-full text-soft">This code opens all your data. Let only your own phone see it.</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {phone.last && <button className="btn" onClick={() => setShown(!shown)}>{shown ? "Hide the code" : "Show the code"}</button>}
              <ConfirmButton question="The phone keeps its copy, but the two stop sharing changes." confirm="Disconnect" pending={pending} onConfirm={() => set(false)}>Disconnect</ConfirmButton>
            </div>
          </div>
        )}
    </Section>
  );
}

function Code({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 3 });
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-56 rounded-lg" shapeRendering="crispEdges" role="img" aria-label="Code for the phone's camera">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export function DataSettings() {
  return (
    <Section id="data" title="Your data" text="Everything is kept in one file on this computer. Nothing is sent anywhere, except to a phone that you connect.">
      <div className="flex flex-wrap gap-2">
        <a className="btn" href="/api/export" download>Export everything (JSON)</a>
        <a className="btn" href="/api/export?format=csv" download>Export tasks (CSV)</a>
      </div>
    </Section>
  );
}

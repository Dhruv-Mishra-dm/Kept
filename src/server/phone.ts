/**
 * The door for the phone: a second, very small server that other devices on the same Wi-Fi can reach. It is closed
 * until someone connects a phone in Settings. The app itself stays reachable from this computer only.
 *
 * Without the key from the QR code there is nothing to get here but the phone app itself.
 */
import { createSocket } from "node:dgram";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { hostname, networkInterfaces } from "node:os";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { newKey, open, seal } from "@/lib/seal";
import { ownerCtx } from "./owner";
import { answer, type Answer, type Copy, copyOf, type Offer } from "./sync";
import { type Reminder, upcoming } from "./upcoming";

const { syncState } = schema;
const PORT = Number(process.env.PHONE_PORT ?? 3211);
const APP = "data/kept.apk";
const MOST = 32 * 1024 * 1024;

export type Question = { ask: "copy" } | { ask: "swap"; offer: Offer } | { ask: "reminders" };
export type Reply = { urls: string[] } & ({ copy: Copy } | { answer: Answer } | { reminders: Reminder[] });

// Next.js can load this file more than once, but there is only one door.
const store = globalThis as unknown as { keptDoor?: Promise<Server>; keptNews?: number };

const peer = async () => (await db.query.syncState.findFirst())?.peer ?? null;
/** Goes up each time a phone has changed something here. */
export const news = () => store.keptNews ?? 0;

/** Opens the door if a phone is connected. Safe to repeat. */
export async function openDoor() {
  if (!(await peer())) return;
  store.keptDoor ??= new Promise((resolve, reject) => {
    const server = createServer((req, res) => void handle(req, res).catch((error) => {
      console.error(error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }));
    server.once("error", reject);
    server.listen(PORT, "0.0.0.0", () => resolve(server));
  });
  await store.keptDoor.catch((error) => {
    store.keptDoor = undefined;
    throw error;
  });
}

export async function connectPhone() {
  if (!(await peer())) await db.update(syncState).set({ peer: { key: newKey() } });
  await openDoor();
}

/** Forgets the key as well, so a phone that was connected has to scan a new code. */
export async function disconnectPhone() {
  await db.update(syncState).set({ peer: null });
  const server = await store.keptDoor;
  store.keptDoor = undefined;
  server?.close();
  server?.closeAllConnections();
}

export async function phoneLink() {
  const p = await peer();
  return p && { code: `${(await addresses())[0]}/#${p.key}`, last: p.last ?? null, app: existsSync(APP) };
}

/** Where the phone can find this computer, best guess first. */
async function addresses(): Promise<string[]> {
  const mine = Object.values(networkInterfaces()).flatMap((list) => list ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => i.address);
  // Which address would be used to go online? Nothing is sent to find out.
  const used = await new Promise<string>((resolve) => {
    const socket = createSocket("udp4");
    socket.once("error", () => resolve(""));
    socket.connect(53, "9.9.9.9", () => { resolve(socket.address().address); socket.close(); });
  });
  const found = mine.includes(used) ? used : (mine.find((a) => /^(192\.168|10)\./.test(a)) ?? mine[0] ?? "127.0.0.1");
  return [`http://${found}:${PORT}`, `http://${hostname().toLowerCase()}.local:${PORT}`];
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const path = req.url?.split("?")[0];
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "GET" && path === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).end(PAGE);
  } else if (req.method === "GET" && path === "/kept.apk" && existsSync(APP)) {
    res.writeHead(200, { "Content-Type": "application/vnd.android.package-archive", "Content-Length": statSync(APP).size, "Content-Disposition": 'attachment; filename="kept.apk"' });
    createReadStream(APP).on("error", () => res.destroy()).pipe(res);
  } else if (req.method === "POST" && path === "/sync") {
    await sync(req, res);
  } else {
    res.writeHead(404).end();
  }
}

async function sync(req: IncomingMessage, res: ServerResponse) {
  const p = await peer();
  let body = "";
  req.setEncoding("latin1");
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MOST) return void res.writeHead(413, { Connection: "close" }).end();
  }
  let question: Question;
  try {
    question = await open<Question>(p!.key, "question", body);
  } catch {
    return void res.writeHead(403).end(); // not the phone that scanned the code
  }
  const urls = await addresses();
  let reply: Reply;
  if (question.ask === "copy") {
    await ownerCtx();
    reply = { urls, copy: await db.transaction(copyOf) };
  } else if (question.ask === "swap") {
    reply = { urls, answer: await answer(await ownerCtx(), question.offer) };
    if (question.offer.changes.length) store.keptNews = news() + 1;
  } else if (question.ask === "reminders") {
    reply = { urls, reminders: await upcoming(await ownerCtx()) };
  } else {
    return void res.writeHead(400).end(); // a newer phone app than this computer knows
  }
  // Only if this is still the phone's key: someone may have pressed Disconnect in the meantime.
  await db.update(syncState).set({ peer: sql`json_set(${syncState.peer}, '$.last', ${Date.now()})` }).where(sql`json_extract(${syncState.peer}, '$.key') = ${p!.key}`);
  res.writeHead(200, { "Content-Type": "text/plain" }).end(await seal(p!.key, body.slice(0, 16), reply));
}

// The key stays in the part of the address after "#", which a browser never sends.
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Kept on your phone</title>
<style>
  body{font:18px/1.5 system-ui;margin:0;padding:2rem 1.25rem;background:#f7f8f6;color:#14201b;max-width:28rem}
  h1{font-size:1.6rem;margin:0 0 1.5rem}h2{font-size:1.05rem;margin:1.75rem 0 .25rem}p{margin:.25rem 0 .75rem;color:#4d5a54}
  a{display:block;text-align:center;padding:.9rem;border-radius:.6rem;background:#14201b;color:#fff;text-decoration:none;font-weight:600}
  @media(prefers-color-scheme:dark){body{background:#0f1513;color:#e9eeeb}p{color:#a3afa9}a{background:#e9eeeb;color:#14201b}}
</style>
<h1>Kept on your phone</h1>
<div id="ok">
  <h2>1. Get the app</h2><p>Open the file when it has arrived. Android asks whether this browser may install apps. Allow it.</p><a href="/kept.apk">Download Kept</a>
  <h2>2. Connect it</h2><p>This opens Kept and copies everything from your computer.</p><a id="go" href="#">Connect this phone</a>
</div>
<p id="no" hidden>Scan the code in Kept on your computer again. This address is not complete.</p>
<script>
  var key=location.hash.slice(1);
  if(key)document.getElementById("go").href="kept://connect?to="+encodeURIComponent(location.origin)+"&key="+encodeURIComponent(key);
  else{document.getElementById("ok").hidden=true;document.getElementById("no").hidden=false}
</script></html>`;

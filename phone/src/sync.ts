import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Peer } from "@/db/schema";
import { open, seal } from "@/lib/seal";
import type { Question, Reply } from "@/server/phone";
import { becomeCopy, lastSeq, swap } from "@/server/sync";
import { ownerCtx } from "@/server/owner";
import { Alarms } from "./reminders";
import { refresh } from "./router";

const { syncState } = schema;
const DAY = 24 * 60 * 60_000;

export const getPeer = async () => (await db.query.syncState.findFirst())?.peer ?? null;

/** True when the computer knows about every change made on this phone. */
export async function nothingToSend() {
  const peer = await getPeer();
  return !!peer && (peer.sent ?? 0) >= (await lastSeq(db));
}

export class Away extends Error {
  constructor(readonly refused: boolean) {
    super(refused ? "The computer did not accept this phone." : "The computer cannot be reached.");
  }
}

type Known = Pick<Peer, "key" | "urls">;
type Asked<Q extends Question> = Extract<Reply, Q extends { ask: "copy" } ? { copy: unknown } : { answer: unknown }>;

async function ask<Q extends Question>({ key, urls = [] }: Known, question: Q): Promise<Asked<Q>> {
  const body = await seal(key, "question", question);
  let refused = false;
  for (const url of urls) {
    // Android's own connection, because a web page is not allowed to talk to an address without a certificate.
    const res = await CapacitorHttp.post({ url: `${url}/sync`, headers: { "Content-Type": "text/plain" }, data: body, responseType: "text", connectTimeout: 4000, readTimeout: 60_000 }).catch(() => null);
    if (res?.status === 200) return open<Asked<Q>>(key, body.slice(0, 16), res.data);
    refused ||= res?.status === 403;
  }
  throw new Away(refused);
}

/** What Settings shows. */
export interface State { trouble: "away" | "refused" | "failed" | null; busy: boolean }
let state: State = { trouble: null, busy: false };
const listeners = new Set<() => void>();
export const syncStatus = {
  get: () => state,
  subscribe: (listener: () => void) => { listeners.add(listener); return () => void listeners.delete(listener); },
};
function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

// One conversation at a time.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = last.then(work);
  last = mine.catch(() => {});
  return mine;
}

let waitingTurn: Promise<void> | null = null;
/** Swaps changes with the computer, if there is one and it can be reached. Never throws. */
export const sync = () => (waitingTurn ??= inTurn(tryRound).finally(() => { waitingTurn = null; }));

async function round(peer: Known, full = false): Promise<void> {
  let urls: string[] = [];
  const { news, same } = await swap(await ownerCtx(), async (offer) => {
    const reply = await ask(peer, { ask: "swap", offer });
    urls = reply.urls;
    return reply.answer;
  }, full);
  await remember({ key: peer.key, urls });
  set({ trouble: null });
  if (news) await refresh();
  // A safety net. It should never be needed, so once a day is enough.
  if (same || full || Date.now() - Number(localStorage.getItem("fullSync") ?? 0) < DAY) return;
  localStorage.setItem("fullSync", String(Date.now()));
  await round(peer, true);
}

async function tryRound() {
  const peer = await getPeer();
  if (!peer) return;
  set({ busy: true });
  try {
    await round(peer);
  } catch (error) {
    if (!(error instanceof Away)) console.error(error);
    set({ trouble: error instanceof Away ? (error.refused ? "refused" : "away") : "failed" });
  } finally {
    set({ busy: false });
  }
}

/** The computer can get another address any day. */
async function remember({ key, urls }: Required<Known>) {
  const peer = await getPeer();
  if (!peer) return; // disconnected in the meantime
  if (JSON.stringify(peer.urls) !== JSON.stringify(urls)) await db.update(syncState).set({ peer: { ...peer, urls } });
  if (Capacitor.isNativePlatform()) await Alarms.follow({ key, urls });
}

let waiting: ReturnType<typeof setTimeout> | undefined;
/** Called after every redraw: hands over a change soon after it was made. */
export async function syncSoon() {
  if (!(await getPeer()) || (await nothingToSend())) return;
  clearTimeout(waiting);
  waiting = setTimeout(() => void sync(), 1500);
}

/**
 * The first time, this replaces what is on the phone with what is on the computer. If it is the same computer again,
 * perhaps at a new address, nothing is replaced: the two only swap what they missed.
 */
export const connect = (to: Known) => inTurn(async () => {
  if ((await getPeer())?.key === to.key) return round(to);
  const reply = await ask(to, { ask: "copy" });
  await becomeCopy(reply.copy, { key: to.key, urls: reply.urls });
  await remember({ key: to.key, urls: reply.urls });
  set({ trouble: null });
  await refresh();
});

export const disconnect = () => inTurn(async () => {
  await db.update(syncState).set({ peer: null }).where(eq(syncState.id, 1));
  if (Capacitor.isNativePlatform()) await Alarms.unfollow();
});

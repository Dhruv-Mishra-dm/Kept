import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { connect as dial, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrateTestDb } from "./testing";
import { newKey, open, seal } from "@/lib/seal";

const PORT = 20_000 + (process.pid % 20_000);
const URL = `http://127.0.0.1:${PORT}`;
let phone: typeof import("./phone");
let tasks: typeof import("./tasks");
let owner: typeof import("./owner");
let key = "";

beforeAll(async () => {
  await migrateTestDb();
  process.env.PHONE_PORT = String(PORT);
  process.chdir(mkdtempSync(join(tmpdir(), "kept-door-"))); // no app file here
  [phone, tasks, owner] = await Promise.all([import("./phone"), import("./tasks"), import("./owner")]);
});
afterAll(() => phone.disconnectPhone());

const post = (body: string) => fetch(`${URL}/sync`, { method: "POST", body });
async function ask(question: unknown, with_ = key) {
  const body = await seal(with_, "question", question);
  const res = await post(body);
  return { status: res.status, reply: res.status === 200 ? await open<Record<string, never>>(with_, body.slice(0, 16), await res.text()) : null };
}

describe("the door for the phone", () => {
  it("is closed until a phone is connected", async () => {
    await phone.openDoor();
    await expect(fetch(URL)).rejects.toThrow();
    expect(await phone.phoneLink()).toBeNull();
  });

  it("gives a stranger nothing but the page with the app", async () => {
    await phone.connectPhone();
    key = (await phone.phoneLink())!.code.split("#")[1];
    await tasks.createTask(await owner.ownerCtx(), { title: "A secret plan", importance: 2 });
    const page = await (await fetch(URL)).text();
    expect(page).toContain("Connect this phone");
    expect(page).not.toContain(key);
    for (const path of ["/today", "/api/export", "/kept.apk", "/kept.db", "/../data/kept.db", "/%2e%2e/data/kept.db", "//", "/sync"]) expect((await fetch(URL + path)).status, path).toBe(404);
    for (const body of ["", "x", "{}", randomBytes(400).toString("base64url"), await seal(newKey(), "question", { ask: "copy" }), await seal(key, "another purpose", { ask: "copy" })]) {
      const res = await post(body);
      expect([res.status, await res.text()]).toEqual([403, ""]);
    }
    for (const method of ["PUT", "DELETE", "OPTIONS"]) expect((await fetch(URL + "/sync", { method })).status).toBe(404);
    // Not even HTTP.
    await new Promise<void>((done) => { const s = dial(PORT, "127.0.0.1", () => s.write("\0\xff nonsense\r\n\r\n")); s.on("close", () => done()); s.on("error", () => {}); s.resume(); });
    expect((await fetch(URL)).status).toBe(200);
  });

  it("refuses more than it can hold, and stays open", async () => {
    const big = "A".repeat(33 * 1024 * 1024);
    expect(await post(big).then((r) => r.status, () => 413)).toBe(413);
    expect((await ask({ ask: "reminders" })).status).toBe(200);
  });

  it("answers the phone, and the answer opens only for its own question", async () => {
    const { reply } = await ask({ ask: "copy" });
    expect(JSON.stringify(reply)).toContain("A secret plan");
    const body = await seal(key, "question", { ask: "reminders" });
    const answer = await (await post(body)).text();
    expect(answer).not.toContain("secret");
    await expect(open(key, "someone-elses-id", answer)).rejects.toThrow();
  });

  it("a wrong question from the right phone changes nothing", async () => {
    for (const question of [null, 5, {}, { ask: "swap" }, { ask: "swap", offer: { since: 0, scoresSince: 0, changes: [{ t: "tasks", k: "nonsense", row: {}, at: {} }] } }]) {
      expect((await ask(question)).status).not.toBe(200);
    }
    expect((await ask({ ask: "copy" })).status).toBe(200);
    expect((await tasks.listTasks(await owner.ownerCtx(), { view: "open" }))).toHaveLength(1);
  });

  it("forgets the key on Disconnect, and a new code has a new one", async () => {
    await phone.disconnectPhone();
    await expect(fetch(URL)).rejects.toThrow();
    await phone.connectPhone();
    expect((await ask({ ask: "copy" })).status).toBe(403);
    expect((await phone.phoneLink())!.code.split("#")[1]).not.toBe(key);
    await phone.disconnectPhone();
  });

  it("says so when something else uses the port, and can be tried again", async () => {
    const other = createServer().listen(PORT, "0.0.0.0");
    await new Promise((r) => other.once("listening", r));
    await expect(phone.connectPhone()).rejects.toMatchObject({ code: "EADDRINUSE" });
    await new Promise((r) => other.close(r));
    await phone.connectPhone();
    expect((await fetch(URL)).status).toBe(200);
  });
});

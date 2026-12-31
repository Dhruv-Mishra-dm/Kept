/**
 * Keeps two copies of the database the same, without a server in between that knows better.
 *
 * Triggers note when each field was changed. Devices swap the rows that changed, and for every field the
 * latest change wins. Work the app does by itself (marking a repeat as missed, filling today's plan) counts as
 * older than any edit by a person, so it can never undo a tick made on the other device.
 */
import { and, asc, eq, gt, inArray, isNotNull, lte, or, type SQL, sql } from "drizzle-orm";
import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { type Db, db, schema, type Tx } from "@/db";
import type { Peer } from "@/db/schema";
import type { Day } from "@/domain/dates";
import type { Ctx } from "./context";
import { rescore, storeScore } from "./score";

const { dailyScores, syncCells, syncState } = schema;
type Q = Db | Tx;

/**
 * Tables that are shared, with what makes a row the same row on both sides, and the columns that stay out of it.
 * Not shared: stored scores, which each device works out from the same facts.
 */
const SHARED: { table: SQLiteTable; key: string[]; own?: string[] }[] = [
  { table: schema.settings, key: ["user_id"], own: ["settled_through", "created_at", "timezone"] }, // each device follows its own clock
  { table: schema.categories, key: ["id"] },
  { table: schema.tags, key: ["id"] },
  { table: schema.goals, key: ["id"] },
  { table: schema.milestones, key: ["id"] },
  { table: schema.goalLogs, key: ["id"] },
  { table: schema.series, key: ["id"] },
  { table: schema.tasks, key: ["id"] },
  { table: schema.taskTags, key: ["task_id", "tag_id"] },
  { table: schema.subtasks, key: ["id"] },
  { table: schema.days, key: ["user_id", "day"] },
  { table: schema.planItems, key: ["id"] },
  { table: schema.habits, key: ["id"] },
  { table: schema.habitLogs, key: ["habit_id", "day"], own: ["id", "created_at"] },
  { table: schema.focusSessions, key: ["id"] },
  { table: schema.distractions, key: ["id"] },
  { table: schema.metrics, key: ["id"] },
  { table: schema.metricLogs, key: ["metric_id", "day"] },
  { table: schema.xpEvents, key: ["user_id", "key"], own: ["id", "created_at"] },
  { table: schema.achievements, key: ["user_id", "key"], own: ["created_at"] },
  { table: schema.weeklyReviews, key: ["user_id", "week_start"] },
];
const TABLES = new Map(
  SHARED.map(({ table, key, own = [] }) => {
    const { name, columns } = getTableConfig(table);
    const all = columns.map((c) => c.name);
    return [name, { name, key, all, watched: all.filter((c) => !key.includes(c) && !own.includes(c)) }] as const;
  }),
);
type Table = NonNullable<ReturnType<typeof TABLES.get>>;

// ---- Noting changes

const NOW = "cast((julianday('now') - 2440587.5) * 86400000 as integer)";

/** Runs at every start. Creates the triggers anew if they do not fit the tables of this version. */
export async function installSync() {
  await db.insert(syncState).values({ id: 1, device: crypto.randomUUID() }).onConflictDoNothing();
  // Left over from a crash in the middle of a write that was not a transaction. Costs nothing to be sure.
  await db.update(syncState).set({ mode: 0 });
  const wanted: string[] = [];
  for (const t of TABLES.values()) {
    const pk = (row: string) => `json_array(${t.key.map((k) => `${row}."${k}"`).join(", ")})`;
    const tick = `update sync_state set clock = max(clock + 1, ${NOW});`;
    const mode = "(select mode from sync_state)";
    // A copy that a repeat makes of itself is as old as what it was copied from: whoever has the newest version makes the better copy.
    const copied =
      t.name === "tasks"
        ? `coalesce((select max(c.at) from sync_cells c where c.tbl = 'tasks' and c.pk = (select json_array(p.id) from tasks p
            where p.series_id = new.series_id and p.occurrence_date < new.occurrence_date order by p.occurrence_date desc limit 1)), 1)`
        : "1";
    const steps = [
      `drop trigger if exists sync_${t.name}_added`,
      `create trigger sync_${t.name}_added after insert on ${t.name} when ${mode} <> 2 begin
        ${tick}
        delete from sync_cells where tbl = '${t.name}' and pk = ${pk("new")} and col <> '-';
        insert into sync_cells (tbl, pk, col, at, by)
          select '${t.name}', ${pk("new")}, '*', case mode when 1 then ${copied} else clock end, device from sync_state;
      end`,
      `drop trigger if exists sync_${t.name}_deleted`,
      `create trigger sync_${t.name}_deleted after delete on ${t.name} when ${mode} <> 2 begin
        ${tick}
        delete from sync_cells where tbl = '${t.name}' and pk = ${pk("old")};
        insert into sync_cells (tbl, pk, col, at, by) select '${t.name}', ${pk("old")}, '-', clock, device from sync_state;
      end`,
      `drop trigger if exists sync_${t.name}_changed`,
    ];
    if (t.watched.length) {
      const changed = t.watched.map((c) => `select '${c}' as col where old."${c}" is not new."${c}"`).join(" union all ");
      // What the app changes by itself gets the time of what was there before, only just newer. So every device hears of
      // it, and any later edit by a person still wins. This needs the app to come to the same value on every device.
      const before = `(select max(at) from sync_cells where tbl = '${t.name}' and pk = ${pk("new")} and col in (c.col, '*'))`;
      steps.push(`create trigger sync_${t.name}_changed after update on ${t.name} when ${mode} <> 2 begin
        ${tick}
        insert into sync_cells (tbl, pk, col, at, by)
          select '${t.name}', ${pk("new")}, c.col || '~', iif(s.mode = 1, coalesce(${before}, 0), s.clock), iif(s.mode = 1, '~', s.device)
          from sync_state s join (${changed}) c;
        delete from sync_cells where tbl = '${t.name}' and pk = ${pk("new")} and col in (${changed});
        update sync_cells set col = rtrim(col, '~') where tbl = '${t.name}' and pk = ${pk("new")} and col like '%~';
      end`);
    }
    wanted.push(...steps);
  }
  const there = new Set((await db.all<Value[] | Record<string, Value>>(sql`select sql from sqlite_master where type = 'trigger'`)).map((r) => inOrder(r)[0]));
  if (wanted.every((step) => step.startsWith("drop") || there.has(step.replace("create trigger", "CREATE TRIGGER")))) return;
  await db.transaction(async (tx) => {
    for (const step of wanted) await tx.run(sql.raw(step));
  });
}

// ---- Swapping changes

type Value = string | number | null;
type Stamp = [at: number, by: string];
type Stamps = Record<string, Stamp>;
/** A row as it is now (null if deleted), with the time of every change that is known. */
export interface Change { t: string; k: string; row: Record<string, Value> | null; at: Stamps }

const NEVER: Stamp = [0, ""];
const newer = (a: Stamp, b: Stamp) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
const latest = (a: Stamp, b: Stamp) => (newer(b, a) ? b : a);
const id = sql.identifier;
const list = (parts: SQL[]) => sql.join(parts, sql`, `);
const isRow = (t: Table, k: string) => {
  const values = JSON.parse(k) as Value[];
  return sql.join(t.key.map((c, i) => sql`${id(c)} = ${values[i]}`), sql` and `);
};

/** The two database drivers return a row as a list or as an object. */
const inOrder = (row: Value[] | Record<string, Value>) => (Array.isArray(row) ? row : Object.values(row));
const named = (t: Table, row: Value[] | Record<string, Value>): Record<string, Value> => {
  const values = inOrder(row);
  return Object.fromEntries(t.all.map((c, i) => [c, values[i]]));
};
const columnsOf = (t: Table) => list(t.all.map((c) => sql`${id(c)}`));

async function readRow(q: Q, t: Table, k: string) {
  const [row] = await q.all<Value[] | Record<string, Value>>(sql`select ${columnsOf(t)} from ${id(t.name)} where ${isRow(t, k)}`);
  return row ? named(t, row) : null;
}

/** Many at once: asking for each row by itself takes the phone minutes after a year. */
async function readRows(q: Q, t: Table, keys: string[]) {
  const pk = sql`json_array(${list(t.key.map((c) => sql`${id(c)}`))})`;
  const found = new Map<string, Record<string, Value>>();
  for (let i = 0; i < keys.length; i += 500) {
    for (const row of await q.all<Value[] | Record<string, Value>>(sql`select ${columnsOf(t)}, ${pk} as pk from ${id(t.name)} where ${pk} in (select value from json_each(${JSON.stringify(keys.slice(i, i + 500))}))`)) {
      found.set(String(inOrder(row).at(-1)), named(t, row));
    }
  }
  return found;
}

async function readStamps(q: Q, t: string, keys: string[]) {
  const found = new Map<string, Stamps>(keys.map((k) => [k, {}]));
  for (let i = 0; i < keys.length; i += 500) {
    for (const c of await q.select().from(syncCells).where(and(eq(syncCells.tbl, t), inArray(syncCells.pk, keys.slice(i, i + 500))))) {
      found.get(c.pk)![c.col] = [c.at, c.by];
    }
  }
  return found;
}

export const lastSeq = async (q: Q) => (await q.select({ seq: sql<number>`coalesce(max(${syncCells.seq}), 0)` }).from(syncCells))[0].seq;

/** Every row changed after `since`, which is a place in this device's own list of changes. */
export async function changesSince(q: Q, since: number): Promise<Change[]> {
  const touched = await q.selectDistinct({ t: syncCells.tbl, k: syncCells.pk }).from(syncCells).where(gt(syncCells.seq, since));
  const out: Change[] = [];
  for (const [name, rows] of Map.groupBy(touched, (r) => r.t)) {
    const t = TABLES.get(name);
    if (!t) continue; // a table from another version of the app
    const keys = rows.map((r) => r.k);
    const [stamps, found] = [await readStamps(q, name, keys), await readRows(q, t, keys)];
    for (const k of keys) out.push({ t: name, k, row: found.get(k) ?? null, at: stamps.get(k)! });
  }
  return out;
}

/** Takes in changes from another device. Safe to repeat, and in any order. Returns the days that look different now. */
async function apply(tx: Tx, changes: Change[]): Promise<Set<Day>> {
  const days = new Set<Day>();
  await tx.run(sql`pragma defer_foreign_keys = on`);
  await tx.update(syncState).set({ mode: 2 });
  const byTable = Map.groupBy(changes, (c) => c.t);
  // In this order a deleted habit takes its ticks along, as it does on the device where it was deleted: the days they
  // were on keep their scores. Tables from another version of the app are left out.
  for (const [name, t] of TABLES) {
    const all = byTable.get(name);
    if (!all) continue;
    const keys = all.map((c) => c.k);
    const [known, here] = [await readStamps(tx, name, keys), await readRows(tx, t, keys)];
    // Most of it is old news, above all in a full round.
    const group = all.filter((c) => here.has(c.k) !== !!c.row || Object.entries(c.at).some(([col, stamp]) => newer(stamp, known.get(c.k)![col] ?? NEVER)));
    group.sort((a, b) => Number(!!a.row) - Number(!!b.row)); // what is gone makes room first
    await makeRoom(tx, t, group, known);
    for (const change of group) {
      const day = await merge(tx, t, change, known.get(change.k)!);
      if (day) days.add(day);
    }
  }
  await mendLinks(tx);
  // From here on, any edit made on this device is newer than everything it has seen.
  await tx.update(syncState).set({ mode: 0, clock: sql`max(${syncState.clock}, (select coalesce(max(${syncCells.at}), 0) from ${syncCells}))` });
  return days;
}

/** Places that only one row can hold, with a value that holds none. */
const PLACE: Record<string, { column: string; none: SQL }> = {
  categories: { column: "name", none: sql`id` },
  tags: { column: "name", none: sql`id` },
  metrics: { column: "name", none: sql`id` },
  plan_items: { column: "top_rank", none: sql`null` },
  focus_sessions: { column: "ended_at", none: sql`0` },
};

/** Two tasks that swapped places must not be taken for two that want the same place. So first, everyone lets go. */
async function makeRoom(tx: Tx, t: Table, group: Change[], known: Map<string, Stamps>) {
  const place = PLACE[t.name];
  if (!place) return;
  for (const { k, row, at } of group) {
    const mine = known.get(k)!;
    const when = (s: Stamps) => latest(s[place.column] ?? NEVER, s["*"] ?? NEVER);
    if (row && newer(when(at), when(mine))) await tx.run(sql`update ${id(t.name)} set ${id(place.column)} = ${place.none} where ${isRow(t, k)}`);
  }
}

/** Returns the day whose score may have changed, if there is one. */
async function merge(tx: Tx, t: Table, { k, row: theirs, at }: Change, mine: Stamps): Promise<Day | null> {
  const added = latest(mine["*"] ?? NEVER, at["*"] ?? NEVER);
  const deleted = latest(mine["-"] ?? NEVER, at["-"] ?? NEVER);
  const gone = deleted[0] > 0 && !newer(added, deleted);
  const have = await readRow(tx, t, k);
  const dayOf = (row: Record<string, Value> | null) => (t.name === "metric_logs" ? null : (row?.day as Day | undefined)) ?? null;

  if (gone) {
    if (have) await tx.run(sql`delete from ${id(t.name)} where ${isRow(t, k)}`);
    await writeStamps(tx, t, k, mine, { "-": deleted });
    return have && dayOf(have);
  }

  const stamps: Stamps = { ...(added[0] && { "*": added }), ...(deleted[0] && { "-": deleted }) };
  const changed: Record<string, Value> = {};
  for (const c of t.watched) {
    const own = latest(mine[c] ?? NEVER, mine["*"] ?? NEVER);
    const other = latest(at[c] ?? NEVER, at["*"] ?? NEVER);
    const best = latest(own, other);
    if (newer(best, added)) stamps[c] = best;
    if (theirs && c in theirs && newer(other, own)) changed[c] = theirs[c];
  }
  if (!have) {
    // Deleted there, but put back here later: they will get it from us.
    if (!theirs) return null;
    const row = await settle(tx, t, k, theirs, stamps);
    if (!row) return null;
    // Columns this version of the app does not know are left out; ones the other side does not know get their default.
    const columns = t.all.filter((c) => c in row);
    await tx.run(sql`insert into ${id(t.name)} (${list(columns.map((c) => sql`${id(c)}`))}) values (${list(columns.map((c) => sql`${row[c]}`))})`);
    await writeStamps(tx, t, k, mine, stamps);
    return dayOf(row);
  }
  let different: string[] = [];
  if (Object.keys(changed).length) {
    const row = await settle(tx, t, k, { ...have, ...changed }, stamps);
    if (row) different = t.watched.filter((c) => row[c] !== have[c]);
    if (different.length) await tx.run(sql`update ${id(t.name)} set ${list(different.map((c) => sql`${id(c)} = ${row![c]}`))} where ${isRow(t, k)}`);
  }
  await writeStamps(tx, t, k, mine, stamps);
  return different.length ? dayOf(have) : null;
}

/** Only written when something is new, because a new line here is also a new change to pass on. */
async function writeStamps(tx: Tx, t: Table, k: string, before: Stamps, after: Stamps) {
  const same = (c: string) => before[c]?.[0] === after[c]?.[0] && before[c]?.[1] === after[c]?.[1];
  const columns = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((c) => !same(c));
  if (!columns.length) return;
  await tx.delete(syncCells).where(and(eq(syncCells.tbl, t.name), eq(syncCells.pk, k), inArray(syncCells.col, columns)));
  const fresh = columns.filter((c) => after[c]).map((c) => ({ tbl: t.name, pk: k, col: c, at: after[c][0], by: after[c][1] }));
  if (fresh.length) await tx.insert(syncCells).values(fresh);
}

/**
 * Some things may exist only once: a name, a place in the top three, a running timer. When both devices filled the
 * same place while apart, both must come to the same answer. Returns the row to write, or null to leave it out.
 */
async function settle(tx: Tx, t: Table, k: string, row: Record<string, Value>, stamps: Stamps): Promise<Record<string, Value> | null> {
  const others = async (where: SQL) => {
    const rows = await tx.all<Value[] | Record<string, Value>>(sql`select id from ${id(t.name)} where ${where} and id <> ${row.id}`);
    return Promise.all(rows.map(async (r) => {
      const key = JSON.stringify([inOrder(r)[0]]);
      return { key, row: (await readRow(tx, t, key))!, stamps: (await readStamps(tx, t.name, [key])).get(key)! };
    }));
  };
  const when = (s: Stamps, c: string) => latest(s[c] ?? NEVER, s["*"] ?? NEVER);
  /** Changes this row or the other one. Counts as an edit made just after the clash, so every device hears of it. */
  const give = async (other: Awaited<ReturnType<typeof others>>[number], toOther: boolean, values: Record<string, Value>) => {
    const columns = Object.keys(values);
    const at = Math.max(...columns.flatMap((c) => [when(stamps, c)[0], when(other.stamps, c)[0]])) + 1;
    const fresh = Object.fromEntries(columns.map((c) => [c, [at, "~"] as Stamp]));
    if (!toOther) {
      Object.assign(row, values);
      Object.assign(stamps, fresh);
      return;
    }
    await tx.run(sql`update ${id(t.name)} set ${list(columns.map((c) => sql`${id(c)} = ${values[c]}`))} where ${isRow(t, other.key)}`);
    await writeStamps(tx, t, other.key, other.stamps, { ...other.stamps, ...fresh });
  };

  if (t.name === "categories" || t.name === "tags" || t.name === "metrics") {
    // Keep both, and let the ids decide which one gets the number.
    for (let clash; ([clash] = await others(sql`user_id = ${row.user_id} and name = ${row.name}`)), clash; ) {
      let n = 2;
      while ((await others(sql`user_id = ${row.user_id} and name = ${`${row.name} (${n})`}`)).length) n++;
      await give(clash, String(row.id) < String(clash.row.id), { name: `${row.name} (${n})` });
    }
  }
  if (t.name === "plan_items") {
    for (const other of row.task_id === null ? [] : await others(sql`user_id = ${row.user_id} and day = ${row.day} and task_id = ${row.task_id}`)) {
      if (String(row.id) > String(other.row.id)) return null;
      await tx.run(sql`delete from plan_items where ${isRow(t, other.key)}`);
    }
    for (const other of row.top_rank === null ? [] : await others(sql`user_id = ${row.user_id} and day = ${row.day} and top_rank = ${row.top_rank}`)) {
      const [ours, theirs] = [when(stamps, "top_rank"), when(other.stamps, "top_rank")];
      await give(other, newer(ours, theirs) || (!newer(theirs, ours) && String(row.id) < String(other.row.id)), { top_rank: null });
    }
  }
  if (t.name === "tasks" && row.series_id !== null) {
    for (const other of await others(sql`series_id = ${row.series_id} and occurrence_date = ${row.occurrence_date}`)) {
      if (String(row.id) > String(other.row.id)) return null;
      await tx.run(sql`delete from tasks where ${isRow(t, other.key)}`);
    }
  }
  if (t.name === "focus_sessions" && row.ended_at === null) {
    for (const other of await others(sql`user_id = ${row.user_id} and ended_at is null`)) {
      const [x, y] = [other.row, row];
      const otherFirst = Number(x.started_at) < Number(y.started_at) || (x.started_at === y.started_at && String(x.id) < String(y.id));
      const [first, second] = otherFirst ? [x, y] : [y, x];
      // The one that was started first ends when the other began, or when it was planned to.
      const began = Number(first.started_at) + Number(first.paused_ms);
      const end = Math.max(began, Math.min(Number(second.started_at), began + Number(first.planned_min) * 60_000));
      await give(other, otherFirst, { ended_at: end, paused_at: null, minutes: Math.floor((end - began) / 60_000) });
    }
  }
  return row;
}

/** One device may have deleted something that the other one was still using. */
async function mendLinks(tx: Tx) {
  const rows = async (query: SQL) => (await tx.all<Value[] | Record<string, Value>>(query)).map(inOrder);
  for (let round = 0; round < 5; round++) {
    const broken = await rows(sql`pragma foreign_key_check`);
    if (!broken.length) return;
    for (const [table, rowid, , link] of broken) {
      const column = String((await rows(sql.raw(`pragma foreign_key_list("${table}")`))).find((f) => f[0] === link)![3]);
      const optional = (await rows(sql.raw(`pragma table_info("${table}")`))).find((c) => c[1] === column)![3] === 0;
      await tx.run(optional ? sql`update ${id(String(table))} set ${id(column)} = null where rowid = ${rowid}` : sql`delete from ${id(String(table))} where rowid = ${rowid}`);
    }
  }
}

/**
 * Forgets the changes of rows that went away together with what they belonged to. Both sides do it in a full round:
 * before, so that an old note does not hide a deletion, and after, for what went away in between.
 */
async function tidy(tx: Tx) {
  for (const t of TABLES.values()) {
    await tx.run(sql`delete from ${syncCells} where ${syncCells.tbl} = ${t.name} and ${syncCells.col} <> '-' and ${syncCells.pk} not in (select json_array(${list(t.key.map((c) => sql`${id(c)}`))}) from ${id(t.name)})`);
  }
}

// ---- One round

type Score = typeof dailyScores.$inferSelect;
export interface Offer { since: number; scoresSince: number; changes: Change[] }
export interface Answer { changes: Change[]; seq: number; print: string; scores: Record<Day, Score | null>; scoreSeq: number; today: Day }

/** The computer's side: take in what the other device has, and give back everything it has not seen. */
export async function answer(ctx: Ctx, offer: Offer): Promise<Answer> {
  return db.transaction(async (tx) => {
    if (!offer.since) await tidy(tx);
    const days = [...(await apply(tx, offer.changes))].filter((day) => day <= ctx.today).sort();
    if (!offer.since) await tidy(tx);
    for (const day of days) {
      const closed = await tx.query.days.findFirst({ where: and(eq(schema.days.userId, ctx.userId), eq(schema.days.day, day), isNotNull(schema.days.closedAt)) });
      await (closed ? storeScore : rescore)(tx, ctx, day);
    }
    // A score is worked out once, when its day ends, from what was known then. Two devices would not know the same,
    // so this one decides and the other copies.
    const fresh = await tx.select({ row: dailyScores, seq: sql<number>`rowid` }).from(dailyScores)
      .where(or(sql`rowid > ${offer.scoresSince}`, inArray(dailyScores.day, days))).orderBy(asc(dailyScores.revision));
    const scores: Answer["scores"] = Object.fromEntries(days.map((day) => [day, null]));
    for (const { row } of fresh) scores[row.day] = row;
    const scoreSeq = Math.max(offer.scoresSince, ...fresh.map((f) => f.seq));
    return { changes: await changesSince(tx, offer.since), seq: await lastSeq(tx), print: await fingerprint(tx), scores, scoreSeq, today: ctx.today };
  });
}

/** The same on both sides if they know the same changes and have a score for the same days. */
const fingerprint = async (q: Q) =>
  (await q.select({ print: sql<string>`count(*) || ':' || coalesce(sum(${syncCells.at}), 0) || ':' || coalesce(sum(${syncCells.by} = '~'), 0)
    || ':' || (select count(distinct day) from daily_scores)` }).from(syncCells))[0].print;

/**
 * The phone's side. Says whether anything here changed, and whether both sides now know the same. If they do not, a
 * `full` round swaps everything again.
 */
export async function swap(ctx: Ctx, send: (offer: Offer) => Promise<Answer>, full = false): Promise<{ news: boolean; same: boolean }> {
  const { upTo, offer } = await db.transaction(async (tx) => {
    if (full) await tidy(tx);
    const { since = 0, sent = 0, scoresSince = 0 } = full ? {} : (await tx.query.syncState.findFirst())!.peer!;
    return { upTo: await lastSeq(tx), offer: { since, scoresSince, changes: await changesSince(tx, sent) } };
  });
  const reply = await send(offer);
  const same = await db.transaction(async (tx) => {
    const quiet = (await lastSeq(tx)) === upTo; // nothing was edited while waiting for the answer
    await apply(tx, reply.changes);
    if (full) await tidy(tx);
    // This phone may have scored a day, or today, from something that was deleted before the computer heard of it.
    if (full) await tx.delete(dailyScores).where(and(eq(dailyScores.userId, ctx.userId), lte(dailyScores.day, reply.today)));
    for (const [day, row] of Object.entries(reply.scores)) {
      await tx.delete(dailyScores).where(and(eq(dailyScores.userId, ctx.userId), eq(dailyScores.day, day)));
      if (row) await tx.insert(dailyScores).values({ ...row, createdAt: new Date(row.createdAt) }); // dates travel as text
    }
    const { peer } = (await tx.query.syncState.findFirst())!;
    if (!peer) return true; // disconnected while waiting
    await tx.update(syncState).set({ peer: { ...peer, since: reply.seq, scoresSince: reply.scoreSeq, sent: quiet ? await lastSeq(tx) : upTo, last: Date.now() } });
    return !quiet || (await fingerprint(tx)) === reply.print;
  });
  // The computer was put back to an older copy of itself. It needs everything again.
  if (reply.seq < offer.since) return swap(ctx, send, true);
  return { news: reply.changes.length + Object.keys(reply.scores).length > 0, same };
}

// ---- The first time

const EVERYTHING = [schema.user, ...SHARED.map((s) => s.table), dailyScores, syncCells];
export interface Copy { rows: Record<string, Record<string, Value>[]>; seq: number; scoreSeq: number }

/** Everything in this database, to start another device with. */
export async function copyOf(q: Q): Promise<Copy> {
  const rows: Copy["rows"] = {};
  for (const table of EVERYTHING) {
    const { name, columns } = getTableConfig(table);
    const found = await q.all<Value[] | Record<string, Value>>(sql`select ${list(columns.map((c) => sql`${id(c.name)}`))} from ${id(name)}`);
    rows[name] = found.map((r) => {
      const values = inOrder(r);
      return Object.fromEntries(columns.map((c, i) => [c.name, values[i]]));
    });
  }
  const [{ scoreSeq }] = await q.select({ scoreSeq: sql<number>`coalesce(max(rowid), 0)` }).from(dailyScores);
  return { rows, seq: await lastSeq(q), scoreSeq };
}

/** Replaces everything on this device with that copy, and remembers where it came from. */
export async function becomeCopy(copy: Copy, peer: Pick<Peer, "key" | "urls">) {
  await db.transaction(async (tx) => {
    await tx.run(sql`pragma defer_foreign_keys = on`);
    await tx.update(syncState).set({ mode: 2 });
    for (const table of EVERYTHING.toReversed()) await tx.delete(table);
    for (const table of EVERYTHING) {
      const { name, columns } = getTableConfig(table);
      const rows = copy.rows[name] ?? [];
      const known = columns.map((c) => c.name).filter((c) => rows[0] && c in rows[0]);
      for (let i = 0; i < rows.length; i += 500) {
        const some = JSON.stringify(rows.slice(i, i + 500).map((row) => known.map((c) => row[c])));
        const values = known.map((_, n) => sql`json_extract(value, ${`$[${n}]`})`);
        await tx.run(sql`insert into ${id(name)} (${list(known.map((c) => sql`${id(c)}`))}) select ${list(values)} from json_each(${some})`);
      }
    }
    const seq = await lastSeq(tx);
    await tx.update(syncState).set({
      device: crypto.randomUUID(),
      mode: 0,
      clock: sql`(select coalesce(max(${syncCells.at}), 0) from ${syncCells})`,
      peer: { ...peer, since: copy.seq, scoresSince: copy.scoreSeq, sent: seq, last: Date.now() },
    });
  });
}

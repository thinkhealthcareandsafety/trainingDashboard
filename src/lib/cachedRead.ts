import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import { BSON, Binary } from "mongodb";
import { db } from "./db";

/*
 * Whole-collection reads that only download when something changed (27 Oct). The free Atlas cluster allows 10 GB out
 * a week, then slows to ~100 KB/s: every open tab pulled the whole change log every 15 s (~0.25 MB, ~60 MB an hour per
 * tab), so the team went over it and Reports took two minutes to load. Mongo works out a fingerprint of the collection
 * on its side (count, total size, XOR of each document's hash — any change to any document changes it) and sends back
 * one tiny document; this server instance keeps the last copy and reads it again only when the fingerprint moved.
 */

type Entry = { fp: string; docs: unknown[]; parts?: { fp: Map<number, string>; byId: Map<string, { b: number; doc: unknown }> } };
const cache = new Map<string, Entry>();

/*
 * Parts (4 Dec, slowed again): a change anywhere made every server download the whole collection — 3.2 MB of card events
 * after each card save. Mongo splits it into BUCKETS by a hash of `_id` and sends each part's fingerprint (~6 KB);
 * only the parts that moved are downloaded (~25 KB for one card save).
 */
const BUCKETS = 128;
const bucketOf = { $abs: { $mod: [{ $toHashedIndexKey: "$_id" }, BUCKETS] } };

/*
 * Packs (4 Dec, page loads): a server that just started has no copy and downloaded whole collections from the slowed
 * database — the card log 3.2 MB took 30 s, the Zoho copy 4.2 MB 44 s, again on every new server (272 MB in one hour).
 * A pack is the collection as this code last read it, zipped (Mongo's own format, so dates and ids come back exactly):
 * ~6–9× smaller. A new server reads the pack, then only what changed since (the parts / hashes as below). A server that
 * had to fetch a lot beyond the pack writes a fresh one (at most every 10 minutes). Any trouble with a pack: read as before.
 */
const PACKED = new Set(["cardEvents", "zohoDocs", "zohoCustomers", "salesDocs", "salesPayments"]);
const PACK_EVERY_MS = 10 * 60_000;
type PackDoc = { _id: string; gz: Binary; at: string };
const packCol = async () => (await db()).collection<PackDoc>("packs");
const packAt = new Map<string, number>(); // when a pack was last written (as far as this server knows)

async function readPack<T>(name: string): Promise<T | null> {
  if (!PACKED.has(name)) return null;
  try {
    const d = await (await packCol()).findOne({ _id: name });
    if (!d?.gz) return null;
    packAt.set(name, Date.parse(d.at) || 0);
    return BSON.deserialize(gunzipSync(d.gz.buffer)).p as T;
  } catch (e) {
    console.warn(`[cachedRead] ${name}: pack unreadable (${e instanceof Error ? e.message : e})`);
    return null;
  }
}

/** Writes a fresh pack when this read had to fetch a lot beyond the last one (or there was none). Never fails a read. */
async function writePackIfDue(name: string, fetched: number, total: number, pack: () => unknown): Promise<void> {
  if (!PACKED.has(name) || fetched <= Math.max(50, total * 0.1)) return;
  if (Date.now() - (packAt.get(name) ?? 0) < PACK_EVERY_MS) return;
  packAt.set(name, Date.now());
  try {
    const gz = gzipSync(BSON.serialize({ p: pack() }));
    await (await packCol()).replaceOne({ _id: name }, { gz: new Binary(gz), at: new Date().toISOString() }, { upsert: true });
    console.log(`[cachedRead] ${name}: pack written (${total} docs, ${Math.round(gz.length / 1024)} KB)`);
  } catch (e) {
    console.warn(`[cachedRead] ${name}: pack not written (${e instanceof Error ? e.message : e})`);
  }
}

/** One read per collection per server at a time: two requests on a fresh server share the download instead of doing it twice. */
const inFlight = new Map<string, Promise<unknown>>();
function shared<T>(key: string, run: () => Promise<T>): Promise<T> {
  const going = inFlight.get(key) as Promise<T> | undefined;
  if (going) return going;
  const p = run().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

type PartsPack = { fp: [number, string][]; items: [string, number, unknown][] };

async function readParts(name: string, hit: Entry | undefined): Promise<NonNullable<Entry["parts"]>> {
  const col = (await db()).collection<{ _id: unknown }>(name);
  const rows = await col.aggregate<{ _id: unknown; n: number; size: number; h: unknown }>([
    { $group: { _id: bucketOf, n: { $sum: 1 }, size: { $sum: { $bsonSize: "$$ROOT" } }, hs: { $push: { $toHashedIndexKey: "$$ROOT" } } } },
    { $project: { n: 1, size: 1, h: { $reduce: { input: "$hs", initialValue: { $toLong: 0 }, in: { $bitXor: ["$$value", "$$this"] } } } } },
  ]).toArray();
  const fp = new Map(rows.map((r) => [Number(r._id), `${r.n}.${r.size}.${String(r.h)}`]));
  // First read on this server: the pack (when there is one), else every part.
  let had = hit?.parts;
  if (!had) {
    const pk = await readPack<PartsPack>(name);
    had = pk ? { fp: new Map(pk.fp), byId: new Map(pk.items.map(([id, b, doc]) => [id, { b, doc }])) } : { fp: new Map<number, string>(), byId: new Map<string, { b: number; doc: unknown }>() };
  }
  const moved = [...new Set([...fp.keys(), ...had.fp.keys()])].filter((b) => fp.get(b) !== had.fp.get(b));
  const fresh = moved.length ? await col.aggregate<{ _id: unknown; __b: number }>([{ $match: { $expr: { $in: [bucketOf, moved] } } }, { $addFields: { __b: bucketOf } }]).toArray() : [];
  const freshById = new Map(fresh.map(({ __b, ...d }) => [String(d._id), { b: Number(__b), doc: d }]));
  const movedSet = new Set(moved);
  // Same order as before: a changed document stays in place, gone ones drop out, new ones go at the end.
  const byId = new Map<string, { b: number; doc: unknown }>();
  for (const [id, e] of had.byId) {
    if (!movedSet.has(e.b)) byId.set(id, e);
    else if (freshById.has(id)) { byId.set(id, freshById.get(id)!); freshById.delete(id); }
  }
  for (const [id, e] of freshById) byId.set(id, e);
  const n = rows.reduce((a, r) => a + r.n, 0);
  if (n !== byId.size) throw new Error(`parts don't add up (${byId.size} of ${n})`); // changed between the two reads: the caller reads everything
  await writePackIfDue(name, fresh.length, n, (): PartsPack => ({ fp: [...fp], items: [...byId].map(([id, e]) => [id, e.b, e.doc]) }));
  return { fp, byId };
}

export const withoutId = (d: unknown) => { const { _id, ...rest } = d as { _id?: unknown }; void _id; return rest; };

/** This server's parts of a collection at version `fp` (after readAll), for /api/store's "only what changed"; null if it has none. */
export function keptParts(name: string, fp: string): NonNullable<Entry["parts"]> | null {
  const e = cache.get(name);
  return e && e.fp === fp && e.parts ? e.parts : null;
}

/** The collection's fingerprint, worked out by Mongo (a few bytes over the wire, ~20 ms). */
export async function fingerprint(name: string): Promise<string> {
  const [r] = await (await db()).collection(name).aggregate<{ n: number; size: number; h: unknown }>([
    { $group: { _id: null, n: { $sum: 1 }, size: { $sum: { $bsonSize: "$$ROOT" } }, hs: { $push: { $toHashedIndexKey: "$$ROOT" } } } },
    { $project: { _id: 0, n: 1, size: 1, h: { $reduce: { input: "$hs", initialValue: { $toLong: 0 }, in: { $bitXor: ["$$value", "$$this"] } } } } },
  ]).toArray();
  return r ? `${r.n}.${r.size}.${String(r.h)}` : "0";
}

/**
 * Every document of a collection (without `_id`), from this instance's copy unless the collection changed since.
 * `fp` is the version, for callers that pass it on (the browser's "nothing new" check). If the fingerprint can't be
 * worked out, it simply reads the collection, as before.
 */
export function readAll<T = Record<string, unknown>>(name: string): Promise<{ docs: T[]; fp: string }> {
  return shared(`all:${name}`, () => readAllNow<T>(name));
}

async function readAllNow<T>(name: string): Promise<{ docs: T[]; fp: string }> {
  const fp = await fingerprint(name).catch(() => "");
  const hit = cache.get(name);
  if (fp && hit?.fp === fp) return { docs: hit.docs as T[], fp };
  // Only the parts that moved; "0" = Mongo sent no fingerprint (an empty collection, or a test database): read it all.
  if (fp && fp !== "0") {
    try {
      const parts = await readParts(name, hit);
      const docs = [...parts.byId.values()].map((e) => withoutId(e.doc));
      cache.set(name, { fp, docs, parts });
      return { docs: docs as T[], fp };
    } catch (e) {
      console.warn(`[cachedRead] ${name}: reading it whole (${e instanceof Error ? e.message : e})`);
    }
  }
  const docs = await (await db()).collection(name).find({}, { projection: { _id: 0 } }).toArray();
  if (fp) cache.set(name, { fp, docs });
  return { docs: docs as T[], fp };
}

/*
 * Only the documents that changed (3 Dec, throttled again: every sync that changed one document made each server
 * download the whole Zoho copy, 4.2 MB). Mongo sends each document's hash (a few bytes each); this instance keeps its
 * copy and downloads just the new or changed documents, and drops the gone ones. A document that changes between the
 * two reads keeps its old hash here, so the next read fetches it again.
 */
type DiffEntry = { hash: Map<string, string>; docs: Map<string, unknown>; version?: string };
const diffCache = new Map<string, DiffEntry>();

/** zohoDocs' version for readChanged: the Zoho sync's counter and the dashboard's own writes (zohoSync.ts, salesSync.ts). */
export const zohoDocsVersion = (syncVersion: number, local: number) => String(syncVersion * 1_000_000 + local);

/** `version`: when the caller knows the collection's version (a sync counter) and it hasn't moved, nothing is read. */
type ChangedPack = { hash: [string, string][]; docs: [string, unknown][] };

export function readChanged<T extends { _id: string }>(name: string, version?: string): Promise<T[]> {
  const kept = diffCache.get(name);
  if (version && kept?.version === version) return Promise.resolve([...kept.docs.values()] as T[]);
  return shared(`changed:${name}`, () => readChangedNow<T>(name, version));
}

async function readChangedNow<T extends { _id: string }>(name: string, version?: string): Promise<T[]> {
  const col = (await db()).collection<T>(name);
  const hashes = await col.aggregate<{ _id: string; h: unknown }>([{ $project: { h: { $toHashedIndexKey: "$$ROOT" } } }]).toArray();
  // No hashes: an empty collection (nothing to read), or a database without them (the tests' fake): read it as it is.
  if (!hashes.length) return (await col.find({}).toArray()) as T[];
  // First read on this server: start from the pack (when there is one), so only what changed since comes down.
  let had = diffCache.get(name);
  if (!had) {
    const pk = hashes.length ? await readPack<ChangedPack>(name) : null;
    had = pk ? { hash: new Map(pk.hash), docs: new Map(pk.docs) } : { hash: new Map<string, string>(), docs: new Map<string, unknown>() };
  }
  const want = hashes.filter((x) => had.hash.get(String(x._id)) !== String(x.h) || !had.docs.has(String(x._id))).map((x) => x._id);
  const fresh = new Map<string, unknown>();
  for (let i = 0; i < want.length; i += 500) {
    for (const d of await col.find({ _id: { $in: want.slice(i, i + 500) } } as never).toArray()) fresh.set(String(d._id), d);
  }
  const next: DiffEntry = { hash: new Map(), docs: new Map(), version };
  for (const x of hashes) {
    const id = String(x._id), doc = fresh.get(id) ?? had.docs.get(id);
    if (doc === undefined) continue; // deleted between the two reads
    next.hash.set(id, String(x.h));
    next.docs.set(id, doc);
  }
  diffCache.set(name, next);
  await writePackIfDue(name, want.length, next.docs.size, (): ChangedPack => ({ hash: [...next.hash], docs: [...next.docs] }));
  return [...next.docs.values()] as T[];
}

/**
 * One kv document, from this instance's copy unless it changed: Mongo sends its hash (a few bytes) and the document only
 * when that moved. For big ones read on many pages (the item list ~250 KB, SureShip's kept copy ~580 KB). Callers get the
 * shared object — copy it before changing it.
 */
const kvCache = new Map<string, { h: string; doc: unknown }>();
export function kvDoc<T extends Record<string, unknown>>(id: string): Promise<(T & { _id: string }) | null> {
  return shared(`kv:${id}`, () => kvDocNow<T>(id));
}

async function kvDocNow<T extends Record<string, unknown>>(id: string): Promise<(T & { _id: string }) | null> {
  const col = (await db()).collection<{ _id: string }>("kv");
  const [r] = await col.aggregate<{ h: unknown }>([{ $match: { _id: id } }, { $project: { _id: 0, h: { $toHashedIndexKey: "$$ROOT" } } }]).toArray().catch(() => [] as { h: unknown }[]);
  if (!r) { kvCache.delete(id); return r === undefined ? ((await col.findOne({ _id: id })) as (T & { _id: string }) | null) : null; }
  const hit = kvCache.get(id);
  if (hit && hit.h === String(r.h)) return hit.doc as T & { _id: string };
  const doc = (await col.findOne({ _id: id })) as (T & { _id: string }) | null;
  if (doc) kvCache.set(id, { h: String(r.h), doc });
  return doc;
}

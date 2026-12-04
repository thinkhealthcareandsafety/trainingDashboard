import "server-only";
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

async function readParts(name: string, hit: Entry | undefined): Promise<NonNullable<Entry["parts"]>> {
  const col = (await db()).collection<{ _id: unknown }>(name);
  const rows = await col.aggregate<{ _id: unknown; n: number; size: number; h: unknown }>([
    { $group: { _id: bucketOf, n: { $sum: 1 }, size: { $sum: { $bsonSize: "$$ROOT" } }, hs: { $push: { $toHashedIndexKey: "$$ROOT" } } } },
    { $project: { n: 1, size: 1, h: { $reduce: { input: "$hs", initialValue: { $toLong: 0 }, in: { $bitXor: ["$$value", "$$this"] } } } } },
  ]).toArray();
  const fp = new Map(rows.map((r) => [Number(r._id), `${r.n}.${r.size}.${String(r.h)}`]));
  const had = hit?.parts ?? { fp: new Map<number, string>(), byId: new Map<string, { b: number; doc: unknown }>() }; // first read: every part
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
  return { fp, byId };
}

const withoutId = (d: unknown) => { const { _id, ...rest } = d as { _id?: unknown }; void _id; return rest; };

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
export async function readAll<T = Record<string, unknown>>(name: string): Promise<{ docs: T[]; fp: string }> {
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

/** `version`: when the caller knows the collection's version (a sync counter) and it hasn't moved, nothing is read. */
export async function readChanged<T extends { _id: string }>(name: string, version?: string): Promise<T[]> {
  const kept = diffCache.get(name);
  if (version && kept?.version === version) return [...kept.docs.values()] as T[];
  const col = (await db()).collection<T>(name);
  const hashes = await col.aggregate<{ _id: string; h: unknown }>([{ $project: { h: { $toHashedIndexKey: "$$ROOT" } } }]).toArray();
  const had = diffCache.get(name) ?? { hash: new Map<string, string>(), docs: new Map<string, unknown>() };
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
  return [...next.docs.values()] as T[];
}

/**
 * One kv document, from this instance's copy unless it changed: Mongo sends its hash (a few bytes) and the document only
 * when that moved. For big ones read on many pages (the item list ~250 KB, SureShip's kept copy ~580 KB). Callers get the
 * shared object — copy it before changing it.
 */
const kvCache = new Map<string, { h: string; doc: unknown }>();
export async function kvDoc<T extends Record<string, unknown>>(id: string): Promise<(T & { _id: string }) | null> {
  const col = (await db()).collection<{ _id: string }>("kv");
  const [r] = await col.aggregate<{ h: unknown }>([{ $match: { _id: id } }, { $project: { _id: 0, h: { $toHashedIndexKey: "$$ROOT" } } }]).toArray().catch(() => [] as { h: unknown }[]);
  if (!r) { kvCache.delete(id); return r === undefined ? ((await col.findOne({ _id: id })) as (T & { _id: string }) | null) : null; }
  const hit = kvCache.get(id);
  if (hit && hit.h === String(r.h)) return hit.doc as T & { _id: string };
  const doc = (await col.findOne({ _id: id })) as (T & { _id: string }) | null;
  if (doc) kvCache.set(id, { h: String(r.h), doc });
  return doc;
}

import "server-only";
import { BSON, MongoClient, type Db } from "mongodb";

// Shared team storage for calendar entries, follow-ups and announcements.
// Enabled when MONGODB_URI is set (MongoDB Atlas or self-hosted); otherwise the app keeps data in the browser.

export const COLLECTIONS = ["entries", "announcements", "members", "cardEvents"] as const; // (followUps / removedTriggers removed 13 Nov 2026; their Mongo data is untouched)
export type CollectionName = (typeof COLLECTIONS)[number];

const globalForMongo = globalThis as unknown as { _thMongo?: Promise<MongoClient> };

export function mongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI);
}

const dbName = () => process.env.MONGODB_DB ?? "thinkhealth_dashboard";

/*
 * Byte meter (temporary, 4 Dec): the free cluster is slowed once over its weekly 10 GB of downloads, so this adds up
 * what each read brings back — find / aggregate / getMore replies, by collection (and kv id) — and adds the totals into
 * dbUsage { _id: "YYYY-MM-DDTHH" (IST), "<command>:<collection>[:<kv id>]": { kb, n } } about once a minute. Vercel only.
 */
const READS = new Set(["find", "aggregate", "getMore"]);
const meter = { pending: new Map<number, string>(), sums: new Map<string, { b: number; n: number }>(), flushedAt: Date.now(), flushing: false };
const fieldSafe = (s: string) => s.replace(/[.$]/g, "_").slice(0, 60);

function meterKey(name: string, cmd: Record<string, unknown>): string {
  const coll = String(name === "getMore" ? cmd.collection : cmd[name]);
  let id: unknown;
  if (coll === "kv") id = name === "find" ? (cmd.filter as { _id?: unknown } | undefined)?._id : ((cmd.pipeline as { $match?: { _id?: unknown } }[] | undefined)?.[0]?.$match?._id);
  return fieldSafe(`${name}:${coll}${typeof id === "string" ? `:${id}` : ""}`);
}

function flushMeter(client: MongoClient): void {
  if (meter.flushing || Date.now() - meter.flushedAt < 60_000 || !meter.sums.size) return;
  meter.flushing = true;
  const inc: Record<string, number> = {};
  for (const [k, v] of meter.sums) { inc[`${k}.kb`] = Math.round(v.b / 102.4) / 10; inc[`${k}.n`] = v.n; }
  meter.sums.clear();
  meter.flushedAt = Date.now();
  const hour = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 13);
  client.db(dbName()).collection<{ _id: string }>("dbUsage").updateOne({ _id: hour }, { $inc: inc }, { upsert: true })
    .catch(() => undefined).finally(() => (meter.flushing = false));
}

function attachMeter(client: MongoClient): void {
  client.on("commandStarted", (e) => { if (READS.has(e.commandName)) meter.pending.set(e.requestId, meterKey(e.commandName, e.command as Record<string, unknown>)); });
  client.on("commandFailed", (e) => meter.pending.delete(e.requestId));
  client.on("commandSucceeded", (e) => {
    const key = meter.pending.get(e.requestId);
    if (!key) return;
    meter.pending.delete(e.requestId);
    try {
      const s = meter.sums.get(key) ?? { b: 0, n: 0 };
      s.b += BSON.calculateObjectSize(e.reply as BSON.Document);
      s.n++;
      meter.sums.set(key, s);
    } catch { /* never fails a read */ }
    flushMeter(client);
  });
}

export async function db(): Promise<Db> {
  if (!globalForMongo._thMongo) {
    // A failed connect is forgotten, so the next request tries again — a kept failure broke a server for good
    // ("Server selection timed out", 27 Oct). The slowed free cluster makes each new connection wait (Atlas adds a
    // pause per connection when over its transfer limit): 20 s to find it, and at most 10 connections per server.
    const metered = Boolean(process.env.VERCEL);
    const client = new MongoClient(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 20_000, maxPoolSize: 10, ...(metered ? { monitorCommands: true } : {}) });
    if (metered) attachMeter(client);
    globalForMongo._thMongo = client
      .connect()
      .catch((e) => {
        globalForMongo._thMongo = undefined;
        throw e;
      });
  }
  const client = await globalForMongo._thMongo;
  return client.db(dbName());
}

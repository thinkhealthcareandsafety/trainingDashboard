import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import { Binary } from "mongodb";
import { db } from "./db";

/*
 * A finished answer saved for every server (4 Dec): Vercel's servers don't share memory and the keep-warm calls often reach
 * other servers than the team's, so the first open on a server rebuilt everything from the slowed database. The first
 * server to build an answer for a version saves it zipped in `packs` (one document per answer); another server with the
 * same version reads just that. A different version (or any trouble) means: build it as before.
 */
type ResultDoc = { _id: string; key: string; gz: Binary; at: string };
const col = async () => (await db()).collection<ResultDoc>("packs");

/** The saved answer for exactly this version, or null. */
export async function readResult<T>(id: string, key: string): Promise<T | null> {
  if (!key) return null;
  try {
    const d = await (await col()).findOne({ _id: id, key });
    if (!d?.gz || d.key !== key) return null;
    return JSON.parse(gunzipSync(d.gz.buffer).toString("utf8")) as T;
  } catch (e) {
    console.warn(`[resultPack] ${id}: unreadable (${e instanceof Error ? e.message : e})`);
    return null;
  }
}

/** Saves the answer for this version (replacing an older one). Never fails the caller. */
export async function writeResult(id: string, key: string, data: unknown): Promise<void> {
  if (!key) return;
  try {
    const gz = gzipSync(JSON.stringify(data));
    await (await col()).replaceOne({ _id: id }, { key, gz: new Binary(gz), at: new Date().toISOString() }, { upsert: true });
  } catch (e) {
    console.warn(`[resultPack] ${id}: not saved (${e instanceof Error ? e.message : e})`);
  }
}

/** The last saved answer whatever its version, if saved within `maxAgeMs` (for "show it, then refresh"), with when. */
export async function readLatest<T>(id: string, maxAgeMs: number): Promise<{ data: T; at: string } | null> {
  try {
    const d = await (await col()).findOne({ _id: id });
    if (!d?.gz || !(Date.now() - Date.parse(d.at) <= maxAgeMs)) return null;
    return { data: JSON.parse(gunzipSync(d.gz.buffer).toString("utf8")) as T, at: d.at };
  } catch (e) {
    console.warn(`[resultPack] ${id}: unreadable (${e instanceof Error ? e.message : e})`);
    return null;
  }
}

/** Forgets saved answers (after a change, so nobody is shown the list from before it). */
export async function dropResults(ids: string[]): Promise<void> {
  try {
    for (const id of ids) await (await col()).deleteOne({ _id: id });
  } catch (e) {
    console.warn(`[resultPack] not dropped (${e instanceof Error ? e.message : e})`);
  }
}

import "server-only";
import { ZOHO_ORG_ID } from "./zoho";
import { copyVersion, getSnapshot, trainingsData } from "./zohoSync";
import { fingerprint } from "./cachedRead";
import { readResult, writeResult } from "./resultPack";
import { mongoConfigured } from "./db";
import { boardTrainings } from "./fulfilServer";
import type { TrainingsResponse } from "./types";

/*
 * /api/trainings' answer (every page loads it): training invoices + open quotes / booked sales orders from the Zoho copy,
 * and the boards' own trainings. Shared by the route and the keep-warm call, so a deploy's warm-up also saves it.
 */
type Answer = { body: TrainingsResponse; status?: number };
const answer = (body: TrainingsResponse, init?: { status: number }): Answer => ({ body, status: init?.status });

const PACK = "trainingsAnswer";
const GT = globalThis as unknown as { __thTrainings?: { key: string; body: TrainingsResponse } | null };
type Key = { key: string; version: number; syncedAt?: string; error?: string };
/** The Zoho copy's version + the change log's fingerprint + the IST day (key "" when one can't be known), and the sync's latest time / error. */
async function answerKey(): Promise<Key> {
  const [v, fp] = await Promise.all([copyVersion(), fingerprint("cardEvents")]);
  if (!v) return { key: "", version: -1 };
  const key = fp && fp !== "0" ? `${v.version}|${fp}|${new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)}` : "";
  return { key, version: v.version, syncedAt: v.syncedAt, error: v.error };
}
/** A kept answer with the sync's current time and error (a sync that changed nothing moves only those). */
const current = (body: TrainingsResponse, k: Key): TrainingsResponse => ({ ...body, syncedAt: k.syncedAt ?? body.syncedAt, error: k.error });

export async function trainingsAnswer(force = false): Promise<Answer> {
  // The answer for this version of the Zoho copy, the change log and the day: from this server's memory, else saved by
  // another server (resultPack.ts), else built. 4 Dec: ~11 s on a fresh server, ~230 ms of CPU each time it was built.
  const k: Key = mongoConfigured() ? await answerKey().catch((): Key => ({ key: "", version: -1 })) : { key: "", version: -1 };
  const key = force ? "" : k.key;
  if (key && GT.__thTrainings?.key === key) return answer(current(GT.__thTrainings.body, k));
  if (key) {
    const saved = await readResult<TrainingsResponse>(PACK, key);
    if (saved) { GT.__thTrainings = { key, body: saved }; return answer(current(saved, k)); }
  }
  const snap = await getSnapshot(force);
  if (!snap) return answer({ source: "zoho", syncedAt: new Date().toISOString(), trainings: [], pipeline: [], error: "The first Zoho sync hasn't finished yet" } satisfies TrainingsResponse, { status: 502 });
  // The boards' trainings: a problem there never hides the Zoho figures.
  const boards = mongoConfigured() ? await boardTrainings(snap).catch((e) => (console.error("[trainings] board:", e), undefined)) : undefined;
  const body = { source: "zoho", syncedAt: snap.syncedAt, ...trainingsData(snap), ...boards, orgId: ZOHO_ORG_ID, error: snap.error } satisfies TrainingsResponse;
  // Saved only when complete (the boards came through) and built from the version the key names.
  if (boards && k.key && k.version === snap.version) {
    GT.__thTrainings = { key: k.key, body };
    await writeResult(PACK, k.key, body);
  }
  return answer(body);
}

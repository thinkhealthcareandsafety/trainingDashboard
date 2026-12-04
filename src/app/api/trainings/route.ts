import { ROUTE_PIECES, isWarmCall, warmUp } from "@/lib/warm";
import { memberIdOf, unauthorized } from "@/lib/auth";
import { ZOHO_ORG_ID, zohoConfigured } from "@/lib/zoho";
import { copyVersion, getSnapshot, trainingsData } from "@/lib/zohoSync";
import { fingerprint } from "@/lib/cachedRead";
import { readResult, writeResult } from "@/lib/resultPack";
import { generateMockPipeline, generateMockTrainings } from "@/lib/mock-data";
import { mongoConfigured } from "@/lib/db";
import { boardTrainings } from "@/lib/fulfilServer";
import type { TrainingsResponse } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Overview: training invoices + open quotes / booked sales orders, from the Zoho copy in MongoDB — and the boards' own
// trainings (Training board, AedSmartx), built from that copy and the change log: the targets, calendar and ticker use those.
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

export async function GET(request: Request) {
  if (isWarmCall(request)) return Response.json(await warmUp(ROUTE_PIECES.trainings)); // keep-warm (warm.ts): before sign-in
  if (!memberIdOf(request)) return unauthorized();
  if (!zohoConfigured()) {
    return Response.json({
      source: "mock",
      syncedAt: new Date().toISOString(),
      trainings: generateMockTrainings(),
      pipeline: generateMockPipeline(),
    } satisfies TrainingsResponse);
  }
  try {
    const force = new URL(request.url).searchParams.get("refresh") === "1";
    // The answer for this version of the Zoho copy, the change log and the day: from this server's memory, else saved by
    // another server (resultPack.ts), else built. 4 Dec: ~11 s on a fresh server, ~230 ms of CPU each time it was built.
    const k: Key = mongoConfigured() ? await answerKey().catch((): Key => ({ key: "", version: -1 })) : { key: "", version: -1 };
    const key = force ? "" : k.key;
    if (key && GT.__thTrainings?.key === key) return Response.json(current(GT.__thTrainings.body, k));
    if (key) {
      const saved = await readResult<TrainingsResponse>(PACK, key);
      if (saved) { GT.__thTrainings = { key, body: saved }; return Response.json(current(saved, k)); }
    }
    const snap = await getSnapshot(force);
    if (!snap) return Response.json({ source: "zoho", syncedAt: new Date().toISOString(), trainings: [], pipeline: [], error: "The first Zoho sync hasn't finished yet" } satisfies TrainingsResponse, { status: 502 });
    // The boards' trainings: a problem there never hides the Zoho figures.
    const boards = mongoConfigured() ? await boardTrainings(snap).catch((e) => (console.error("[trainings] board:", e), undefined)) : undefined;
    const body = { source: "zoho", syncedAt: snap.syncedAt, ...trainingsData(snap), ...boards, orgId: ZOHO_ORG_ID, error: snap.error } satisfies TrainingsResponse;
    // Saved only when complete (the boards came through) and built from the version the key names.
    if (boards && k.key && k.version === snap.version) {
      GT.__thTrainings = { key: k.key, body };
      await writeResult(PACK, k.key, body);
    }
    return Response.json(body);
  } catch (e) {
    const error = e instanceof Error ? e.message : "Zoho sync failed";
    return Response.json({ source: "zoho", syncedAt: new Date().toISOString(), trainings: [], pipeline: [], error } satisfies TrainingsResponse, { status: 502 });
  }
}

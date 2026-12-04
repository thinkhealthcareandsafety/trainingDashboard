import "server-only";
import { COLLECTIONS } from "./db";
import { kvDoc, readAll, readChanged } from "./cachedRead";
import { getSnapshot } from "./zohoSync";
import { keptSalesDocs, salesData } from "./salesSync";

/*
 * Keep-warm (4 Dec, owner OK'd): the first open on a server Vercel just started took 25–35 s, because that server had no
 * kept copies yet (cachedRead.ts). GitHub Actions (.github/workflows/keep-warm.yml) calls the heavy routes with `?warm=1`
 * every 5 minutes in working hours and right after each deploy. A server that already warmed answers at once without
 * touching the database; a fresh one loads the shared copies, so the first person doesn't wait for them. Mongo only —
 * never a Zoho call. Each heavy route checks this itself because Vercel may run routes as separate functions.
 */

/** A scheduler's warm-up call: `?warm=1` with "Authorization: Bearer $CRON_SECRET". Without CRON_SECRET set, never. */
export function isWarmCall(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  if (new URL(request.url).searchParams.get("warm") !== "1") return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export type WarmResult = { warm: "already" | "loaded" | "joined"; ms: number; parts?: Record<string, number | string>; at?: string };

const G = globalThis as unknown as { __thWarm?: { at: string; parts: Record<string, number | string> } | null; __thWarming?: Promise<Record<string, number | string>> | null };

/** The copies the heavy pages share (board, Zoho copy, Sales copy, converter, logistics), loaded side by side. */
const PIECES: [string, () => Promise<unknown>][] = [
  ...COLLECTIONS.map((c): [string, () => Promise<unknown>] => [c, () => readAll(c)]),
  ["zohoSnapshot", () => getSnapshot()],
  ["sales", () => Promise.all([salesData(), keptSalesDocs()])],
  ["invoiceExtras", () => readChanged("invoiceExtras")],
  ["sureship", () => kvDoc("sureship_ships")],
  ["piTrainingDates", () => readAll("piTrainingDates")],
];

async function loadAll(): Promise<Record<string, number | string>> {
  const parts: Record<string, number | string> = {};
  await Promise.all(PIECES.map(async ([name, load]) => {
    const t = Date.now();
    try {
      await load();
      parts[name] = Date.now() - t;
    } catch (e) {
      parts[name] = `failed after ${Date.now() - t} ms: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200);
    }
  }));
  return parts;
}

/** Loads this server's copies once; later calls answer "already" with no database reads at all. */
export async function warmUp(): Promise<WarmResult> {
  const t = Date.now();
  if (G.__thWarm) return { warm: "already", ms: Date.now() - t, at: G.__thWarm.at };
  const joining = !!G.__thWarming;
  G.__thWarming ??= loadAll().then((parts) => {
    // A piece that failed is tried again on the next call.
    if (Object.values(parts).every((v) => typeof v === "number")) G.__thWarm = { at: new Date().toISOString(), parts };
    return parts;
  }).finally(() => (G.__thWarming = null));
  const parts = await G.__thWarming;
  return { warm: joining ? "joined" : "loaded", ms: Date.now() - t, parts };
}

/** Tests only: forget that this server warmed. */
export const resetWarm = () => { G.__thWarm = null; G.__thWarming = null; };

import "server-only";
import { COLLECTIONS } from "./db";
import { kvDoc, readAll, readChanged } from "./cachedRead";
import { keptSalesDocs, salesData } from "./salesSync";

/*
 * Keep-warm (4 Dec, owner OK'd): the first open on a server Vercel just started took 25–35 s, because that server had no
 * kept copies yet (cachedRead.ts). GitHub Actions (.github/workflows/keep-warm.yml) calls the heavy routes with `?warm=1`
 * after each deploy (and on a schedule GitHub rarely runs). Each route warms only the copies it uses (4 Dec: loading
 * everything on all 7 servers cost CPU on the free plan's 4 h a month); a piece this server has already loaded is not
 * loaded again, so a repeat call answers at once without touching the database. Mongo only — never a Zoho call.
 */

/** A scheduler's warm-up call: `?warm=1` with "Authorization: Bearer $CRON_SECRET". Without CRON_SECRET set, never. */
export function isWarmCall(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  if (new URL(request.url).searchParams.get("warm") !== "1") return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

const PIECES = {
  board: () => Promise.all(COLLECTIONS.map((c) => readAll(c))),
  sales: () => Promise.all([salesData(), keptSalesDocs()]),
  customers: () => readAll("zohoCustomers"),
  items: () => kvDoc("zoho_items"),
  invoiceExtras: () => readChanged("invoiceExtras"),
  sureship: () => kvDoc("sureship_ships"),
  accounts: async () => (await import("./accounts")).accountsBoard(),
  // The Analytics copy's PI lines (Logistics' list: a PI of training items only isn't a shipment).
  soItems: async () => (await import("./analytics/source")).copyTable("salesOrderItems"),
  // The Zoho copy and both boards' trainings (every page loads /api/trainings in the background).
  trainings: async () => {
    const { getSnapshot } = await import("./zohoSync");
    const snap = await getSnapshot();
    if (snap) await (await import("./fulfilServer")).boardTrainings(snap);
  },
} satisfies Record<string, () => Promise<unknown>>;
export type Piece = keyof typeof PIECES;

/** What each warmed route uses (its GET's reads). */
export const ROUTE_PIECES = {
  store: ["board"],
  sales: ["sales"],
  "invoice-converter": ["sales", "customers", "invoiceExtras"],
  "logistics-po": ["sales", "items", "sureship", "soItems"],
  quotations: ["customers", "items", "sales"],
  "zoho/meta": ["customers"],
  accounts: ["accounts"],
  trainings: ["trainings"],
} as const satisfies Record<string, readonly Piece[]>;

export type WarmResult = { warm: "already" | "loaded"; ms: number; parts?: Record<string, number | string> };

const G = globalThis as unknown as { __thWarmed?: Set<string>; __thWarming?: Map<string, Promise<number | string>> };
const warmed = () => (G.__thWarmed ??= new Set());
const warming = () => (G.__thWarming ??= new Map());

/** One piece, once per server at a time; remembered only when it loaded (a failure is tried again next call). */
function loadPiece(name: Piece): Promise<number | string> {
  const going = warming().get(name);
  if (going) return going;
  const t = Date.now();
  const p = PIECES[name]().then(
    () => { warmed().add(name); return Date.now() - t; },
    (e) => `failed after ${Date.now() - t} ms: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200),
  ).finally(() => warming().delete(name));
  warming().set(name, p);
  return p;
}

/** Loads the pieces this server doesn't have yet; "already" (no database reads) when it has them all. */
export async function warmUp(pieces: readonly Piece[]): Promise<WarmResult> {
  const t = Date.now();
  const missing = pieces.filter((p) => !warmed().has(p));
  if (!missing.length) return { warm: "already", ms: Date.now() - t };
  const parts: Record<string, number | string> = {};
  await Promise.all(missing.map(async (p) => { parts[p] = await loadPiece(p); }));
  return { warm: "loaded", ms: Date.now() - t, parts };
}

/** Tests only: forget what this server warmed. */
export const resetWarm = () => { G.__thWarmed = new Set(); G.__thWarming = new Map(); };

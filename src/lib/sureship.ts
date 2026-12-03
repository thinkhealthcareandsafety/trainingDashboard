import "server-only";
import { db } from "./db";
import { kvDoc } from "./cachedRead";
import { type ShipLite, shipLite } from "./poIntake";
import type { SsItem } from "./sureshipStock";

/*
 * SureShip (owner, 30 Nov: our own shipment-tracking app, thinkhealth-logistics.onrender.com). From "Shipment sent" on,
 * everything happens there (tracking, WhatsApp / email to the customer, delivery, thank you); Logistics Follow-ups only
 * copies each order's status. Its API: POST /api/auth/login { email, password } → { token } (a JWT), then
 * GET /api/shipments (Bearer) → { shipments: [...] } (all of them). A shipment carries our PI ("zohoShipment.
 * salesorderNumber") and invoice ("zohoInvoice.number").
 * The login lives only in MongoDB kv `sureship` (Admin saves it on the page); never in the code (the repo is public) or
 * the browser. The shipments are kept slim in kv `sureship_ships`, read again at most every 30 minutes.
 */

const API = process.env.SURESHIP_API ?? "https://thinkhealth-logistics.onrender.com/api";
export const SURESHIP_URL = API.replace(/\/api$/, "");
const FRESH_MS = 30 * 60_000;

type Conn = { _id: string; email: string; password: string; token?: string; exp?: number; savedAt: string; savedBy: string };
type Kept = { _id: string; at: string; list: ShipLite[]; error?: string };
const kv = async () => (await db()).collection<Conn>("kv");
const keptCol = async () => (await db()).collection<Kept>("kv");

export async function sureshipInfo(): Promise<{ connected: boolean; at?: string; error?: string; savedBy?: string }> {
  const [c, k] = await Promise.all([(await kv()).findOne({ _id: "sureship" }, { projection: { password: 0, token: 0 } }), (await keptCol()).findOne({ _id: "sureship_ships" }, { projection: { list: 0 } })]);
  return { connected: Boolean(c), at: k?.at, error: k?.error, savedBy: c?.savedBy };
}

async function login(email: string, password: string): Promise<{ token: string; exp?: number }> {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }), cache: "no-store", signal: AbortSignal.timeout(60_000) });
  const j = (await r.json().catch(() => ({}))) as { token?: string; message?: string; error?: string };
  if (!r.ok || !j.token) throw new Error(`SureShip didn't sign in (${j.message ?? j.error ?? r.status}). Check the email and password.`);
  let exp: number | undefined;
  try { exp = (JSON.parse(Buffer.from(j.token.split(".")[1] ?? "", "base64url").toString()) as { exp?: number }).exp; } catch {}
  return { token: j.token, exp: exp ? exp * 1000 : undefined };
}

/** Admin saves SureShip's login (tried first). */
export async function saveSureship(email: string, password: string, by: string): Promise<void> {
  const e = email.trim().toLowerCase(), p = password.trim();
  if (!/^\S+@\S+\.\S+$/.test(e) || p.length < 4) throw new Error("Type SureShip's login email and password.");
  const t = await login(e, p);
  await (await kv()).replaceOne({ _id: "sureship" }, { email: e, password: p, token: t.token, exp: t.exp, savedAt: new Date().toISOString(), savedBy: by }, { upsert: true });
  await refreshShipments(true);
}

async function tokenOf(c: Conn, force = false): Promise<string> {
  if (!force && c.token && (!c.exp || Date.now() < c.exp - 5 * 60_000)) return c.token;
  const t = await login(c.email, c.password);
  await (await kv()).updateOne({ _id: c._id }, { $set: { token: t.token, exp: t.exp } });
  return t.token;
}

/** Every SureShip shipment (slim), read again when older than 30 minutes (or `force`). Never throws: the last copy stays. */
export async function refreshShipments(force = false): Promise<ShipLite[]> {
  const kept = (await kvDoc<Kept>("sureship_ships")) as Kept | null; // remembered unless it changed (580 KB, 3 Dec)
  // A copy made before the messages / courier updates were kept (30 Nov) is read again.
  if (!force && kept && Date.now() - Date.parse(kept.at) < FRESH_MS && (!kept.list.length || kept.list[0].checkpoints)) return kept.list;
  const c = await (await kv()).findOne({ _id: "sureship" });
  if (!c) return kept?.list ?? [];
  try {
    const get = async (force2: boolean) => fetch(`${API}/shipments`, { headers: { Authorization: `Bearer ${await tokenOf(c, force2)}` }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
    let r = await get(false);
    if (r.status === 401) r = await get(true);
    if (!r.ok) throw new Error(`SureShip didn't give the shipments (${r.status})`);
    const j = (await r.json()) as { shipments?: Record<string, unknown>[] };
    const list = (j.shipments ?? []).filter((s) => s.isArchived !== true).map(shipLite).filter((s) => s.pi || s.invoice);
    await (await keptCol()).replaceOne({ _id: "sureship_ships" }, { at: new Date().toISOString(), list }, { upsert: true });
    return list;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[sureship] ${msg}`);
    // Not again for 5 minutes (SureShip on Render may be waking up).
    await (await keptCol()).updateOne({ _id: "sureship_ships" }, { $set: { error: msg.slice(0, 200), at: new Date(Date.now() - FRESH_MS + 5 * 60_000).toISOString() }, $setOnInsert: { list: [] } }, { upsert: true });
    return kept?.list ?? [];
  }
}

/* ---------------- Manual stock (owner, 1 Dec: Arti keeps the counts there) ---------------- */

type StockKept = { _id: string; at: string; items: SsItem[]; error?: string };
const stockCol = async () => (await db()).collection<StockKept>("kv");

/**
 * Her "Manual stock" sheet (GET /api/manual-stock → { categories, items }), read again when older than 30 minutes (or
 * `force`). Never throws: the last copy stays, and none at all = stock unknown (not Zoho's figures).
 */
export async function manualStock(force = false): Promise<{ items: SsItem[]; at?: string; error?: string }> {
  const kept = await (await stockCol()).findOne({ _id: "sureship_stock" });
  if (!force && kept && Date.now() - Date.parse(kept.at) < FRESH_MS) return kept;
  const c = await (await kv()).findOne({ _id: "sureship" });
  if (!c) return kept ?? { items: [] };
  try {
    const get = async (force2: boolean) => fetch(`${API}/manual-stock`, { headers: { Authorization: `Bearer ${await tokenOf(c, force2)}` }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
    let r = await get(false);
    if (r.status === 401) r = await get(true);
    if (!r.ok) throw new Error(`SureShip didn't give the stock (${r.status})`);
    type Cat = { _id?: string; name?: string };
    type It = { _id?: string; name?: string; size?: string; quantity?: number; categoryId?: string; isArchived?: boolean };
    const j = (await r.json()) as { categories?: Cat[]; items?: It[] };
    const cats = new Map((j.categories ?? []).map((x) => [String(x._id), String(x.name ?? "")]));
    const items: SsItem[] = (j.items ?? []).filter((i) => i._id && i.isArchived !== true).map((i) => ({
      id: String(i._id), name: `${String(i.name ?? "").trim()}${i.size ? ` ${String(i.size).trim()}` : ""}`, cat: cats.get(String(i.categoryId)) ?? "", qty: Number(i.quantity) || 0,
    }));
    const at = new Date().toISOString();
    await (await stockCol()).replaceOne({ _id: "sureship_stock" }, { at, items }, { upsert: true });
    return { items, at };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[sureship stock] ${msg}`);
    await (await stockCol()).updateOne({ _id: "sureship_stock" }, { $set: { error: msg.slice(0, 200), at: new Date(Date.now() - FRESH_MS + 5 * 60_000).toISOString() }, $setOnInsert: { items: [] } }, { upsert: true });
    return { items: kept?.items ?? [], at: kept?.at, error: msg };
  }
}

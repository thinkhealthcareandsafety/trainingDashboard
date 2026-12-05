import "server-only";
import { after } from "next/server";
import type { AedInvoice, PipelineDoc, Training, ZohoInvoice, ZohoLead, ZohoPayment, ZohoPI, ZohoQuote } from "./types";
import { fiscalYearStart, syncWindowStart, ymd } from "./dates";
import { db, mongoConfigured } from "./db";
import { kvDoc, readAll, readChanged, zohoDocsVersion } from "./cachedRead";
import { bump, localVersion } from "./changes";
import { checkGratitudeReplies } from "./gratitudeReplies";
import { checkAedReplies } from "./aedReplies";
import {
  type ItemSets, type Kind, type ZDoc, type ZItem, KINDS, OPEN_ORDER, OPEN_QUOTE, docIdOf, fetchAllLeads, fetchDetail, fetchInvoicePaymentRows,
  fetchContactEntry, fetchItems, fetchNewestVendors, fetchRecentLeads, fetchTeam, itemSets, listByItem, listChangedSince, listNewest, lmtOf, newestChange, pool, takeZohoCalls, toAedInvoice,
  toInvoice, toPI, toPayments, toPipeline, toQuote, toTrainings, zohoConfigured,
} from "./zoho";

/*
 * Zoho Books data lives in MongoDB, not in server memory, so any number of server instances (or a serverless host
 * that restarts often) serve the same copy and page loads never call Zoho. One sync runs at a time (a lock in
 * MongoDB) and only asks Zoho for what changed since the last one:
 *   - documents: each kind listed newest-change-first, stopping at the last change already seen (usually 1 call);
 *   - customers: the 200 most recently changed (1 call); payments: only for paid invoices that changed;
 *   - the 9 am and 2 pm syncs are full checks: every tracked document by item (catches deletions), the full
 *     customer list, items and team. "Sync now" is one too, unless a full check ran in the last 10 minutes.
 * Schedule (owner, 12 Nov: "live sync, every minute, keep the limit 2500"): every minute, 9 am–8 pm IST, Monday–Saturday,
 *   while anyone has the dashboard open (its heartbeat asks each minute), paced so the day stays under the limit — a
 *   sync runs only while today's calls are on or under the pace line (paceAllowance); none on Sunday; "Sync now" any time.
 * MongoDB is updated as part of each sync, so pages show the new data as soon as it finishes.
 * Zoho calls are counted per day; automatic syncing pauses at 95% of ZOHO_DAILY_LIMIT.
 * A quick sync costs about 5 calls (owner, 17 Nov): one change listing per kind shared by both copies (sharedChanges),
 * recent customers, one kind's deletion sweep; the more of the day it fits under the limit, the closer to every minute.
 */

/** AedSmartx board start date (see HANDOFF #48). */
export const AED_SINCE = "2026-09-01";
const DAILY_LIMIT = Number(process.env.ZOHO_DAILY_LIMIT) || 2500;
const LOCK_MS = 5 * 60_000;
const FORCE_GAP_MS = 60_000; // "Sync now" at most once a minute, for everyone together
const FULL_GAP_MS = 10 * 60_000; // "Sync now" is a full check (catches deletions) unless one ran in the last 10 min
const RETRY_MS = 5 * 60_000; // after a failed automatic sync, wait before trying again
const IST_MS = 330 * 60_000;
/** Automatic syncs: on the hour, 9 am–7 pm IST, Mon–Sat. The 9 am and 2 pm ones are full checks. */
const SYNC_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const FULL_HOURS = [9, 14];

const trainingSince = () => ymd(syncWindowStart(new Date())); // Follow-ups: current + previous fiscal year
const overviewSince = () => ymd(fiscalYearStart(new Date())); // Overview: current fiscal year

/** UTC time of an IST wall-clock hour, `dayOffset` days from today (IST). */
function istAt(dayOffset: number, hour: number, now: number): number {
  const ist = new Date(now + IST_MS);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + dayOffset, hour) - IST_MS;
}
/** The most recent scheduled time (one of `hours`, Mon–Sat IST) at or before now — 0 if none in the last week. */
export function lastSlot(hours: number[], now = Date.now()): number {
  const desc = [...hours].sort((a, b) => b - a);
  for (let d = 0; d >= -8; d--) {
    for (const h of desc) {
      const t = istAt(d, h, now);
      if (t <= now && new Date(t + IST_MS).getUTCDay() !== 0) return t;
    }
  }
  return 0;
}
/** An automatic sync is due when a scheduled hour has passed since the last successful sync. */
export const scheduledSyncDue = (syncedAt?: string, now = Date.now()) => lastSlot(SYNC_HOURS, now) > (syncedAt ? new Date(syncedAt).getTime() : 0);

/* ---------------- Live sync: every 10 minutes, paced to the daily limit ---------------- */

// Owner, 26 Nov (the host paused the site for server time): tabs still ask each minute, the server syncs at most every 5.
// 30 Nov: every 10 — Vercel's 4 h of CPU a month was running out in ~3½ weeks ("Sync now" still syncs at once).
export const LIVE_EVERY_MS = 10 * 60_000;
const DAY_START = 9, DAY_END = 20; // 9 am–8 pm IST
const WINDOW_MIN = (DAY_END - DAY_START) * 60;
const MORNING = 400; // calls allowed straight away: the 9 am full check and the first syncs never wait

/** Minutes since 9 am IST today (negative before), and whether today is a sync day (Mon–Sat) inside 9 am–8 pm. */
function syncClock(now: number): { minutes: number; open: boolean } {
  const ist = new Date(now + IST_MS);
  const minutes = (ist.getUTCHours() - DAY_START) * 60 + ist.getUTCMinutes();
  return { minutes, open: ist.getUTCDay() !== 0 && minutes >= 0 && minutes < WINDOW_MIN };
}

/** The calls today may have used by now: MORNING at 9 am, rising evenly to 95% of the limit at 8 pm. */
export function paceAllowance(now = Date.now(), limit = DAILY_LIMIT): number {
  const cap = limit * 0.95;
  const { minutes } = syncClock(now);
  return Math.min(cap, MORNING + (cap - MORNING) * Math.min(1, Math.max(0, minutes) / WINDOW_MIN));
}

/** A live sync is due: inside 9 am–8 pm Mon–Sat, a minute since the last one, and today's calls on or under the pace. */
export function liveSyncDue(syncedAt: string | undefined, callsToday: number, now = Date.now(), limit = DAILY_LIMIT): boolean {
  if (!syncClock(now).open) return false;
  if (syncedAt && now - new Date(syncedAt).getTime() < LIVE_EVERY_MS) return false;
  return callsToday <= paceAllowance(now, limit);
}
/** When the next sync can run: within 9 am–8 pm a minute after the last one, else 9 am on the next sync day. */
export function nextLiveSync(syncedAt: string | undefined, now = Date.now()): number {
  if (syncClock(now).open) return Math.max(now, (syncedAt ? new Date(syncedAt).getTime() : 0) + LIVE_EVERY_MS);
  return nextSlot(now);
}

/** The next scheduled time after now (on the hour, 9 am–7 pm IST, Mon–Sat). */
export function nextSlot(now = Date.now()): number {
  for (let d = 0; d <= 8; d++) {
    for (const h of SYNC_HOURS) {
      const t = istAt(d, h, now);
      if (t > now && new Date(t + IST_MS).getUTCDay() !== 0) return t;
    }
  }
  return 0;
}
/** Blank fields are left out (not stored as null), so customers look exactly as Zoho sent them. */
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;
const istDay = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/* ---------------- MongoDB ---------------- */

type StoredDoc = { _id: string; kind: Kind; id: string; lmt: string; date: string; status: string; training: boolean; aed: boolean; doc: ZDoc };
type StoredPayments = { _id: string; lmt: string; rows: ZDoc[] };
type SyncState = {
  _id: "zoho_state";
  version: number;
  syncedAt?: string;
  error?: string;
  cursors: Partial<Record<Kind, string>>;
  customersAt?: number;
  reconcileAt?: number;
  itemsAt?: number;
  usersAt?: number;
  quietLogHour?: string; // live sync: the hour whose quiet sync is already in the log
  foldersAt?: number; // customer / vendor folders in WorkDrive, hourly (owner, 26 Nov: less server time)
  mailAt?: number; // the reply checks and training reminders, hourly even with the live sync
  attemptAt?: number; // last sync attempt (successful or not)
  sweepTurn?: number; // live sync: whose deletions the next quick sync checks (estimates / salesorders / invoices in turn)
};

const col = async <T extends { _id: string }>(name: string) => (await db()).collection<T>(name);
const kv = async () => (await db()).collection<{ _id: string } & Record<string, unknown>>("kv");

/* ---------------- Sync log ---------------- */

/** What started a sync: an open page's heartbeat, a scheduler (GitHub / Vercel cron), a data request, or Sync now. */
export type SyncTrigger = { trigger: "heartbeat" | "scheduler" | "page" | "manual" | "first"; source?: string; by?: string };
export type DocChange = { kind: Kind; number: string; customer: string; action: "new" | "updated" | "removed" };
/**
 * One line per sync (and per scheduler call that found nothing due), kept 90 days in `zohoSyncLog` — so "did the
 * 3 pm sync happen, and what did it bring in?" can be answered later. Writing it never breaks a sync.
 */
export type SyncLogEntry = SyncTrigger & {
  at: Date; // start
  ms?: number;
  result: "ok" | "failed" | "paused" | "not due" | "busy";
  mode?: "full" | "quick";
  error?: string;
  calls?: number;
  docs?: DocChange[];
  payments?: string[]; // invoice numbers whose payments were (re)read
  customers?: string[]; // new or changed customers
  customersRemoved?: number;
  folders?: string[]; // customer folders made in WorkDrive SALES (customerFolders.ts)
  vendorFolders?: string[]; // … and vendor folders in PURCHASE
  folderError?: string;
  replies?: number; // new replies to Fulfillment gratitude emails (Zoho Mail, learn@)
  sales?: number; // Sales board copy (salesSync.ts): documents changed + invoices whose payments were read
  salesError?: string;
  mailError?: string; // checking them failed — the Zoho Books sync itself still counts
  aedReplies?: number; // new replies to the AedSmartx onboarding emails (Zoho Mail, hello@)
  aedMailError?: string;
  reminders?: number; // training reminder emails sent (learn@ → the trainers)
  reminderError?: string;
  whatsapp?: number; // training reminders sent by WhatsApp (Anantya), one per person
  whatsappError?: string;
};
const LOG_DAYS = 90;
const ITEMS_EVERY_MS = 60 * 60_000; // the item list (identifiers) is read again at least this often
const LOG_LIST_MAX = 60; // names kept per entry (counts stay exact)
const NUMBER_KEY: Record<Kind, string> = { estimates: "estimate_number", salesorders: "salesorder_number", invoices: "invoice_number" };
const G2 = globalThis as unknown as { __thLogIndex?: Promise<unknown> };
const syncLog = async () => {
  const c = (await db()).collection<SyncLogEntry>("zohoSyncLog");
  G2.__thLogIndex ??= c.createIndex({ at: 1 }, { expireAfterSeconds: LOG_DAYS * 86_400 }).catch(() => (G2.__thLogIndex = undefined));
  return c;
};
export async function writeSyncLog(e: SyncLogEntry): Promise<void> {
  try {
    const cap = <T>(xs?: T[]) => (xs && xs.length > LOG_LIST_MAX ? xs.slice(0, LOG_LIST_MAX) : xs);
    const row = Object.fromEntries(Object.entries({ ...e, docs: cap(e.docs), payments: cap(e.payments), customers: cap(e.customers) }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
    await (await syncLog()).insertOne(row as SyncLogEntry);
  } catch (err) {
    console.error(`[zoho sync] could not write the sync log: ${err}`);
  }
}
/** Log entries for one IST calendar day (`YYYY-MM-DD`), oldest first, plus that day's Zoho call count. */
export async function readSyncLog(day: string) {
  const start = new Date(Date.parse(`${day}T00:00:00Z`) - IST_MS);
  const end = new Date(start.getTime() + 86_400_000);
  const c = await syncLog();
  const [entries, first, calls] = await Promise.all([
    c.find({ at: { $gte: start, $lt: end } }, { projection: { _id: 0 } }).sort({ at: 1 }).toArray(),
    c.find({}, { projection: { at: 1 } }).sort({ at: 1 }).limit(1).next(),
    (await kv()).findOne({ _id: `zoho_calls:${day}` }),
  ]);
  return { day, entries, calls: Number(calls?.n ?? 0), logSince: first?.at, hours: SYNC_HOURS, fullHours: FULL_HOURS };
}

async function loadState(): Promise<SyncState> {
  const s = (await (await kv()).findOne({ _id: "zoho_state" })) as SyncState | null;
  return s ?? { _id: "zoho_state", version: 0, cursors: {} };
}

async function acquireLock(): Promise<string | null> {
  const owner = Math.random().toString(36).slice(2);
  const now = Date.now();
  try {
    const r = await (await kv()).findOneAndUpdate(
      { _id: "zoho_sync_lock", $or: [{ until: { $lt: now } }, { until: { $exists: false } }] },
      { $set: { until: now + LOCK_MS, owner } },
      { upsert: true, returnDocument: "after" },
    );
    return r?.owner === owner ? owner : null;
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return null; // someone else holds it
    throw e;
  }
}
const releaseLock = async (owner: string) => (await kv()).updateOne({ _id: "zoho_sync_lock", owner }, { $set: { until: 0 } });

export async function zohoCallsToday(): Promise<number> {
  const d = await (await kv()).findOne({ _id: `zoho_calls:${istDay()}` });
  return Number(d?.n ?? 0);
}
async function countCalls(): Promise<number> {
  const n = takeZohoCalls();
  if (n) await (await kv()).updateOne({ _id: `zoho_calls:${istDay()}` }, { $inc: { n } } as never, { upsert: true });
  return n;
}

/* ---------------- Sync ---------------- */

function classify(kind: Kind, d: ZDoc, sets: ItemSets) {
  const ids = ((d.line_items as ZDoc[]) ?? []).map((li) => String(li.item_id));
  // AED invoices count from AED_SINCE only, as in the full check — else an edited older one is added, then removed again.
  const aed = kind === "invoices" && String(d.date ?? "") >= AED_SINCE && ids.some((i) => sets.aed.has(i));
  return { training: ids.some((i) => sets.training.has(i)), aed };
}

/** Download, classify and store changed documents; returns how many tracked documents changed (each noted in `out`). */
async function storeDocs(kind: Kind, rows: ZDoc[], sets: ItemSets, out: DocChange[]): Promise<number> {
  const docs = await col<StoredDoc>("zohoDocs");
  const existing = new Map((await docs.find({ _id: { $in: rows.map((r) => `${kind}:${docIdOf(kind, r)}`) } }, { projection: { doc: 0 } }).toArray()).map((d) => [d._id, d]));
  let changed = 0;
  const note = (r: ZDoc, action: DocChange["action"]) => {
    changed++;
    out.push({ kind, number: String(r[NUMBER_KEY[kind]] ?? docIdOf(kind, r)), customer: String(r.customer_name ?? ""), action });
  };
  await pool(rows, 5, async (r) => {
    const id = docIdOf(kind, r);
    const key = `${kind}:${id}`;
    const lmt = lmtOf(r);
    const had = existing.get(key);
    if (had && had.lmt === lmt) return;
    if (String(r.status) === "void") {
      if (had) (await docs.deleteOne({ _id: key }), note(r, "removed"));
      return;
    }
    const d = await fetchDetail(kind, id);
    const { training, aed } = classify(kind, d, sets);
    if (!training && !aed) {
      if (had) (await docs.deleteOne({ _id: key }), note(r, "removed")); // no longer has a tracked item
      return;
    }
    await docs.replaceOne({ _id: key }, { kind, id, lmt, date: String(d.date), status: String(d.status), training, aed, doc: d }, { upsert: true });
    note(r, had ? "updated" : "new");
  });
  return changed;
}

/**
 * Live refresh (owner, 13 Nov): a document the dashboard itself just changed in Zoho (a Performa made or confirmed, a
 * quote sent or marked), stored exactly as the sync stores it, so every page shows it now rather than after the next
 * sync. The sync then finds the same last-modified time and leaves it. The caller bumps the "local" count (changes.ts).
 */
export async function putZohoDoc(kind: Kind, d: ZDoc): Promise<void> {
  const docs = await col<StoredDoc>("zohoDocs");
  const id = docIdOf(kind, d);
  const key = `${kind}:${id}`;
  if (String(d.status) === "void") { await docs.deleteOne({ _id: key }); return; }
  const sets = itemSets((((await kvDoc<{ items?: ZItem[] }>("zoho_items"))?.items) as ZItem[]) ?? []);
  const { training, aed } = classify(kind, d, sets);
  if (!training && !aed) return; // not a document this copy keeps
  await docs.replaceOne({ _id: key }, { kind, id, lmt: lmtOf(d), date: String(d.date), status: String(d.status), training, aed, doc: d }, { upsert: true });
}

/** Full check (first sync, then every 6 h): every tracked document, by item; removes what Zoho no longer has. */
async function reconcile(state: SyncState, sets: ItemSets, out: DocChange[]): Promise<number> {
  const docs = await col<StoredDoc>("zohoDocs");
  const since = trainingSince();
  let changed = 0;
  for (const kind of KINDS) {
    const lists = [
      ...[...sets.training].map((item) => ({ item, since })),
      ...(kind === "invoices" ? [...sets.aed].map((item) => ({ item, since: AED_SINCE })) : []),
    ];
    const listed = new Map<string, ZDoc>();
    for (const rows of await pool(lists, 4, ({ item, since }) => listByItem(kind, item, since))) {
      for (const r of rows) if (String(r.status) !== "void") listed.set(docIdOf(kind, r), r);
    }
    const cursor = await newestChange(kind, since); // incremental syncing continues from here
    changed += await storeDocs(kind, [...listed.values()], sets, out);
    const gone = (await docs.find({ kind }, { projection: { id: 1, [`doc.${NUMBER_KEY[kind]}`]: 1, "doc.customer_name": 1 } }).toArray()).filter((d) => !listed.has(d.id));
    if (gone.length) {
      await docs.deleteMany({ _id: { $in: gone.map((d) => d._id) } });
      changed += gone.length;
      for (const d of gone) out.push({ kind, number: String(d.doc?.[NUMBER_KEY[kind]] ?? d.id), customer: String(d.doc?.customer_name ?? ""), action: "removed" });
      // Not listed by item can also mean an item left Training Services: docsGone asks Zoho before clearing anything.
      try { const { docsGone } = await import("./portalCleanup"); await docsGone(kind, gone.map((d) => d.id)); } catch (e) { console.error(`[zoho sync] portal cleanup failed: ${e instanceof Error ? e.message : e}`); }
    }
    if (cursor) state.cursors[kind] = cursor;
  }
  state.reconcileAt = Date.now();
  return changed;
}

/**
 * One listing per kind per sync, for both copies (owner, 17 Nov: "make zoho sync live … if it won't put a wall"). The
 * Training board's copy and the Sales board's list the same documents (same window, newest change first), each stopping
 * at its own bookmark; listing once from the older bookmark and handing each copy what's newer than its own saves three
 * Zoho calls a sync — the minute-by-minute sync then fits more of the day under the daily limit.
 */
export function sharedChanges(cursors: { training: Partial<Record<Kind, string>>; sales: Partial<Record<Kind, string>> }, list: (kind: Kind, cursor: string | undefined) => Promise<ZDoc[]> = (k, c) => listChangedSince(k, trainingSince(), c)) {
  const once = new Map<Kind, Promise<ZDoc[]>>();
  return (kind: Kind, cursor: string | undefined): Promise<ZDoc[]> => {
    if (!once.has(kind)) {
      const t = cursors.training[kind], s = cursors.sales[kind];
      // The older of the two bookmarks; with only one (the Sales copy then lists everything itself), that one.
      once.set(kind, list(kind, t && s ? (t < s ? t : s) : t ?? s));
    }
    return once.get(kind)!.then((rows) => (cursor ? rows.filter((r) => lmtOf(r) > cursor) : rows));
  };
}

/** Between full checks: only documents changed since the last sync (newest change first). */
async function incremental(state: SyncState, sets: ItemSets, out: DocChange[], changes?: ReturnType<typeof sharedChanges>): Promise<number> {
  let changed = 0;
  for (const kind of KINDS) {
    const rows = changes ? await changes(kind, state.cursors[kind]) : await listChangedSince(kind, trainingSince(), state.cursors[kind]);
    if (!rows.length) continue;
    changed += await storeDocs(kind, rows, sets, out);
    state.cursors[kind] = rows.map(lmtOf).reduce((a, b) => (b > a ? b : a), state.cursors[kind] ?? "");
  }
  return changed;
}

/**
 * Which stored documents Zoho no longer lists (deleted), judged only inside the span the listing covers: everything since
 * the window start when Zoho had no more pages, else only dates newer than the oldest row listed (a document on the
 * cut-off date may sit on the next page). Pure.
 */
export function goneFromList(stored: { id: string; date: string }[], rows: ZDoc[], more: boolean, since: string, kind: Kind): string[] {
  const listed = new Set(rows.filter((r) => String(r.status) !== "void").map((r) => docIdOf(kind, r)));
  const floor = more ? rows.map((r) => String(r.date ?? "")).filter(Boolean).reduce((a, b) => (b < a ? b : a), "9999-12-31") : since;
  return stored.filter((d) => (more ? d.date > floor : d.date >= floor) && !listed.has(d.id)).map((d) => d.id);
}

/**
 * Deletions between full checks (owner, 13 Nov: "deletion should be the same as any update"): Zoho's change list never
 * shows a deleted document, so each quick sync lists one kind's newest documents (one call) and removes what our copies
 * (the Training board's and the Sales board's) hold in that span but Zoho no longer lists. The kinds take turns, so each
 * is checked every third sync; older deletions are left to the 9 am / 2 pm full checks. Never fails the sync.
 */
async function sweepDeleted(state: SyncState, out: DocChange[]): Promise<number> {
  const kind = KINDS[(state.sweepTurn ?? 0) % KINDS.length];
  state.sweepTurn = ((state.sweepTurn ?? 0) + 1) % KINDS.length;
  const since = trainingSince();
  const { rows, more } = await listNewest(kind, since);
  // Safety: an empty answer is never taken as "everything was deleted", and a sweep that would remove more than a few
  // leaves it to the full check (a glitch in Zoho's list must not empty the boards).
  if (!rows.length) return 0;
  const MAX = 5;
  const docs = await col<StoredDoc>("zohoDocs");
  const stored = (await docs.find({ kind }, { projection: { id: 1, kind: 1, date: 1, [`doc.${NUMBER_KEY[kind]}`]: 1, "doc.customer_name": 1 } }).toArray()).filter((d) => d.kind === kind);
  const gone = new Set(goneFromList(stored, rows, more, since, kind));
  if (gone.size > MAX) { console.warn(`[zoho sync] ${gone.size} ${kind} look deleted: left to the full check`); return 0; }
  const removed = stored.filter((d) => gone.has(d.id));
  if (removed.length) {
    await docs.deleteMany({ _id: { $in: removed.map((d) => d._id) } });
    for (const d of removed) out.push({ kind, number: String(d.doc?.[NUMBER_KEY[kind]] ?? d.id), customer: String(d.doc?.customer_name ?? ""), action: "removed" });
    // What the coordinators' portal built on them goes too (owner, 13 Nov) — once Zoho confirms each is really deleted.
    const { docsGone } = await import("./portalCleanup");
    await docsGone(kind, removed.map((d) => d.id));
  }
  const { noteDeleted } = await import("./writeThrough");
  // The Sales board's copy keeps every document; the same check, the same span.
  const sales = await col<{ _id: string; kind: Kind; id: string; date: string }>("salesDocs");
  const salesStored = (await sales.find({ kind }, { projection: { id: 1, kind: 1, date: 1 } }).toArray()).filter((d) => d.kind === kind);
  const salesGone = new Set(goneFromList(salesStored, rows, more, since, kind));
  // Remembered, so the slower copies (Reports, quotes sent from here) skip them too.
  await noteDeleted(kind, [...new Set([...removed.map((d) => d.id), ...(salesGone.size <= MAX ? salesGone : [])])]);
  if (salesGone.size && salesGone.size <= MAX) {
    await sales.deleteMany({ _id: { $in: salesStored.filter((d) => salesGone.has(d.id)).map((d) => d._id) } });
    await bump("local"); // the Sales copy's cache keys on it
  }
  return removed.length;
}

/**
 * Payments, for every training invoice that has received money and changed since its payments were read. Not just
 * "paid" / "partially_paid": a part-paid invoice past its due date is "overdue" in Zoho (e.g. 2026-01-428, payment #1923).
 */
async function syncPayments(sets: ItemSets, out: string[]): Promise<number> {
  const docs = await col<StoredDoc>("zohoDocs");
  const pays = await col<StoredPayments>("zohoPayments");
  const paid = await docs.find(
    { kind: "invoices", training: true, $or: [{ status: { $in: ["paid", "partially_paid"] } }, { "doc.payment_made": { $gt: 0 } }] },
    // Only what's compared and logged (4 Dec: the whole documents were 1 MB each quick sync on the slowed free database).
    { projection: { id: 1, "doc.last_modified_time": 1, "doc.invoice_number": 1 } },
  ).toArray();
  const have = new Map((await pays.find({}, { projection: { rows: 0 } }).toArray()).map((p) => [p._id, p.lmt]));
  const stale = paid.filter((d) => have.get(d.id) !== String(d.doc.last_modified_time ?? ""));
  await pool(stale, 4, async (d) => {
    const rows = await fetchInvoicePaymentRows(d.id);
    await pays.replaceOne({ _id: d.id }, { lmt: String(d.doc.last_modified_time ?? ""), rows }, { upsert: true });
    out.push(String(d.doc.invoice_number ?? d.id));
  });
  void sets;
  return stale.length;
}

/**
 * One sync. Returns "busy" if another instance is syncing, "skipped" when the daily budget is nearly used.
 * `force` = someone pressed "Sync now": it runs even when the budget has paused automatic syncing.
 */
export async function runSync({ force = false, full = false, ...who }: { force?: boolean; full?: boolean } & Partial<SyncTrigger> = {}): Promise<"done" | "busy" | "skipped"> {
  if (!zohoConfigured() || !mongoConfigured()) return "skipped";
  const owner = await acquireLock();
  if (!owner) return "busy";
  const state = await loadState();
  const log: SyncLogEntry = { trigger: who.trigger ?? (force ? "manual" : "page"), source: who.source, by: who.by, at: new Date(), result: "ok", docs: [], payments: [], customers: [] };
  let changed = 0;
  let error: string | undefined;
  try {
    if ((await zohoCallsToday()) >= DAILY_LIMIT * 0.95 && !force) {
      error = "Zoho's daily API allowance is nearly used — automatic syncing paused until tomorrow (Sync now still works).";
      log.result = "paused";
      return "skipped";
    }
    const now = Date.now();
    const store = await kv();
    // Items decide which documents are tracked (Training Services / the four Follow-ups items / All AEDs).
    // Full check at the 9 am / 2 pm slots (or whenever one was missed, or on an empty database), and on "Sync now".
    const fullDue = full || !state.reconcileAt || state.reconcileAt < lastSlot(FULL_HOURS, now) || KINDS.some((k) => !state.cursors[k]);
    log.mode = fullDue ? "full" : "quick";
    // With the hash check (kvDoc): 250 KB only when it changed. Copied, as kvDoc hands out its shared copy.
    let items = (((await kvDoc<{ items?: ZItem[] }>("zoho_items"))?.items as ZItem[] | undefined) ?? undefined)?.slice();
    // Also once an hour (~6 calls): an item's identifier changed in Zoho (owner, 3 Nov: "Fire Blankets") shows without
    // waiting for 2 pm. Only a real change counts as one — else every open tab would re-download the board hourly.
    const itemsStale = now - (state.itemsAt ?? 0) > ITEMS_EVERY_MS;
    if (!items?.length || fullDue || itemsStale) {
      const fresh = await fetchItems();
      const differs = JSON.stringify(fresh) !== JSON.stringify(items ?? []);
      if (differs) await store.replaceOne({ _id: "zoho_items" }, { items: fresh }, { upsert: true });
      items = fresh;
      state.itemsAt = now;
      if (differs) changed++;
    }
    const sets = itemSets(items);
    // Customers.
    const customers = await col<ZohoLead & { _id: string }>("zohoCustomers");
    if (!state.customersAt || fullDue) {
      const all = await fetchAllLeads();
      if (all.length) {
        const had = new Map((await customers.find({}, { projection: { lastModified: 1 } }).toArray()).map((l) => [l._id, l.lastModified]));
        log.customers = all.filter((l) => had.get(l.contactId) !== l.lastModified).map((l) => l.name);
        await customers.bulkWrite(all.map((l) => ({ replaceOne: { filter: { _id: l.contactId }, replacement: clean(l), upsert: true } })), { ordered: false });
        log.customersRemoved = (await customers.deleteMany({ _id: { $nin: all.map((l) => l.contactId) } })).deletedCount || undefined;
      }
      state.customersAt = now;
      changed++;
    } else {
      const recent = await fetchRecentLeads();
      const have = new Map((await customers.find({ _id: { $in: recent.map((l) => l.contactId) } }).toArray()).map((l) => [l._id, l.lastModified]));
      const fresh = recent.filter((l) => have.get(l.contactId) !== l.lastModified);
      if (fresh.length) {
        await customers.bulkWrite(fresh.map((l) => ({ replaceOne: { filter: { _id: l.contactId }, replacement: clean(l), upsert: true } })), { ordered: false });
        log.customers = fresh.map((l) => l.name);
        changed++;
      }
    }
    // A WorkDrive folder for each new customer (owner, 23 Nov; Sprints I148) and vendor (24 Nov). Never fails the sync.
    if (fullDue || now - (state.foldersAt ?? 0) >= 60 * 60_000) try {
      state.foldersAt = now;
      const f = await import("./customerFolders");
      const made = await f.makeCustomerFolders(new Date(), fetchContactEntry);
      if (made.length) log.folders = made;
      const vendors = await f.makeVendorFolders(fetchNewestVendors);
      if (vendors.length) log.vendorFolders = vendors;
    } catch (e) {
      log.folderError = e instanceof Error ? e.message : String(e);
      console.error(`[customer folders] failed: ${log.folderError}`);
    }
    // New PO PDFs in WorkDrive (poFolder.ts): read, so the Invoice Converter shows "PO found". Paused (poAuto.ts).
    if ((await import("./poAuto")).PO_AUTO_SCAN) try {
      await (await import("./poFolder")).scanPoFolderQuietly(10_000);
    } catch (e) {
      console.error(`[po folder] failed: ${e instanceof Error ? e.message : e}`);
    }
    // Team (Zoho users).
    if (!state.usersAt || fullDue) {
      await store.replaceOne({ _id: "zoho_users" }, { team: await fetchTeam() }, { upsert: true });
      state.usersAt = now;
      changed++;
    }
    // Documents and payments. A quick sync lists each kind once for both copies (see sharedChanges).
    const { salesCursors } = await import("./salesSync");
    const changes = fullDue ? undefined : sharedChanges({ training: { ...state.cursors }, sales: await salesCursors().catch(() => ({})) });
    changed += fullDue ? await reconcile(state, sets, log.docs!) : await incremental(state, sets, log.docs!, changes);
    // Deletions as fast as changes (owner, 13 Nov): one kind's newest documents each quick sync (the full check covers all).
    if (!fullDue) {
      try {
        changed += await sweepDeleted(state, log.docs!);
      } catch (e) {
        console.error(`[zoho sync] deletion check failed: ${e instanceof Error ? e.message : e}`);
      }
    }
    changed += await syncPayments(sets, log.payments!);
    // The Sales board's own copy (owner, 30 Oct) — on its own, so a problem there never fails the Training board's sync.
    try {
      const { syncSales } = await import("./salesSync");
      const s = await syncSales(fullDue, changes);
      log.sales = s.docs + s.payments || undefined;
    } catch (e) {
      log.salesError = e instanceof Error ? e.message : String(e);
      console.error(`[sales sync] failed: ${log.salesError}`);
    }
    // The reply checks and the training reminders stay hourly (live sync, 12 Nov): Zoho Mail has its own limits, and a
    // reminder doesn't need minute precision. On the full checks too.
    if (!fullDue && now - (state.mailAt ?? 0) < 60 * 60_000) return "done";
    state.mailAt = now;
    // Replies to the gratitude emails ride along; a mail problem never fails the Books sync.
    try {
      log.replies = (await checkGratitudeReplies()) || undefined;
    } catch (e) {
      log.mailError = e instanceof Error ? e.message : String(e);
      console.error(`[zoho mail] checking replies failed: ${log.mailError}`);
    }
    // So do replies to Priyanka's AedSmartx emails (hello@) — on their own, so one mailbox's trouble doesn't hide the other's.
    try {
      log.aedReplies = (await checkAedReplies()) || undefined;
    } catch (e) {
      log.aedMailError = e instanceof Error ? e.message : String(e);
      console.error(`[zoho mail] checking AedSmartx replies failed: ${log.aedMailError}`);
    }
    // Training reminder emails (learn@ → the trainers) ride along too — on their own, like the reply checks.
    try {
      const { runTrainingReminders } = await import("./trainingReminders"); // (imported here: it builds the boards from this module)
      const r = await runTrainingReminders();
      log.reminders = r.emails || undefined;
      log.reminderError = r.error;
      log.whatsapp = r.whatsapp || undefined;
      log.whatsappError = r.whatsappError;
    } catch (e) {
      log.reminderError = e instanceof Error ? e.message : String(e);
      console.error(`[reminders] failed: ${log.reminderError}`);
    }
    return "done";
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    console.error(`[zoho sync] failed: ${error}`); // shows in Vercel's logs
    log.result = "failed";
    return "done";
  } finally {
    state.attemptAt = Date.now();
    if (changed) state.version = (state.version ?? 0) + 1;
    if (!error) state.syncedAt = new Date().toISOString();
    state.error = error;
    // Live sync: a sync that brought nothing in is logged once an hour (the log's hour view still shows it ran), not each minute.
    const hour = new Date(Date.now() + IST_MS).toISOString().slice(0, 13);
    const quiet = !error && log.result === "ok" && log.mode === "quick" && !changed && !log.replies && !log.aedReplies && !log.reminders && !log.whatsapp && !log.sales && log.trigger !== "manual";
    const skipLog = quiet && state.quietLogHour === hour;
    if (quiet) state.quietLogHour = hour;
    await (await kv()).replaceOne({ _id: "zoho_state" }, state as unknown as Record<string, unknown>, { upsert: true });
    if (!error && log.result === "ok") await piDatesAfterSync();
    log.calls = await countCalls();
    await releaseLock(owner);
    if (!skipLog) await writeSyncLog({ ...log, ms: Date.now() - log.at.getTime(), error });
  }
}

/**
 * The PI's Training Date in Zoho → the Training board (owner, 4 Dec: two-way, piTrainingDate.ts), once the sync has saved
 * its new version (4 Dec live test: run mid-sync, a warm server read its old copy and the date came one sync late). Only
 * when the copy moved since the last look (building the board costs CPU), and on its own: it never fails the sync. Loads
 * the copy only on a server that already holds it, or when a PI's date looks new (piDatesMoved: ~40 KB).
 */
async function piDatesAfterSync(): Promise<void> {
  try {
    const pd = await import("./piTrainingDate");
    const snap = G.__thSnap || (await pd.piDatesMoved()) ? await getSnapshot() : null;
    if (snap && snap.version !== G.__thPiDatesAt) {
      G.__thPiDatesAt = snap.version;
      await pd.pullPiDates(snap);
    }
  } catch (e) {
    console.error(`[pi dates] failed: ${e instanceof Error ? e.message : e}`);
  }
}

/* ---------------- Reading the copy ---------------- */

type Snapshot = {
  version: number;
  syncedAt: string;
  attemptAt?: number;
  error?: string;
  customers: ZohoLead[];
  docs: StoredDoc[];
  payments: Map<string, ZDoc[]>;
  sets: ItemSets;
  team: string[];
  derived: Map<string, unknown>;
};
const G = globalThis as unknown as { __thSnap?: Snapshot | null; __thSnapLoading?: Promise<Snapshot | null> | null; __thPiDatesAt?: number };
G.__thSnap = null; // a code reload (dev) rebuilds the in-memory copy

async function readSnapshot(): Promise<Snapshot | null> {
  const [state, local] = await Promise.all([loadState(), localVersion().catch(() => 0)]);
  if (!state.syncedAt && !state.version) return null;
  // The copy changes with a sync (its version) or when the dashboard writes a document it just changed in Zoho
  // (writeThrough.ts, the "local" count: live refresh, 13 Nov). Kept apart so a sync saving its state can't undo it.
  const version = (state.version ?? 0) * 1_000_000 + local;
  const mem = G.__thSnap;
  if (mem && mem.version === version) {
    mem.syncedAt = state.syncedAt ?? mem.syncedAt;
    mem.attemptAt = state.attemptAt;
    mem.error = state.error;
    return mem;
  }
  // Only reload when the copy changed (one small read otherwise).
  G.__thSnapLoading ??= (async () => {
    const [customers, docs, pays, items, users] = await Promise.all([
      // Customers rarely change between syncs: download them only when they did (cachedRead.ts, 27 Oct).
      readAll<ZohoLead>("zohoCustomers").then((r) => r.docs),
      // Only the documents that changed since this server last read them (cachedRead.ts readChanged, 3 Dec).
      readChanged<StoredDoc>("zohoDocs", zohoDocsVersion(state.version ?? 0, local)),
      // Payments too (4 Dec): all of them were downloaded again on every reload.
      readChanged<StoredPayments>("zohoPayments"),
      kvDoc<{ items?: ZItem[] }>("zoho_items"),
      (await kv()).findOne({ _id: "zoho_users" }),
    ]);
    const snap: Snapshot = {
      version,
      syncedAt: state.syncedAt ?? new Date().toISOString(),
      attemptAt: state.attemptAt,
      error: state.error,
      customers: (customers as ZohoLead[]).map(clean),
      docs,
      payments: new Map(pays.map((p) => [p._id, p.rows])),
      sets: itemSets((items?.items as ZItem[]) ?? []),
      team: (users?.team as string[]) ?? [],
      derived: new Map(),
    };
    G.__thSnap = snap;
    return snap;
  })().finally(() => (G.__thSnapLoading = null));
  return G.__thSnapLoading;
}

const memo = <T>(s: Snapshot, key: string, build: () => T): T => {
  if (!s.derived.has(key)) s.derived.set(key, build());
  return s.derived.get(key) as T;
};

/**
 * The current copy, syncing as needed: the very first time it waits for a full sync; afterwards the copy is served
 * immediately and, once a scheduled hour has passed (9 am–7 pm IST, Mon–Sat), refreshed in the background after
 * the response. "Sync now" (`force`) waits for a sync, but runs at most once a minute for everyone together.
 */
export async function getSnapshot(force = false): Promise<Snapshot | null> {
  let snap = await readSnapshot();
  if (!snap) {
    // First ever sync: run it, or wait for the one another request already started (up to ~4.5 min).
    if ((await runSync({ trigger: "first" })) === "busy") {
      for (let i = 0; i < 90 && !snap; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        snap = await readSnapshot();
      }
      return snap;
    }
    return readSnapshot();
  }
  if (force) {
    if (await forceSync()) snap = (await readSnapshot()) ?? snap;
    return snap;
  }
  const retryOk = !snap.attemptAt || Date.now() - snap.attemptAt > RETRY_MS;
  if (retryOk && liveSyncDue(snap.syncedAt, await zohoCallsToday())) after(() => runSync({ trigger: "page" }).then(() => undefined, () => undefined));
  return snap;
}

/**
 * "Sync now": runs a sync and waits for it — at most once a minute for everyone together. False if it was too soon.
 * A quick one (4 Dec: a full check reads every document, ~2 min on the slowed free database); a full check (deletions
 * in Zoho too) only when asked (`wantFull`, the sync log's "Full check") and none ran in the last 10 minutes.
 */
export async function forceSync(by?: string, wantFull = false): Promise<false | "full" | "quick"> {
  const store = await kv();
  const last = Number((await store.findOne({ _id: "zoho_last_forced" }))?.at ?? 0);
  if (Date.now() - last <= FORCE_GAP_MS) return false;
  await store.replaceOne({ _id: "zoho_last_forced" }, { at: Date.now() }, { upsert: true });
  const { reconcileAt } = await loadState();
  const full = wantFull && (!reconcileAt || Date.now() - reconcileAt > FULL_GAP_MS);
  await runSync({ force: true, full, trigger: "manual", by });
  return full ? "full" : "quick";
}

/**
 * Heartbeat from every open page (the sidebar asks every 2 minutes): when a scheduled hour has passed, the sync runs
 * right here, inside the request, and the answer waits for it. Unlike after(), this can't be cut short once the
 * response has gone, so the hourly sync happens whenever anyone has the dashboard open; the external scheduler
 * (GitHub Actions → /api/cron/sync) covers the hours when nobody does.
 */
export async function syncIfDue(who: () => Promise<string | undefined> = async () => undefined): Promise<void> {
  const state = await loadState();
  const retryOk = !state.attemptAt || Date.now() - state.attemptAt > RETRY_MS;
  if (retryOk && liveSyncDue(state.syncedAt, await zohoCallsToday())) await runSync({ trigger: "heartbeat", by: await who() });
}

export type SyncStatus = { syncedAt?: string; error?: string; due: boolean; running: boolean; nextAt: number };

/**
 * The sidebar's heartbeat in one go (5 Dec, Vercel CPU): the sync state's three small fields, the lock and today's call
 * count, read once — runs the sync if it's due (then reads the status again), else answers from those reads. Was
 * syncIfDue + syncStatus: the whole state document and the call count read twice on every heartbeat from every tab.
 */
export async function syncHeartbeat(who: () => Promise<string | undefined> = async () => undefined): Promise<SyncStatus> {
  const store = await kv();
  const [state, lock, calls] = await Promise.all([
    store.findOne({ _id: "zoho_state" }, { projection: { syncedAt: 1, error: 1, attemptAt: 1 } }) as Promise<Pick<SyncState, "syncedAt" | "error" | "attemptAt"> | null>,
    store.findOne({ _id: "zoho_sync_lock" }, { projection: { until: 1 } }),
    zohoCallsToday(),
  ]);
  const retryOk = !state?.attemptAt || Date.now() - state.attemptAt > RETRY_MS;
  if (retryOk && liveSyncDue(state?.syncedAt, calls)) {
    await runSync({ trigger: "heartbeat", by: await who() });
    return syncStatus();
  }
  return statusOf(state, lock, calls);
}

const statusOf = (state: Pick<SyncState, "syncedAt" | "error"> | null, lock: Record<string, unknown> | null, calls: number): SyncStatus => ({
  syncedAt: state?.syncedAt,
  error: state?.error ?? undefined,
  due: liveSyncDue(state?.syncedAt, calls),
  running: Number(lock?.until ?? 0) > Date.now(),
  nextAt: nextLiveSync(state?.syncedAt),
});

/** Last successful sync, the next scheduled one, and whether one is running now. */
export async function syncStatus(): Promise<SyncStatus> {
  const [state, lock, calls] = await Promise.all([loadState(), (await kv()).findOne({ _id: "zoho_sync_lock" }), zohoCallsToday()]);
  return statusOf(state, lock, calls);
}

const newestFirst = <T extends { date: string; createdAt: string }>(xs: T[]) => [...xs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
const tracked = (s: Snapshot, kind: Kind, since: string, test: (d: StoredDoc) => boolean) =>
  s.docs.filter((d) => d.kind === kind && d.status !== "void" && d.date >= since && test(d));
const hasItem = (d: StoredDoc, ids: Set<string>) => ((d.doc.line_items as ZDoc[]) ?? []).some((li) => ids.has(String(li.item_id)));

/** Follow-ups board: customers + training quotations, PIs, invoices and their payments. */
export function pipelineData(s: Snapshot) {
  return memo(s, "pipeline", () => {
    const since = trainingSince();
    const ids = s.sets.quoteTraining;
    const quotes: ZohoQuote[] = tracked(s, "estimates", since, (d) => hasItem(d, ids)).map((d) => toQuote(d.doc, ids));
    const pis: ZohoPI[] = tracked(s, "salesorders", since, (d) => hasItem(d, ids)).map((d) => toPI(d.doc, ids));
    const invoices: ZohoInvoice[] = tracked(s, "invoices", since, (d) => hasItem(d, ids)).map((d) => toInvoice(d.doc, ids));
    const payments: ZohoPayment[] = invoices
      // Any invoice with money received — an overdue invoice can be part-paid too.
      .filter((i) => i.status === "paid" || i.status === "partially_paid" || (i.total ?? 0) - (i.balance ?? i.total ?? 0) > 0)
      .flatMap((i) => toPayments(i, s.payments.get(i.invoiceId) ?? []));
    const leads = [...s.customers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const distinct = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b));
    return {
      windowStart: since,
      leads,
      quotes: newestFirst(quotes),
      pis: newestFirst(pis),
      invoices: newestFirst(invoices),
      payments: newestFirst(payments),
      typeOptions: distinct(leads.map((l) => l.type)),
      sectorOptions: distinct(leads.map((l) => l.sector)),
    };
  });
}

/** AedSmartx board: invoices from AED_SINCE with an AED item. */
export function aedData(s: Snapshot): { windowStart: string; invoices: AedInvoice[] } {
  return memo(s, "aed", () => ({
    windowStart: AED_SINCE,
    invoices: newestFirst(tracked(s, "invoices", AED_SINCE, (d) => d.aed && hasItem(d, s.sets.aed)).map((d) => toAedInvoice(d.doc, s.sets.aed))),
  }));
}

/** Overview: training invoices of the current fiscal year, plus open quotes and booked sales orders. */
export function trainingsData(s: Snapshot): { trainings: Training[]; pipeline: PipelineDoc[]; lastYear: { date: string; amount: number }[] } {
  return memo(s, "trainings", () => {
    const since = overviewSince();
    const ids = s.sets.training;
    // Last fiscal year's training revenue by training date (the copy keeps invoices from its start) — for the forecast.
    const lastFrom = trainingSince();
    const lastYear = tracked(s, "invoices", lastFrom, (d) => d.training)
      .flatMap((d) => toTrainings(d.doc, ids))
      .filter((t) => t.trainingDate >= lastFrom && t.trainingDate < since && t.status !== "draft" && t.status !== "pending_approval")
      .map((t) => ({ date: t.trainingDate, amount: t.amount }));
    return {
      lastYear,
      trainings: tracked(s, "invoices", since, (d) => d.training).flatMap((d) => toTrainings(d.doc, ids)),
      pipeline: [
        ...tracked(s, "salesorders", since, (d) => d.training && OPEN_ORDER.has(d.status)).map((d) => toPipeline("salesorders", d.doc, ids)),
        ...tracked(s, "estimates", since, (d) => d.training && OPEN_QUOTE.has(d.status)).map((d) => toPipeline("estimates", d.doc, ids)),
      ].filter((x): x is PipelineDoc => x !== null),
    };
  });
}

/** Team members and customer names (pickers on follow-ups and calendar entries). */
export function metaData(s: Snapshot): { team: string[]; customers: string[] } {
  return memo(s, "meta", () => {
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return { team: uniq(s.team), customers: uniq(s.customers.map((c) => c.name)) };
  });
}

const uniqSorted = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
const GM = globalThis as unknown as { __thMeta?: { key: string; data: { team: string[]; customers: string[] } } | null };

/**
 * The pickers' names without loading the whole Zoho copy (4 Dec: /api/zoho/meta took ~4.6 s, on every page, because each
 * sync made getSnapshot reload every document's hash and all payments). Uses the snapshot when this server already has
 * the current one; otherwise only the customers (kept copy, cachedRead.ts) and the team list. Starts a due page sync the
 * same way getSnapshot does. Null: the first Zoho sync hasn't finished yet.
 */
/**
 * The Zoho copy's version (the same number a snapshot carries), without loading the copy: two tiny reads. Starts a due page
 * sync the way getSnapshot does. Null: the first sync hasn't finished (the caller loads it the usual way).
 */
export async function copyVersion(): Promise<{ version: number; syncedAt?: string; error?: string } | null> {
  const [state, local] = await Promise.all([loadState(), localVersion().catch(() => 0)]);
  if (!state.syncedAt && !state.version) return null;
  const retryOk = !state.attemptAt || Date.now() - state.attemptAt > RETRY_MS;
  if (retryOk && liveSyncDue(state.syncedAt, await zohoCallsToday())) after(() => runSync({ trigger: "page" }).then(() => undefined, () => undefined));
  return { version: (state.version ?? 0) * 1_000_000 + local, syncedAt: state.syncedAt, error: state.error };
}

export async function metaLite(): Promise<{ team: string[]; customers: string[]; error?: string } | null> {
  const v = await copyVersion();
  if (!v) {
    const snap = await getSnapshot(); // the very first sync
    return snap ? { ...metaData(snap), error: snap.error } : null;
  }
  const state = v;
  const mem = G.__thSnap;
  if (mem && mem.version === v.version) return { ...metaData(mem), error: state.error };
  const [{ docs, fp }, users] = await Promise.all([readAll<ZohoLead>("zohoCustomers"), (await kv()).findOne({ _id: "zoho_users" })]);
  const team = (users?.team as string[] | undefined) ?? [];
  const key = `${fp}|${team.join("\n")}`;
  if (!fp || GM.__thMeta?.key !== key) GM.__thMeta = { key, data: { team: uniqSorted(team), customers: uniqSorted(docs.map((c) => c.name)) } };
  return { ...GM.__thMeta.data, error: state.error };
}

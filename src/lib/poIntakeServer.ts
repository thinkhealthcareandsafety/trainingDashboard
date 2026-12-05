import "server-only";
import { createHash } from "crypto";
import { Binary } from "mongodb";
import { db } from "./db";
import { candidates, memoryKey, type CatalogItem, type Memory } from "./boq";
import { type PoLine, type PoStep, type QuoteForMatch, type QuoteHit, type ShipLite, type StepMark, PO_STEPS, guessCustomer, lineId, needsCustomerCheck, poDateOf, poFromFileName, poLines, rankQuotes, shipmentsOf, stepOf } from "./poIntake";
import { type PoAi, customerByGstin } from "./poReadRules";
import type { ZItem } from "./zoho";
import { type SsHit, ssCandidates, ssGuess } from "./sureshipStock";
import { kvDoc } from "./cachedRead";

/**
 * The Sales copy as this server keeps it (salesSync keptSalesDocs): only what changed since comes down (4 Dec: the
 * Logistics page read 0.2–1 MB of it from the slowed database per open, and 1.4 MB more every 30 minutes).
 */
type SalesDoc = { _id: string; id: string; kind: string; lmt?: string; row: Record<string, unknown> };
const keptSales = async (kind: string) => (await (await import("./salesSync")).keptSalesDocs<SalesDoc>()).filter((r) => r.kind === kind);

/*
 * Logistics Follow-ups, the server side (poIntake.ts has the rules). A purchase order is kept in `logiPos` with its PDF
 * (under 10 MB), the PDF's text, the items read off it (and what each was matched to), its customer, the quotation it
 * answers or the one made from it, the PI made, and its story steps. Emails to po@thinkhealth.in are looked at when the
 * page opens (at most every 3 minutes) or on "Check po@ now"; each email is read once (`logiMail`), each PDF on it
 * becomes a PO. A PO can also be added by hand (one that came on WhatsApp).
 */

export const PO_MAILBOX = "po@thinkhealth.in";
const MAX_PDF = 10 * 1024 * 1024;
const CHECK_EVERY_MS = 3 * 60_000;
const MAX_TEXT = 120_000;

type Src = { kind: "mail"; from: string; subject: string; at: string; messageId: string; folderId: string; attachmentId: string } | { kind: "upload"; by: string } | { kind: "zoho"; by: string } | { kind: "quote"; by: string };
export type PoDoc = {
  _id: string;
  source: Src;
  fileName: string;
  size: number;
  /** The file (a PDF, or a picture of the PO); none when the PO was written in the email itself. */
  pdf?: Binary;
  /** application/pdf, image/jpeg, image/png; missing = PDF (older ones). */
  mime?: string;
  /** sha256 of the file: the same PO forwarded again or also added by hand is kept once. */
  hash?: string;
  text: string;
  /** "due": a scan, its picture still to be read by a browser that has the page open. */
  look: "no" | "due" | "done" | "failed";
  poNumber: string;
  poDate?: string;
  customerId?: string;
  customerName?: string;
  /** How the customer was found: by email, company domain, name on the PO, the GST number on it, or picked by someone. */
  customerHow?: "email" | "domain" | "name" | "gst" | "picked";
  /** Someone checked the customer found for an email PO (5 Dec, Jasmeet: confirm, then quote and PI). */
  customerConfirmed?: { at: string; by: string };
  /** The email's own words (an emailed PO), read from po@ the first time someone opens it. */
  emailText?: string;
  /** Claude's full reading of the PO (owner, 2 Dec): customer, GST number, items and prices, payment terms. */
  ai?: PoAi;
  lines: PoLine[];
  /** Case 1: our quotation it answers (picked); case 2: the quotation made from it. */
  quote?: { id: string; number: string; made: boolean; sent: boolean; at: string; by: string };
  pi?: { id: string; number: string; at: string; by: string; poAttached: boolean; emailed?: { at: string; by: string; to: string[] } };
  steps: Partial<Record<PoStep, StepMark>>;
  hidden?: StepMark;
  createdAt: string;
};

const pos = async () => (await db()).collection<PoDoc>("logiPos");
/** With the PI made (here or in Zoho) there's no stock to check (owner, 1 Dec): that step counts as done. */
const stepsOf = (d: Pick<PoDoc, "steps" | "pi">): PoDoc["steps"] => (d.pi && !d.steps.stock ? { ...d.steps, stock: { at: d.pi.at, by: `PI ${d.pi.number}` } } : d.steps);
const kv = async () => (await db()).collection<{ _id: string; at?: string; error?: string }>("kv");
const newId = () => `po_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const now = () => new Date().toISOString();

/* ---------------- Reading a PDF ---------------- */

const IMAGE = /\.(jpe?g|png)$/i;
const mimeOf = (name: string) => (/\.png$/i.test(name) ? "image/png" : /\.jpe?g$/i.test(name) ? "image/jpeg" : "application/pdf");
const hashOf = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
/** A PO already here with the same file (forwarded again, or also added by hand). */
async function sameFile(hash: string): Promise<PoDoc | null> {
  return (await pos()).findOne({ hash }, { projection: { pdf: 0, text: 0 } });
}
/** An email that reads like a PO although nothing is attached (the order typed in the email). */
const PO_SUBJECT = /\b(p\.?\s?o\.?|purchase\s*order|work\s*order|order\s*(no|number|confirm|placed|for))\b/i;
const htmlText = (html: string) => html.replace(/<(br|\/p|\/div|\/tr|\/li)[^>]*>/gi, "\n").replace(/<\/t[dh]>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");

async function readPdf(bytes: Uint8Array, mime = "application/pdf"): Promise<{ text: string; look: PoDoc["look"] }> {
  if (mime.startsWith("image/")) return { text: "", look: "due" }; // a photo of the PO: read in the browser
  const { pdfText } = await import("./invoiceConverter");
  const text = (await pdfText(bytes).catch(() => "")).slice(0, MAX_TEXT);
  // Little text, or no item table: probably a scan; the browser reads its picture.
  const thin = text.replace(/\s+/g, "").length < 300 || !poLines(text).length;
  return { text, look: thin ? "due" : "no" };
}

async function customersLite() {
  return (await (await db()).collection<{ _id: string; name?: string; email?: string; gst?: string }>("zohoCustomers").find({}, { projection: { name: 1, email: 1, gst: 1 } }).toArray())
    .map((c) => ({ id: String(c._id), name: String(c.name ?? ""), email: c.email ? String(c.email) : undefined, gst: c.gst ? String(c.gst) : undefined })).filter((c) => c.name);
}
/** A new PO waits for Claude's reading when it's switched on (ANTHROPIC_API_KEY set). */
const aiStart = async (): Promise<{ ai?: PoAi }> => ((await import("./poRead")).poReadOn() ? { ai: { state: "due" } } : {});
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Our own GST numbers (we're the supplier on every PO, so never the buyer's): the ones printed on a large share of the
 * stored POs (the WorkDrive PO folder and the POs here), worked out again once a day.
 */
async function ourGstins(): Promise<string[]> {
  const k = await kv();
  const kept = (await k.findOne({ _id: "po_our_gstin" })) as { at?: string; list?: string[] } | null;
  if (kept?.at && Date.now() - Date.parse(kept.at) < 24 * 3600_000) return kept.list ?? [];
  const { oursFrom } = await import("./poPatterns");
  const d = await db();
  const texts = [
    ...(await d.collection<{ _id: string; text?: string }>("poScans").find({}, { projection: { text: 1 } }).limit(600).toArray()).map((x) => String(x.text ?? "")),
    ...(await (await pos()).find({ "source.kind": { $in: ["mail", "upload"] } }, { projection: { text: 1 } }).limit(300).toArray()).map((x) => x.text ?? ""),
  ].filter((t) => t.replace(/\s+/g, "").length >= 300);
  const list = oursFrom(texts);
  await k.updateOne({ _id: "po_our_gstin" }, { $set: { at: now(), list } } as never, { upsert: true });
  return list;
}

/**
 * Fills what the PO tells: PO number and date, the customer (unless picked), the items (picks kept). Claude's reading,
 * when there is one, comes first: its PO number / date, the customer by the GST number on the PO (else by the buyer's
 * name), and its lines with prices; the text patterns are the fallback.
 */
async function understand(doc: Omit<PoDoc, "_id"> & { _id?: string }, from = ""): Promise<void> {
  const { poFromText } = await import("./invoiceConverterRules");
  const customers = await customersLite();
  // Claude's reading when there is one; else (switched off, or it failed) the free pattern reading of the text.
  let r = doc.ai?.state === "done" && doc.ai.by !== "patterns" ? doc.ai.read : undefined;
  if (!r && doc.ai?.state !== "due") {
    const { patternRead } = await import("./poPatterns");
    r = patternRead(doc.text, await ourGstins(), customers.map((c) => c.gst ?? "").filter(Boolean));
    doc.ai = { state: "done", by: "patterns", at: now(), read: r, ...(doc.ai?.error ? { error: doc.ai.error } : {}) };
  }
  if (!doc.poNumber) doc.poNumber = (r?.poNumber.trim() || poFromText(doc.text) || poFromFileName(doc.fileName, doc.text)).slice(0, 60);
  doc.poDate = doc.poDate ?? (r && DAY.test(r.poDate) ? r.poDate : poDateOf(doc.text));
  if (doc.customerHow !== "picked") {
    const byGst = r ? customerByGstin(r.buyer.gstin, customers) : null;
    const c = byGst ? { id: byGst.id, name: byGst.name, how: "gst" as const } : guessCustomer(from, r ? `${r.buyer.name}\n${doc.text}` : doc.text, customers);
    if (c) Object.assign(doc, { customerId: c.id, customerName: c.name, customerHow: c.how });
  }
  const kept = new Map(doc.lines.filter((l) => l.picked).map((l) => [l.text.toLowerCase(), l]));
  const found = r?.lines.length
    ? r.lines.filter((l) => l.description.trim()).map((l, i) => ({ id: lineId(l.description, i + 1), text: l.description.trim().slice(0, 300), qty: l.qty, ...(l.unit ? { unit: l.unit.slice(0, 20) } : {}), rate: l.rate }))
    : poLines(doc.text);
  const read = found.map((l) => kept.get(l.text.toLowerCase()) ?? { ...l });
  const handAdded = doc.lines.filter((l) => l.id.startsWith("hand:"));
  doc.lines = await matchLines([...read, ...handAdded]);
}

/* ---------------- Items ---------------- */

async function catalogFull(): Promise<CatalogItem[]> {
  const items = (await kvDoc<{ items?: ZItem[] }>("zoho_items") as { items?: ZItem[] } | null)?.items ?? [];
  return items.map((i) => ({ id: i.id, name: i.name, rate: i.rate, unit: i.unit, gst: i.gst, active: i.active, service: i.service }));
}
async function memory(): Promise<Map<string, Memory>> {
  const rows = await (await db()).collection<{ _id: string; itemId?: string; rate?: number }>("boqMemory").find({}).toArray();
  return new Map(rows.map((m) => [m._id, { key: m._id, itemId: m.itemId, rate: m.rate }]));
}
/** Lines not picked by someone: the closest item (Sheet → Quotation's matching and memory), when close enough. */
async function matchLines(lines: PoLine[]): Promise<PoLine[]> {
  const [items, mem] = await Promise.all([catalogFull(), memory()]);
  const active = items.filter((i) => i.active !== false);
  return lines.map((l) => {
    if (l.picked) return l;
    const best = candidates({ item: l.text, make: "" }, active, mem, 1)[0];
    return best && best.score >= 0.45 ? { ...l, itemId: best.itemId, score: best.score } : { ...l, itemId: undefined, score: undefined };
  });
}

/** Stock on hand per item (Zoho Analytics' copy, up to 6 hours old). */
/* ---------------- Stock: SureShip's Manual stock (owner, 1 Dec) ---------------- */

/** Her item for one Zoho item, as she picked it (once, remembered). */
type SsLink = { _id: string; ssId: string; by: string; at: string };
const ssLinks = async () => (await db()).collection<SsLink>("logiStockLinks");
export type SsView = { id: string; name: string; qty: number; how: "picked" | "guess" };
export type SsChoice = { id: string; name: string; cat: string; qty: number };
// Name guesses are the same until her sheet or our item names change: worked out once per copy of her sheet.
let guessMemo: { at: string; map: Map<string, SsHit | null> } | null = null;

/**
 * Stock by Zoho item: her count for the item she picked for it, else for the one of hers its name clearly fits (owner,
 * 1 Dec: "guess by name, what cannot be guessed let her pick from top choices or she can search"); none = unknown.
 */
async function onHand(): Promise<{ of: (it: CatalogItem) => SsView | undefined; top: (it: CatalogItem) => SsChoice[]; none: (it: CatalogItem) => boolean }> {
  const { manualStock } = await import("./sureship");
  const [sheet, links] = await Promise.all([manualStock(), (await ssLinks()).find({}).toArray()]);
  const byId = new Map(sheet.items.map((i) => [i.id, i]));
  const picked = new Map(links.map((l) => [l._id, l.ssId]));
  if (!guessMemo || guessMemo.at !== (sheet.at ?? "")) guessMemo = { at: sheet.at ?? "", map: new Map() };
  const memo = guessMemo.map;
  const guess = (it: CatalogItem) => { if (!memo.has(it.id)) memo.set(it.id, ssGuess(it.name, sheet.items) ?? null); return memo.get(it.id) ?? undefined; };
  return {
    of: (it) => {
      const p = picked.get(it.id);
      const mine = p ? byId.get(p) : undefined;
      if (mine) return { id: mine.id, name: mine.name, qty: mine.qty, how: "picked" };
      if (p === "") return undefined; // "not in SureShip"
      const g = guess(it);
      const hit = g ? byId.get(g.id) : undefined;
      return hit ? { id: hit.id, name: hit.name, qty: hit.qty, how: "guess" } : undefined;
    },
    none: (it) => picked.get(it.id) === "",
    top: (it) => ssCandidates(it.name, sheet.items, 5).map((h) => byId.get(h.id)!).filter(Boolean),
  };
}

/** Her whole sheet, to search when the best few aren't it. */
export async function ssChoices(): Promise<SsChoice[]> {
  const { manualStock } = await import("./sureship");
  return (await manualStock()).items;
}

/** She picks her item for one of ours ("" = not kept in SureShip); every order with that item uses it. */
export async function linkSs(itemId: string, ssId: string, by: string): Promise<void> {
  if (ssId) {
    const { manualStock } = await import("./sureship");
    if (!(await manualStock()).items.some((i) => i.id === ssId)) throw new Error("That item isn't in SureShip's stock now. Refresh.");
  }
  await (await ssLinks()).replaceOne({ _id: itemId }, { ssId, by, at: now() }, { upsert: true });
}

/* ---------------- po@ mailbox ---------------- */

export type MailState = { connected: boolean; at?: string; error?: string };
export async function mailState(): Promise<MailState> {
  const { mailboxInfo } = await import("./zohoMail");
  const [info, st] = await Promise.all([mailboxInfo(PO_MAILBOX).catch(() => null), (await kv()).findOne({ _id: "logi_mail" })]);
  return { connected: Boolean(info), at: st?.at, error: st?.error };
}

/** Looks at po@'s newest emails; every PDF on an email not read before becomes a PO. `force`: even if just looked. */
export async function checkPoMail(force = false): Promise<{ added: number; looked: boolean }> {
  const { mailboxInfo, latestMail, isAliasMailbox, mailAttachments, mailAttachmentBytes, mailContent } = await import("./zohoMail");
  const info = await mailboxInfo(PO_MAILBOX);
  if (!info) return { added: 0, looked: false };
  const k = await kv();
  const st = await k.findOne({ _id: "logi_mail" });
  if (!force && st?.at && Date.now() - Date.parse(st.at) < CHECK_EVERY_MS) return { added: 0, looked: false };
  await k.updateOne({ _id: "logi_mail" }, { $set: { at: now() } }, { upsert: true });
  try {
    const alias = await isAliasMailbox(PO_MAILBOX);
    // Only emails from a week before po@ was connected on (not years of old mail).
    const since = Date.parse(info.connectedAt) - 7 * 86_400_000;
    const mails = (await latestMail(PO_MAILBOX, "inbox", 50)).filter((m) => m.receivedTime >= since && (!alias || (m.to ?? "").includes(PO_MAILBOX)));
    const seen = (await db()).collection<{ _id: string; at: string; pdfs: number }>("logiMail");
    const done = new Set((await seen.find({ _id: { $in: mails.map((m) => m.messageId) } }, { projection: { _id: 1 } }).toArray()).map((x) => x._id));
    let added = 0;
    for (const m of mails.filter((x) => !done.has(x.messageId)).slice(0, 10)) {
      const at = new Date(m.receivedTime || Date.now()).toISOString();
      const source = (attachmentId: string): Src => ({ kind: "mail", from: m.fromAddress, subject: m.subject.slice(0, 300), at, messageId: m.messageId, folderId: m.folderId, attachmentId });
      // PDFs, and photos of a PO (small pictures are logos and signatures).
      const files = m.hasAttachment === false ? [] : (await mailAttachments(PO_MAILBOX, m.folderId, m.messageId))
        .filter((a) => a.size <= MAX_PDF && (/\.pdf$/i.test(a.name) || (IMAGE.test(a.name) && a.size >= 60_000)));
      for (const a of files) {
        const bytes = await mailAttachmentBytes(PO_MAILBOX, m.folderId, m.messageId, a.id);
        const hash = hashOf(bytes);
        if (await sameFile(hash)) continue;
        const mime = mimeOf(a.name);
        const { text, look } = await readPdf(bytes, mime);
        const doc: PoDoc = {
          _id: newId(), source: source(a.id), fileName: a.name.slice(0, 200), size: bytes.length, pdf: new Binary(Buffer.from(bytes)), mime, hash,
          text, look, poNumber: "", lines: [], steps: { received: { at, by: "po@ email" } }, createdAt: now(), ...(await aiStart()),
        };
        await understand(doc, m.fromAddress);
        await (await pos()).insertOne(doc);
        added++;
      }
      // Nothing attached, but it reads like an order: the email itself is the PO.
      if (!files.length && PO_SUBJECT.test(`${m.subject} ${m.summary ?? ""}`)) {
        const text = htmlText(await mailContent(PO_MAILBOX, m.folderId, m.messageId)).slice(0, MAX_TEXT);
        if (text.length > 40) {
          const doc: PoDoc = {
            _id: newId(), source: source(""), fileName: `Email: ${m.subject || "(no subject)"}`.slice(0, 200), size: 0, text, look: "no",
            poNumber: "", lines: [], steps: { received: { at, by: "po@ email" } }, createdAt: now(), ...(await aiStart()),
          };
          await understand(doc, m.fromAddress);
          await (await pos()).insertOne(doc);
          added++;
        }
      }
      await seen.updateOne({ _id: m.messageId }, { $set: { at: now(), pdfs: files.length } }, { upsert: true });
    }
    await k.updateOne({ _id: "logi_mail" }, { $unset: { error: "" } });
    return { added, looked: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await k.updateOne({ _id: "logi_mail" }, { $set: { error: msg.slice(0, 300) } });
    throw e;
  }
}

/** A PO added by hand (it came another way). */
export async function addPoUpload(file: File, by: string): Promise<string> {
  if (file.size > MAX_PDF) throw new Error("The file is over 10 MB.");
  const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
  if (!isPdf && !IMAGE.test(file.name)) throw new Error("Add a PDF, or a photo of the PO (JPG or PNG).");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = hashOf(bytes);
  const twin = await sameFile(hash);
  if (twin) throw new Error(`This PO is already here${twin.customerName ? ` (${twin.customerName}` : " ("}${twin.poNumber ? `, PO ${twin.poNumber}` : ""}, ${twin.fileName}).`);
  const mime = isPdf ? "application/pdf" : mimeOf(file.name);
  const { text, look } = await readPdf(bytes, mime);
  const doc: PoDoc = { _id: newId(), source: { kind: "upload", by }, fileName: file.name.slice(0, 200), size: bytes.length, pdf: new Binary(Buffer.from(bytes)), mime, hash, text, look, poNumber: "", lines: [], steps: { received: { at: now(), by } }, createdAt: now(), ...(await aiStart()) };
  await understand(doc);
  await (await pos()).insertOne(doc);
  return doc._id;
}

/* ---------------- The page ---------------- */

/** onHand: SureShip's count (`ss` says which of her items), null = unknown; `ssTop`: hers to pick from when no clear match. */
/** What the PO's Claude reading doesn't share with Zoho: its GSTIN vs the customer's, its prices vs the picked quote's. */
export type PoCheckView = import("./poReadRules").PoCheck;
export type PoLineView = PoLine & { itemName?: string; onHand: number | null; service?: boolean; unitRate?: number; ss?: SsView; ssTop?: SsChoice[]; ssNone?: boolean };
/** `ships`: the order's SureShip shipments (by its PI, or an invoice made from it). */
export type PoView = Omit<PoDoc, "pdf" | "text" | "lines"> & { lines: PoLineView[]; step: PoStep | "done"; hasPdf: boolean; textLength: number; ships: ShipLite[]; check?: PoCheckView; customerGst?: string };

/** Each PI's invoice numbers (an invoice's reference names its PI). */
async function invoicesByPi(): Promise<Map<string, string[]>> {
  const { piOf } = await import("./invoiceConverterRules");
  const rows = await keptSales("invoices");
  const m = new Map<string, string[]>();
  for (const r of rows) {
    const pi = piOf(r.row.reference_number);
    if (!pi || String(r.row.status ?? "") === "void") continue;
    m.set(pi, [...(m.get(pi) ?? []), String(r.row.invoice_number ?? "")]);
  }
  return m;
}

/* ---------------- Orders already in Zoho Books ---------------- */

const ZOHO_EVERY_MS = 30 * 60_000;
/** 1 April of this financial year (owner, 30 Nov: "goods only, this financial year"). */
export function fyStart(today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)): string {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  return `${m >= 4 ? y : y - 1}-04-01`;
}
type EstRow = { _id: string; id: string; lmt?: string; row: Record<string, unknown> };
/** Our quotations by number (a PI's reference is its quote's number). */
async function quotesByNumber(from: string): Promise<Map<string, EstRow>> {
  const rows = (await keptSales("estimates")).filter((r) => String(r.row.date ?? "") >= from) as unknown as EstRow[];
  return new Map(rows.map((r) => [String(r.row.estimate_number ?? ""), r]));
}
/**
 * The PIs of the last 90 days that carry a real PO number (not "Verbal"), goods (not training only): each is an order here
 * too, its PI already made (owner, 30 Nov: "where are the other POs, there's a ton of them on our Zoho Books"). Made once
 * (`po_z<PI id>`), so ticks and notes stay; an invoiced PI counts as shipped (its steps ticked, SureShip says the rest).
 * At most every 30 minutes, when the page opens.
 */
export async function importZohoPis(force = false): Promise<number> {
  const k = await kv();
  const st = await k.findOne({ _id: "logi_zoho" });
  if (!force && st?.at && Date.now() - Date.parse(st.at) < ZOHO_EVERY_MS) return 0;
  await k.updateOne({ _id: "logi_zoho" }, { $set: { at: now() } }, { upsert: true });
  const { poKey } = await import("./poMatch");
  const { itemSets } = await import("./zoho");
  const from = fyStart();
  type SoRow = { id: string; row: Record<string, unknown> };
  // Every PI of the year; the PO number kept when it's a real one. A verbal one is kept too but never listed (poList), so
  // its quote isn't "waiting for PO".
  const rows = ((await keptSales("salesorders")).filter((r) => String(r.row.date ?? "") >= from) as SoRow[])
    .filter((r) => String(r.row.status ?? "") !== "void");
  const byNumber = await quotesByNumber(`${Number(from.slice(0, 4)) - 1}${from.slice(4)}`);
  const quoteOf = (r: SoRow) => { const q = byNumber.get(String(r.row.reference_number ?? "").trim()); return q ? { id: String(q.id), number: String(q.row.estimate_number ?? ""), made: false, sent: true, at: `${String(q.row.date ?? "").slice(0, 10)}T09:00:00.000Z`, by: "Zoho Books" } : undefined; };
  if (!rows.length) return 0;
  const col = await pos();
  const have = new Set((await col.find({ "pi.id": { $in: rows.map((r) => String(r.id)) } }, { projection: { "pi.id": 1 } }).toArray()).map((d) => d.pi!.id));
  // Each PI's items (Zoho Analytics' copy, up to 6 hours old): a PI of training items only isn't a shipment.
  const { copyTable } = await import("./analytics/source");
  const t = { salesOrderItems: await copyTable("salesOrderItems").catch(() => undefined) };
  const soItems = new Map<string, { productId: string; qty: number; sub: number }[]>();
  for (const r of (t?.salesOrderItems ?? []) as Record<string, string>[]) {
    const id = String(r["Sales order ID"] ?? "");
    if (!id) continue;
    soItems.set(id, [...(soItems.get(id) ?? []), { productId: String(r["Product ID"] ?? ""), qty: Number(r["Quantity"]) || 0, sub: Number(String(r["Sub Total (BCY)"] ?? "").replace(/[^\d.]/g, "")) || 0 }]);
  }
  const zItems = ((await kvDoc<{ items?: ZItem[] }>("zoho_items")) as { items?: ZItem[] } | null)?.items ?? [];
  const training = itemSets(zItems).training;
  const names = new Map(zItems.map((i) => [i.id, i.name]));
  // Brought in before with no items (Analytics hadn't caught up): looked at again.
  const empty = new Set((await col.find({ "source.kind": "zoho", lines: { $size: 0 } }, { projection: { _id: 1 } }).toArray()).map((d) => d._id));
  const { booksApi } = await import("./quotations");
  let added = 0, asked = 0;
  for (const r of rows) {
    const soId = String(r.id);
    const zid = `po_z${soId}`;
    const again = empty.has(zid);
    if (have.has(soId) && !again) {
      const q = quoteOf(r);
      if (q) await col.updateOne({ "pi.id": soId, quote: { $exists: false } }, { $set: { quote: q } });
      continue;
    }
    let items = soItems.get(soId) ?? [];
    // Not in Analytics' copy yet: the PI's items from Zoho Books itself (a few a time).
    if (!items.length && asked < 40) {
      asked++;
      const so = (await booksApi("GET", `/salesorders/${soId}`).catch(() => ({} as Record<string, unknown>))).salesorder as { line_items?: { item_id?: string; quantity?: number; item_total?: number; rate?: number }[] } | undefined;
      items = (so?.line_items ?? []).map((l) => ({ productId: String(l.item_id ?? ""), qty: Number(l.quantity) || 0, sub: Number(l.item_total) || (Number(l.rate) || 0) * (Number(l.quantity) || 0) }));
    }
    if (items.length && items.every((i) => training.has(i.productId))) {
      if (again) await col.deleteOne({ _id: zid, "source.kind": "zoho" });
      continue;
    }
    if (again) {
      if (items.length) await col.updateOne({ _id: zid }, { $set: { lines: items.filter((i) => !training.has(i.productId)).map((i, n) => ({ id: `z${n}:${i.productId}`, text: names.get(i.productId) ?? "Item", qty: i.qty || null, rate: i.qty ? Math.round((i.sub / i.qty) * 100) / 100 : null, itemId: i.productId || undefined, score: 1, picked: true })) } });
      continue;
    }
    const date = String(r.row.date ?? "").slice(0, 10);
    const at = `${date}T09:00:00.000Z`;
    const invoiced = /invoiced/.test(String(r.row.status ?? "")) && !/partially/.test(String(r.row.status ?? ""));
    const by = "Zoho Books";
    const steps: PoDoc["steps"] = invoiced ? Object.fromEntries(PO_STEPS.map((x) => [x.key, { at, by }])) : { received: { at, by } };
    const doc: PoDoc = {
      _id: `po_z${soId}`, source: { kind: "zoho", by }, fileName: String(r.row.salesorder_number ?? "PI"), size: 0, text: "", look: "no",
      poNumber: poKey(r.row.cf_purchase_order_number) ? String(r.row.cf_purchase_order_number ?? "").trim().slice(0, 60) : "", poDate: date,
      customerId: String(r.row.customer_id ?? "") || undefined, customerName: String(r.row.customer_name ?? "") || undefined, customerHow: "picked",
      lines: items.filter((i) => !training.has(i.productId)).map((i, n) => ({ id: `z${n}:${i.productId}`, text: names.get(i.productId) ?? "Item", qty: i.qty || null, rate: i.qty ? Math.round((i.sub / i.qty) * 100) / 100 : null, itemId: i.productId || undefined, score: 1, picked: true })),
      pi: { id: soId, number: String(r.row.salesorder_number ?? ""), at, by, poAttached: r.row.has_attachment === true },
      ...(quoteOf(r) ? { quote: quoteOf(r) } : {}),
      steps, createdAt: at,
    };
    const res = await col.updateOne({ _id: doc._id }, { $setOnInsert: doc }, { upsert: true });
    if (res.upsertedCount) added++;
  }
  return added;
}

/**
 * A PO that came by mail / "+ Add a PO" while its PI was already made in Zoho (or made there later) showed as two
 * orders, the PO one still asking to "make the PI" (owner, 1 Dec). The PO order takes the PI (same PO number, else
 * same quotation) and the PI's ticks; the PI's own order goes. Only looks at the few orders still without a PI.
 */
async function joinZohoTwins(): Promise<void> {
  const col = await pos();
  const open = await col.find({ pi: { $exists: false }, "source.kind": { $ne: "zoho" } }, { projection: { poNumber: 1, quote: 1, steps: 1 } }).limit(200).toArray();
  if (!open.length) return;
  const { poKey } = await import("./poMatch");
  const keys = new Set(open.map((d) => poKey(d.poNumber)).filter(Boolean));
  const qids = new Set(open.map((d) => d.quote?.id).filter((x): x is string => Boolean(x)));
  // Only what's needed to match (4 Dec: every order's ticks too was 325 KB per open); the one picked is read whole below.
  const twins = (await col.find({ "source.kind": "zoho", pi: { $exists: true } }, { projection: { poNumber: 1, "quote.id": 1 } }).toArray())
    .filter((z) => keys.has(poKey(z.poNumber)) || (z.quote?.id && qids.has(z.quote.id)));
  const used = new Set<string>();
  for (const d of open) {
    const k = poKey(d.poNumber);
    const byPo = k ? twins.filter((z) => !used.has(z._id) && poKey(z.poNumber) === k) : [];
    const byQuote = d.quote ? twins.filter((z) => !used.has(z._id) && z.quote?.id === d.quote!.id) : [];
    // One clear match only: the PI with this PO number (the one of this quotation, when several); else the one PI of
    // this quotation, when one side has no PO number (two PO numbers on one quote are two orders).
    const samePoQuote = byPo.filter((z) => d.quote && z.quote?.id === d.quote.id);
    const pick = byPo.length === 1 ? byPo[0]
      : byPo.length > 1 ? (samePoQuote.length === 1 ? samePoQuote[0] : undefined)
      : byQuote.length === 1 && (!k || !poKey(byQuote[0].poNumber)) ? byQuote[0] : undefined;
    if (!pick) continue;
    used.add(pick._id);
    const whole = await col.findOne({ _id: pick._id }, { projection: { pi: 1, steps: 1, quote: 1 } });
    if (!whole?.pi) continue;
    const set: Partial<PoDoc> = { pi: whole.pi, steps: { ...whole.steps, ...d.steps } };
    if (!d.quote && whole.quote) set.quote = whole.quote;
    const res = await col.updateOne({ _id: d._id, pi: { $exists: false } }, { $set: set });
    if (res.modifiedCount) await col.deleteOne({ _id: pick._id, "source.kind": "zoho" });
  }
  // No order made from it (training-only lines, older, or not brought in yet): Zoho's PI list itself (our copy).
  const left = await col.find({ _id: { $in: open.map((d) => d._id) }, pi: { $exists: false }, customerId: { $exists: true } }, { projection: { pdf: 0, text: 0 } }).toArray();
  if (!left.length) return;
  const custs = new Set(left.map((d) => d.customerId!));
  const sos = (await keptSales("salesorders")).filter((r) => custs.has(String(r.row.customer_id ?? "")));
  for (const d of left) {
    const so = piAmong(d, sos.map((s) => ({ ...s.row, salesorder_id: s.id })), poKey);
    if (so) await attachPi(d, so);
  }
}

type SoLite = Record<string, unknown>;
/** The one PI (not void) of this customer with this PO number, else answering this quotation; none when unclear. */
function piAmong(d: PoDoc, sos: SoLite[], poKey: (x: unknown) => string): SoLite | undefined {
  const mine = sos.filter((s) => String(s.customer_id ?? "") === d.customerId && !/void/i.test(String(s.status ?? "")));
  const k = poKey(d.poNumber);
  const byPo = k ? mine.filter((s) => poKey(s.cf_purchase_order_number) === k || poKey(s.reference_number) === k) : [];
  const qn = d.quote?.number;
  const byQuote = qn ? mine.filter((s) => String(s.reference_number ?? "").trim() === qn) : [];
  if (byPo.length === 1) return byPo[0];
  if (byPo.length > 1) { const both = byPo.filter((s) => byQuote.includes(s)); return both.length === 1 ? both[0] : undefined; }
  return byQuote.length === 1 && (!k || !poKey(byQuote[0].cf_purchase_order_number)) ? byQuote[0] : undefined;
}

/** Shows a PI already in Zoho on the order (an invoiced one counts as done, like the ones brought in from Zoho). */
async function attachPi(d: PoDoc, so: SoLite): Promise<{ number: string; poAttached: boolean }> {
  const number = String(so.salesorder_number ?? "");
  const at = `${String(so.date ?? "").slice(0, 10) || now().slice(0, 10)}T09:00:00.000Z`;
  const by = "Zoho Books";
  const invoiced = /invoiced/.test(String(so.status ?? "")) && !/partially/.test(String(so.status ?? ""));
  const steps = invoiced ? { ...Object.fromEntries(PO_STEPS.map((x) => [x.key, { at, by }])), ...d.steps } : d.steps;
  const poAttached = so.has_attachment === true;
  await (await pos()).updateOne({ _id: d._id, pi: { $exists: false } }, { $set: { pi: { id: String(so.salesorder_id ?? ""), number, at, by, poAttached }, steps } });
  return { number, poAttached };
}

export async function poList(showHidden = false): Promise<PoView[]> {
  await importZohoPis().catch((e) => console.error(`[logistics po] Zoho PIs: ${e instanceof Error ? e.message : e}`));
  await joinZohoTwins().catch((e) => console.error(`[logistics po] join PIs: ${e instanceof Error ? e.message : e}`));
  await fillFromQuotes().catch((e) => console.error(`[logistics po] quote items: ${e instanceof Error ? e.message : e}`));
  const [docs, items, stock] = await Promise.all([
    // A Zoho PI on a verbal order (no real PO number) isn't shown (owner, 2 Dec: "if the PO is by verbal for any PI here,
    // dont bring them here"). It stays in the collection, so its quote still counts as ordered (not "Waiting for PO").
    (await pos()).find({ ...(showHidden ? {} : { hidden: { $exists: false } }), $nor: [{ "source.kind": "zoho", poNumber: "" }] }, { projection: { pdf: 0, text: 0 } }).sort({ createdAt: -1 }).limit(3000).toArray(),
    catalogFull(), onHand(),
  ]);
  const { refreshShipments } = await import("./sureship");
  const withPi = docs.some((d) => d.pi);
  const [ships, piInv] = withPi ? await Promise.all([refreshShipments().catch(() => [] as ShipLite[]), invoicesByPi()]) : [[] as ShipLite[], new Map<string, string[]>()];
  const lens = new Map((await (await pos()).aggregate<{ _id: string; n: number }>([{ $match: { _id: { $in: docs.map((d) => d._id) } } }, { $project: { n: { $strLenCP: { $ifNull: ["$text", ""] } } } }]).toArray()).map((x) => [x._id, x.n]));
  const byId = new Map(items.map((i) => [i.id, i]));
  // Checks against Zoho for orders Claude has read (owner, 2 Dec): GSTIN vs the customer's, prices vs the picked quote's.
  const { poChecks } = await import("./poReadRules");
  const readOnes = docs.filter((d) => d.ai?.state === "done" && d.ai.read);
  const gstOf = new Map(readOnes.length ? (await (await db()).collection<{ _id: string; gst?: string }>("zohoCustomers").find({ _id: { $in: readOnes.map((d) => d.customerId ?? "").filter(Boolean) } }, { projection: { gst: 1 } }).toArray()).map((c) => [String(c._id), c.gst ?? ""]) : []);
  const checks = new Map<string, PoCheckView>();
  for (const d of readOnes) {
    let ql: { itemId: string; rate?: number }[] | null = null;
    if (d.quote && !d.pi) {
      const row = await (await db()).collection<QuoteRow>("salesDocs").findOne({ _id: `estimates:${d.quote.id}` }, { projection: { lmt: 1, "row.last_modified_time": 1 } });
      ql = await quoteLines(d.quote.id, String(row?.lmt ?? row?.row.last_modified_time ?? "")).catch(() => null);
    }
    checks.set(d._id, poChecks({ gstin: d.ai!.read!.buyer.gstin, lines: d.lines }, d.customerId ? gstOf.get(d.customerId) : undefined, ql));
  }
  return docs.map((d) => ({
    ...(checks.has(d._id) ? { check: checks.get(d._id), customerGst: d.customerId ? gstOf.get(d.customerId) || undefined : undefined } : {}),
    ...d,
    hasPdf: d.size > 0,
    textLength: lens.get(d._id) ?? 0,
    steps: stepsOf(d),
    step: stepOf(stepsOf(d)),
    ships: d.pi ? shipmentsOf(ships, d.pi.number, piInv.get(d.pi.number) ?? []) : [],
    lines: d.lines.map((l) => {
      const it = l.itemId ? byId.get(l.itemId) : undefined;
      const ss = it && !it.service ? stock.of(it) : undefined;
      // Her best few only while the order is still being checked / packed (not for every old order).
      const ssNone = Boolean(it && !it.service && !ss && stock.none(it));
      const ssTop = it && !it.service && !ss && !ssNone && !d.steps.label ? stock.top(it) : undefined;
      return { ...l, itemName: it?.name, service: it?.service, unitRate: it?.rate, onHand: ss ? ss.qty : null, ...(ss ? { ss } : {}), ...(ssTop ? { ssTop } : {}), ...(ssNone ? { ssNone } : {}) };
    }),
  }));
}

/* ---------------- Every quotation (owner, 30 Nov: "a tracker for every single quotation") ---------------- */

/** A quotation with no order yet: waiting for the PO (or lost / invoiced without one). */
export type OpenQuote = {
  id: string; number: string; date: string; status: string; total: number; customerId: string; customerName: string; salesperson?: string;
  items: { name: string; qty: number }[];
};
/**
 * The goods quotations of this financial year that no order here answers (none of the POs / PIs is from it). Their items
 * from Zoho Analytics' copy (up to 6 hours old); a quote of training items only is left out (Trainings handles those).
 */
export async function quoteRows(orders: { quote?: { id: string } }[]): Promise<OpenQuote[]> {
  const from = fyStart();
  const taken = new Set(orders.map((o) => o.quote?.id).filter(Boolean));
  const rows = [...(await quotesByNumber(from)).values()].filter((r) => !taken.has(String(r.id)) && String(r.row.status ?? "") !== "void");
  const { copyTables } = await import("./analytics/source");
  const { itemSets } = await import("./zoho");
  const t = await copyTables(undefined, true).catch(() => null);
  const lines = new Map<string, { productId: string; name: string; qty: number }[]>();
  for (const r of (t?.quoteItems ?? []) as Record<string, string>[]) {
    const id = String(r["Quote ID"] ?? "");
    if (id) lines.set(id, [...(lines.get(id) ?? []), { productId: String(r["Product ID"] ?? ""), name: String(r["Item Name"] ?? ""), qty: Number(r["Quantity"]) || 0 }]);
  }
  const zItems = ((await kvDoc<{ items?: ZItem[] }>("zoho_items")) as { items?: ZItem[] } | null)?.items ?? [];
  const training = itemSets(zItems).training;
  return rows.flatMap((r) => {
    const ls = lines.get(String(r.id)) ?? [];
    if (ls.length && ls.every((l) => training.has(l.productId))) return [];
    return [{
      id: String(r.id), number: String(r.row.estimate_number ?? ""), date: String(r.row.date ?? "").slice(0, 10), status: String(r.row.status ?? ""),
      total: Number(r.row.total) || 0, customerId: String(r.row.customer_id ?? ""), customerName: String(r.row.customer_name ?? ""),
      salesperson: String(r.row.salesperson_name ?? "") || undefined, items: ls.filter((l) => !training.has(l.productId)).map((l) => ({ name: l.name, qty: l.qty })),
    }];
  }).sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * The PO came for this quotation: an order starts from it (with the PO's file, or none — a verbal order). Its customer and
 * items are the quote's; the PO's number and date are read off the file when there is one.
 */
export async function startFromQuote(estimateId: string, file: File | null, by: string): Promise<string> {
  const row = await (await db()).collection<EstRow>("salesDocs").findOne({ _id: `estimates:${estimateId}` });
  if (!row) throw new Error("That quotation isn't in our copy of Zoho. Refresh the page.");
  const col = await pos();
  const had = await col.findOne({ "quote.id": estimateId }, { projection: { _id: 1 } });
  if (had) throw new Error("An order for this quotation is already here.");
  const at = now();
  const ql = await quoteLines(estimateId, String(row.lmt ?? row.row.last_modified_time ?? ""));
  const doc: PoDoc = {
    _id: newId(), source: { kind: "quote", by }, fileName: file ? file.name.slice(0, 200) : `Order on ${row.row.estimate_number}`, size: 0, text: "", look: "no",
    poNumber: "", customerId: String(row.row.customer_id ?? ""), customerName: String(row.row.customer_name ?? ""), customerHow: "picked",
    lines: fromQuote(ql),
    quote: { id: estimateId, number: String(row.row.estimate_number ?? ""), made: false, sent: String(row.row.status) !== "draft", at, by },
    steps: { received: { at, by } }, createdAt: at,
  };
  if (file) {
    if (file.size > MAX_PDF) throw new Error("The file is over 10 MB.");
    const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
    if (!isPdf && !IMAGE.test(file.name)) throw new Error("Add a PDF, or a photo of the PO (JPG or PNG).");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const hash = hashOf(bytes);
    if (await sameFile(hash)) throw new Error("This PO file is already on another order.");
    const mime = isPdf ? "application/pdf" : mimeOf(file.name);
    const { text, look } = await readPdf(bytes, mime);
    const { poFromText } = await import("./invoiceConverterRules");
    Object.assign(doc, { size: bytes.length, pdf: new Binary(Buffer.from(bytes)), mime, hash, text, look, poNumber: (poFromText(text) || poFromFileName(file.name, text)).slice(0, 60), poDate: poDateOf(text) });
  }
  await col.insertOne(doc);
  return doc._id;
}

/** Every order's quotation, removed ones too (a quote with an order isn't "waiting for PO"). */
export async function orderQuotes(): Promise<{ quote?: { id: string } }[]> {
  return (await pos()).find({ "quote.id": { $exists: true } }, { projection: { "quote.id": 1 } }).toArray();
}

/** Items to pick from: id, name, rate, stock (active ones). */
export async function itemChoices(): Promise<{ id: string; name: string; rate: number | null; onHand: number | null; service: boolean; gst: number | null }[]> {
  const [items, stock] = await Promise.all([catalogFull(), onHand()]);
  return items.filter((i) => i.active !== false).map((i) => ({ id: i.id, name: i.name, rate: i.rate ?? null, service: Boolean(i.service), gst: i.gst ?? null, onHand: i.service ? null : stock.of(i)?.qty ?? null }));
}

/** Closest items for one line (the picker's first suggestions). */
export async function suggestions(text: string): Promise<{ itemId: string; score: number }[]> {
  const [items, mem] = await Promise.all([catalogFull(), memory()]);
  return candidates({ item: text, make: "" }, items.filter((i) => i.active !== false), mem, 6);
}

/**
 * Customers by name or email: our copy of Zoho's, then Zoho Books itself (owner, 1 Dec: "when I type I want my Zoho
 * Books connected to come in action"), so one added there minutes ago shows too.
 */
export async function customerSearch(q: string): Promise<{ id: string; name: string; email?: string }[]> {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const all = await customersLite();
  const starts = all.filter((c) => c.name.toLowerCase().startsWith(t));
  const has = all.filter((c) => !c.name.toLowerCase().startsWith(t) && (c.name.toLowerCase().includes(t) || (t.length >= 3 && c.email?.toLowerCase().includes(t))));
  const out = [...starts, ...has].slice(0, 20).map(({ id, name, email }) => ({ id, name, ...(email ? { email } : {}) }));
  if (t.length >= 3) {
    const { booksApi } = await import("./quotations");
    type Zc = { contact_id?: string; contact_name?: string; email?: string; status?: string };
    const live = (((await booksApi("GET", `/contacts?contact_type=customer&search_text=${encodeURIComponent(q.trim())}&per_page=10`).catch(() => ({}))) as { contacts?: Zc[] }).contacts ?? [])
      .filter((c) => c.contact_id && c.contact_name && c.status !== "inactive");
    const seen = new Set(out.map((c) => c.id));
    for (const c of live) if (!seen.has(String(c.contact_id))) out.push({ id: String(c.contact_id), name: String(c.contact_name), ...(c.email ? { email: c.email } : {}) });
  }
  return out.slice(0, 25);
}

/** A new customer in Zoho Books (the same form and checks as Quotations'), made this PO's customer. */
export async function newCustomerFor(id: string, n: Record<string, unknown>): Promise<{ id: string; name: string }> {
  const d = await one(id);
  if (d.quote || d.pi) throw new Error("A quotation or PI is already made for this PO, so its customer stays.");
  const { makeCustomer } = await import("./newCustomer");
  const r = await makeCustomer(n);
  if (!r.ok) throw new Error(r.error);
  await (await pos()).updateOne({ _id: id }, { $set: { customerId: r.customer.id, customerName: r.customer.name, customerHow: "picked" } });
  return r.customer;
}

async function one(id: string): Promise<PoDoc> {
  const d = await (await pos()).findOne({ _id: id });
  if (!d) throw new Error("That PO isn't here any more. Refresh the page.");
  return d;
}
export async function poPdf(id: string): Promise<{ bytes: Uint8Array; name: string; mime: string }> {
  const d = await one(id);
  if (!d.pdf) throw new Error("This PO was written in the email; there's no file.");
  return { bytes: new Uint8Array(d.pdf.buffer), name: d.fileName, mime: d.mime ?? "application/pdf" };
}
/** The text the PO was read from (an email PO's own words). */
export async function poText(id: string): Promise<string> {
  return (await one(id)).text;
}
export async function isDuePo(id: string): Promise<boolean> {
  return (await (await pos()).findOne({ _id: id }, { projection: { look: 1 } }))?.look === "due";
}
/**
 * Claude reads the PO (one per request: a read takes 10–30 s; the page asks for the next). What it found replaces the
 * pattern reading: PO number and date, customer (by GST number), lines and prices; a scan needs no browser reading after.
 * A failed read keeps the old reading and says why; "Read again" asks for another try.
 */
export async function readPoAi(id: string, again = false): Promise<PoAi> {
  const d = await one(id);
  if (d.ai?.state === "done" && !again) return d.ai;
  const { poReadOn, readPoWithClaude } = await import("./poRead");
  if (!poReadOn()) throw new Error("Full PO reading isn't switched on (ANTHROPIC_API_KEY isn't set on Vercel).");
  try {
    const file = d.pdf ? { bytes: new Uint8Array(d.pdf.buffer), mime: d.mime ?? "application/pdf" } : null;
    const read = await readPoWithClaude(file, file ? "" : d.text);
    d.ai = { state: "done", by: "claude", at: now(), read };
    if (read.poNumber.trim()) d.poNumber = read.poNumber.trim().slice(0, 60);
    if (DAY.test(read.poDate)) d.poDate = read.poDate;
    if (d.look === "due") d.look = "done";
    await understand(d, d.source.kind === "mail" ? d.source.from : "");
  } catch (e) {
    // Claude couldn't: the free pattern reading stands in, and why is kept.
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    console.error(`[logistics po] Claude reading ${d.fileName}: ${error}`);
    d.ai = { state: "failed", at: now(), error };
    await understand(d, d.source.kind === "mail" ? d.source.from : "");
  }
  const { _id, pdf: _p, ...rest } = d; void _p;
  await (await pos()).updateOne({ _id }, { $set: rest });
  return d.ai;
}

/** The words a browser read off the scan's first page (null = it couldn't): the PO is understood again. */
export async function savePoPicture(id: string, words: string | null): Promise<void> {
  const d = await one(id);
  if (d.look !== "due") return;
  if (words === null) { await (await pos()).updateOne({ _id: id }, { $set: { look: "failed" } }); return; }
  d.text = `${d.text}\n${words}`.slice(-MAX_TEXT);
  d.look = "done";
  await understand(d, d.source.kind === "mail" ? d.source.from : "");
  const { _id, pdf: _p, ...rest } = d; void _p;
  await (await pos()).updateOne({ _id }, { $set: rest });
}

/* ---------------- Changes from the page ---------------- */

const cleanNum = (v: unknown, max: number): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 1000) / 1000 : null;
};

export async function setCustomer(id: string, customerId: string): Promise<void> {
  let c: { id: string; name: string } | undefined = (await customersLite()).find((x) => x.id === customerId);
  // Found in Zoho Books itself (not in our copy yet).
  if (!c) {
    const { booksApi } = await import("./quotations");
    const z = ((await booksApi("GET", `/contacts/${customerId}`).catch(() => ({}))) as { contact?: { contact_id?: string; contact_name?: string } }).contact;
    if (z?.contact_name) c = { id: customerId, name: z.contact_name };
  }
  if (!c) throw new Error("That customer isn't in Zoho Books.");
  const d = await one(id);
  if (d.quote || d.pi) throw new Error("A quotation or PI is already made for this PO, so its customer stays.");
  await (await pos()).updateOne({ _id: id }, { $set: { customerId: c.id, customerName: c.name, customerHow: "picked" } });
}
export async function setPoNumber(id: string, raw: unknown): Promise<void> {
  await (await pos()).updateOne({ _id: id }, { $set: { poNumber: String(raw ?? "").trim().slice(0, 60) } });
}

/** One line changed (its words, qty, rate, item) — or added (no lineId), or taken out (remove). Picks are remembered. */
export async function saveLine(id: string, input: { lineId?: string; text?: unknown; qty?: unknown; rate?: unknown; itemId?: unknown; remove?: boolean }, by: string): Promise<void> {
  const d = await one(id);
  const lines = [...d.lines];
  const at = input.lineId ? lines.findIndex((l) => l.id === input.lineId) : -1;
  if (input.lineId && at < 0) throw new Error("That line isn't on this PO any more. Refresh the page.");
  if (input.remove) { lines.splice(at, 1); await (await pos()).updateOne({ _id: id }, { $set: { lines } }); return; }
  const was: PoLine = at >= 0 ? lines[at] : { id: `hand:${Date.now().toString(36)}`, text: "", qty: 1, rate: null };
  const next: PoLine = { ...was };
  if (input.text !== undefined) next.text = String(input.text).replace(/\s+/g, " ").trim().slice(0, 300);
  if (input.qty !== undefined) next.qty = cleanNum(input.qty, 1_000_000);
  if (input.rate !== undefined) next.rate = cleanNum(input.rate, 100_000_000);
  if (input.itemId !== undefined) {
    const itemId = String(input.itemId ?? "");
    if (itemId) {
      if (!(await catalogFull()).some((i) => i.id === itemId)) throw new Error("That item isn't in our Zoho items.");
      Object.assign(next, { itemId, score: 1, picked: true });
      if (next.text) await (await db()).collection("boqMemory").updateOne({ _id: memoryKey(next.text) } as never, { $set: { itemId, at: now(), by } }, { upsert: true });
    } else Object.assign(next, { itemId: undefined, score: undefined, picked: true });
  }
  if (!next.text && !next.itemId) throw new Error("Type what the item is.");
  if (at >= 0) lines[at] = next; else lines.push(next);
  await (await pos()).updateOne({ _id: id }, { $set: { lines } });
}

/** A line with no item of ours: the item is made in Zoho Books (goods, this name, rate and GST) and put on the line. */
export async function createItemForLine(id: string, lineId: string, input: { name?: unknown; rate?: unknown; gst?: unknown; service?: unknown; hsn?: unknown }, by: string): Promise<{ itemId: string; name: string }> {
  const { booksApi } = await import("./quotations");
  const { GST_TAXES } = await import("./itemEdit");
  const d = await one(id);
  const line = d.lines.find((l) => l.id === lineId);
  if (!line) throw new Error("That line isn't on this PO any more. Refresh the page.");
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  if (name.length < 3) throw new Error("Give the item a name.");
  const items = await catalogFull();
  const same = items.find((i) => i.name.trim().toLowerCase() === name.toLowerCase());
  if (same) throw new Error(`"${same.name}" is already an item. Pick it instead.`);
  const rate = cleanNum(input.rate, 100_000_000) ?? 0;
  const gst = String(input.gst ?? "18");
  const tax = GST_TAXES[gst];
  const service = input.service === true;
  const hsn = String(input.hsn ?? "").replace(/\D/g, "").slice(0, 8);
  const body: Record<string, unknown> = {
    name, rate, product_type: service ? "service" : "goods", unit: "pcs",
    ...(hsn ? { hsn_or_sac: hsn } : {}),
    ...(tax ? { item_tax_preferences: [{ tax_id: tax.intra, tax_specification: "intra" }, { tax_id: tax.inter, tax_specification: "inter" }] } : {}),
  };
  const made = (await booksApi("POST", "/items", {}, body)).item as Record<string, unknown> | undefined;
  const itemId = String(made?.item_id ?? "");
  if (!itemId) throw new Error("Zoho Books didn't say which item it made. Check Items in Zoho.");
  // On our copy now, so it shows everywhere without waiting for the next item read.
  const k = (await db()).collection<{ _id: string; items?: ZItem[] }>("kv");
  await k.updateOne({ _id: "zoho_items" }, { $push: { items: { id: itemId, name, rate, active: true, gst: Number(gst) || 0, unit: "pcs", ...(service ? { service: true } : {}) } } });
  await saveLine(id, { lineId, itemId }, by);
  return { itemId, name };
}

/* ---------------- Quotations ---------------- */

type QuoteRow = { _id: string; id: string; lmt?: string; row: Record<string, unknown> };
/** A quotation's lines: our copy of it when kept, else Zoho once (kept by its last change). */
async function quoteLines(id: string, lmt: string): Promise<QuoteForMatch["lines"]> {
  const database = await db();
  const cache = database.collection<{ _id: string; lmt: string; lines: QuoteForMatch["lines"] }>("logiQuoteLines");
  const kept = await cache.findOne({ _id: id });
  if (kept && kept.lmt === lmt && (!kept.lines.length || kept.lines[0].rate !== undefined)) return kept.lines;
  type Li = { item_id?: string; name?: string; quantity?: number; rate?: number };
  let li: Li[] | undefined;
  for (const c of ["salesDetails", "zohoDocs"]) {
    const d = await database.collection<{ _id: string; lmt?: string; doc?: { line_items?: Li[]; last_modified_time?: string } }>(c).findOne({ _id: `estimates:${id}` });
    if (d?.doc?.line_items && (!lmt || !d.doc.last_modified_time || d.doc.last_modified_time.slice(0, 19) === lmt.slice(0, 19))) { li = d.doc.line_items; break; }
  }
  if (!li) {
    const { booksApi } = await import("./quotations");
    li = ((await booksApi("GET", `/estimates/${id}`)).estimate as { line_items?: Li[] } | undefined)?.line_items ?? [];
  }
  const lines = li.map((l) => ({ itemId: String(l.item_id ?? ""), name: String(l.name ?? ""), qty: Number(l.quantity) || 0, rate: Number(l.rate) || 0 }));
  await cache.replaceOne({ _id: id }, { lmt, lines }, { upsert: true });
  return lines;
}

/** The customer's quotations of the last year, the best match for this PO first (at most 12 looked at). */
export async function quotesFor(id: string): Promise<QuoteHit[]> {
  const d = await one(id);
  if (!d.customerId) return [];
  const from = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const rows = ((await keptSales("estimates")).filter((r) => String(r.row.customer_id ?? "") === d.customerId) as unknown as QuoteRow[])
    .filter((r) => String(r.row.date ?? "") >= from && !/void/i.test(String(r.row.status ?? "")))
    .sort((a, b) => String(b.row.date ?? "").localeCompare(String(a.row.date ?? ""))).slice(0, 12);
  const quotes: QuoteForMatch[] = [];
  for (const r of rows) {
    quotes.push({
      id: r.id, number: String(r.row.estimate_number ?? ""), date: String(r.row.date ?? ""), status: String(r.row.status ?? ""), total: Number(r.row.total) || 0,
      lines: await quoteLines(r.id, String(r.lmt ?? r.row.last_modified_time ?? "")),
    });
  }
  return rankQuotes(quotes, d.lines.map((l) => l.itemId).filter((x): x is string => Boolean(x)), d.text);
}

/** The quote's items as the order's lines (no need to type them again). */
const fromQuote = (ql: QuoteForMatch["lines"]): PoLine[] =>
  ql.filter((l) => l.itemId).map((l, n) => ({ id: `q${n}:${l.itemId}`, text: l.name, qty: l.qty || null, rate: null, itemId: l.itemId, score: 1, picked: true }));

/**
 * Orders with a quotation picked but no item lines (nothing could be read off the PO) take the quote's items (owner,
 * 30 Nov: "a quotation is already made … just drag from quotation"). Only ever touches those few; nothing once filled.
 */
async function fillFromQuotes(): Promise<void> {
  const col = await pos();
  const empty = await col.find({ "quote.id": { $exists: true }, pi: { $exists: false }, lines: { $size: 0 } }, { projection: { quote: 1 } }).limit(20).toArray();
  if (!empty.length) return;
  const rows = new Map((await (await db()).collection<QuoteRow>("salesDocs").find({ _id: { $in: empty.map((d) => `estimates:${d.quote!.id}`) } }).toArray()).map((r) => [r._id, r]));
  for (const d of empty) {
    const r = rows.get(`estimates:${d.quote!.id}`);
    const lines = fromQuote(await quoteLines(d.quote!.id, String(r?.lmt ?? r?.row.last_modified_time ?? "")));
    if (lines.length) await col.updateOne({ _id: d._id, lines: { $size: 0 } }, { $set: { lines } });
  }
}

/** Case 1: this quotation is the one the PO answers. */
export async function pickQuote(id: string, estimateId: string, by: string): Promise<void> {
  const d = await one(id);
  if (d.pi) throw new Error(`The PI ${d.pi.number} is already made for this PO.`);
  const row = await (await db()).collection<QuoteRow>("salesDocs").findOne({ _id: `estimates:${estimateId}` });
  if (!row || String(row.row.customer_id) !== d.customerId) throw new Error("That quotation isn't this customer's.");
  if (needsCustomerCheck(d)) throw new Error("Confirm the customer first.");
  // No lines read off the PO: the quote's items fill them.
  const lines = d.lines.length ? null : fromQuote(await quoteLines(estimateId, String(row.lmt ?? row.row.last_modified_time ?? "")));
  await (await pos()).updateOne({ _id: id }, { $set: { quote: { id: estimateId, number: String(row.row.estimate_number ?? ""), made: false, sent: String(row.row.status) !== "draft", at: now(), by }, ...(lines?.length ? { lines } : {}) } });
}

/** Case 2: a quotation made in Zoho Books from the PO's lines (each needs an item); emailed to the customer when `send`. */
export async function makeQuote(id: string, send: boolean, me: { id: string; name: string }): Promise<{ number: string; estimateId: string }> {
  const { booksApi, createQuote } = await import("./quotations");
  const { salespersonFor } = await import("./performa");
  const d = await one(id);
  if (!d.customerId) throw new Error("Pick the customer first.");
  if (needsCustomerCheck(d)) throw new Error("Confirm the customer first.");
  if (d.quote) throw new Error(`${d.quote.number} is already this PO's quotation.`);
  const missing = d.lines.filter((l) => !l.itemId);
  if (!d.lines.length) throw new Error("No items on this PO yet. Add them first.");
  if (missing.length) throw new Error(`Match or make an item for: ${missing.map((l) => l.text.slice(0, 40)).join(", ")}.`);
  const items = new Map((await catalogFull()).map((i) => [i.id, i]));
  const lines = d.lines.map((l) => ({ itemId: l.itemId!, qty: l.qty && l.qty > 0 ? l.qty : 1, rate: l.rate ?? items.get(l.itemId!)?.rate ?? 0 }));
  // Who it goes to: the person who sent the PO, else the customer's main contact.
  type Person = { contact_person_id?: string; email?: string; is_primary_contact?: boolean };
  const people = (((await booksApi("GET", `/contacts/${d.customerId}`)).contact as { contact_persons?: Person[] } | undefined)?.contact_persons ?? []).filter((p) => p.contact_person_id);
  const from = d.source.kind === "mail" ? d.source.from.toLowerCase() : "";
  const to = people.filter((p) => from && p.email?.toLowerCase() === from);
  const chosen = (to.length ? to : people.filter((p) => p.is_primary_contact && p.email)).slice(0, 3);
  if (send && !chosen.length) throw new Error("This customer has no contact person with an email in Zoho. Add one there, or make the quotation without emailing.");
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const made = await createQuote({
    customerId: d.customerId, contactPersonIds: chosen.map((p) => String(p.contact_person_id)), lines, send,
    details: { sendToCrm: "No", reminderFrequency: "None", reminderDate: today, salesperson: await salespersonFor(me), ...(d.poNumber ? { reference: d.poNumber.slice(0, 50) } : {}) },
  });
  if (!made.estimateId) throw new Error("Zoho Books took the quotation but didn't say which it is. Check Quotes in Zoho.");
  await (await db()).collection("quotationsSent").insertOne({ _id: made.estimateId, number: made.number, customerId: d.customerId, customerName: d.customerName ?? "", total: made.total, sent: send, status: made.status, by: me.name, byId: me.id, at: now(), lines: lines.length } as never);
  await (await pos()).updateOne({ _id: id }, { $set: { quote: { id: made.estimateId, number: made.number, made: true, sent: send, at: now(), by: me.name } } });
  return { number: made.number, estimateId: made.estimateId };
}

/** The PI from the PO's quotation, with the PO number on it and the PO's PDF attached. */
export async function makePi(id: string, me: { id: string; name: string }, finance?: unknown): Promise<{ number: string; poAttached: boolean; existed?: boolean } | import("./accounts").NeedFinance> {
  const { convertToPerforma, salespersonFor } = await import("./performa");
  const { attachPiPo } = await import("./piFiles");
  const { itemSets } = await import("./zoho");
  const d = await one(id);
  if (d.pi) throw new Error(`The PI ${d.pi.number} is already made for this PO.`);
  if (!d.quote) throw new Error("Pick the quotation first (or make one from the PO).");
  // Already made in Zoho (maybe minutes ago): that one is shown, never a second (owner, 1 Dec).
  if (d.customerId) {
    const { poKey } = await import("./poMatch");
    const { booksApi } = await import("./quotations");
    const sos = ((await booksApi("GET", `/salesorders?customer_id=${encodeURIComponent(d.customerId)}&per_page=200&sort_column=date&sort_order=D`)).salesorders ?? []) as SoLite[];
    const so = piAmong(d, sos, poKey);
    if (so) return { ...(await attachPi(d, so)), existed: true };
  }
  // The finance person (owner, 2 Dec: required on PIs in Zoho): the customer's last one, else the box asks.
  const { financeForNewPi, recordFinance } = await import("./accounts");
  const fin = await financeForNewPi(d.customerId ?? "", d.customerName ?? "", finance);
  if ("needFinance" in fin) return fin;
  // Two clicks / two people: the second waits for nothing — the PO is marked while Zoho works.
  const lock = await (await pos()).updateOne({ _id: id, pi: { $exists: false }, piBusy: { $exists: false } } as never, { $set: { piBusy: now() } } as never);
  if (!lock.modifiedCount) throw new Error("The PI is being made already. Refresh in a minute.");
  try {
    // Zoho converts only an Accepted quote (4 Dec: a picked draft was refused, "Only accepted quotes can be converted"):
    // made or picked, its status is read from Zoho now; a draft is marked Sent first, then Accepted (the PO is the yes).
    {
      const { booksApi, setQuoteStatus } = await import("./quotations");
      const status = String(((await booksApi("GET", `/estimates/${d.quote.id}`)).estimate as { status?: string } | undefined)?.status ?? "");
      if (status === "draft") await setQuoteStatus(d.quote.id, "sent");
      if (status !== "accepted" && status !== "invoiced") await setQuoteStatus(d.quote.id, "accepted");
    }
    const items = ((await kvDoc<{ items?: ZItem[] }>("zoho_items")) as { items?: ZItem[] } | null)?.items ?? [];
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    // Claude's reading of the PO fills the PI too: its prices per matched item and its payment terms (owner, 2 Dec).
    const r = d.ai?.state === "done" ? d.ai.read : undefined;
    const { paymentDaysOf } = await import("./poReadRules");
    const fromPo = r ? { rates: new Map(d.lines.filter((l) => l.itemId && l.rate !== null && l.rate > 0).map((l) => [l.itemId as string, l.rate as number])), paymentTerms: r.paymentTerms.trim().slice(0, 500), paymentDays: paymentDaysOf(r) } : null;
    const draft = await convertToPerforma(d.quote.id, null, itemSets(items).training, today, await salespersonFor(me), fin.finance, fromPo);
    if (d.customerId) await recordFinance(d.customerId, fin.finance, me.name).catch(() => {});
    let poAttached = false;
    if (d.pdf) {
      try {
        await attachPiPo(draft.salesorderId, new File([new Uint8Array(d.pdf.buffer)], d.fileName || "PO.pdf", { type: "application/pdf" }), d.poNumber || undefined);
        poAttached = true;
      } catch (e) { console.error(`[logistics po] PO on PI ${draft.number}: ${e instanceof Error ? e.message : e}`); }
    } else if (d.poNumber) {
      const { setPiPo } = await import("./piFiles");
      await setPiPo(draft.salesorderId, d.poNumber).catch(() => {});
    }
    await (await pos()).updateOne({ _id: id }, { $set: { pi: { id: draft.salesorderId, number: draft.number, at: now(), by: me.name, poAttached } }, $unset: { piBusy: "" } } as never);
    return { number: draft.number, poAttached };
  } catch (e) {
    await (await pos()).updateOne({ _id: id }, { $unset: { piBusy: "" } } as never);
    throw e;
  }
}

/* ---------------- An emailed PO, start to finish (5 Dec, Jasmeet: see it, confirm the customer, quote, PI, send) ---------------- */

/** The customer found for this PO is the right one. */
export async function confirmCustomer(id: string, by: string): Promise<void> {
  const d = await one(id);
  if (!d.customerId) throw new Error("Pick the customer first.");
  await (await pos()).updateOne({ _id: id }, { $set: { customerConfirmed: { at: now(), by } } });
}

/** The email the PO came in: who, when, subject and its words (read from po@ once, then kept). */
export async function poEmail(id: string): Promise<{ from: string; subject: string; at: string; text: string } | null> {
  const d = await (await pos()).findOne({ _id: id }, { projection: { pdf: 0, text: 0 } });
  if (!d || d.source.kind !== "mail") return null;
  const src = d.source;
  let text = d.emailText;
  if (text === undefined) {
    const { mailContent } = await import("./zohoMail");
    text = htmlText(await mailContent(PO_MAILBOX, src.folderId, src.messageId)).slice(0, 20_000);
    await (await pos()).updateOne({ _id: id }, { $set: { emailText: text } });
  }
  return { from: src.from, subject: src.subject, at: src.at, text };
}

const inrText = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** The PI email, ready to check: to whoever sent the PO, Cc sales@, wording from Templates → "Performa for a purchase order". */
export async function piEmailDraft(id: string, me: { id: string; name: string }): Promise<{ to: string[]; cc: string[]; subject: string; text: string; contacts: { name: string; email: string }[]; emailed: { at: string; by: string; to: string[] } | null; live: boolean }> {
  const d = await one(id);
  if (!d.pi) throw new Error("Make the PI first.");
  const { booksApi, contactPeople } = await import("./quotations");
  const { piEmail } = await import("./performaRules");
  const { piTemplate, templateOverrides } = await import("./templateStore");
  const { mergeCc, signature } = await import("./quoteEmails");
  const so = ((await booksApi("GET", "/salesorders/" + d.pi.id)).salesorder ?? {}) as { total?: number; salesperson_name?: string };
  const contacts = d.customerId ? (await contactPeople(d.customerId).catch(() => [])).filter((c) => c.email).map((c) => ({ name: c.name, email: c.email.toLowerCase() })) : [];
  const sender = d.source.kind === "mail" ? d.source.from.toLowerCase() : "";
  const to = sender ? [sender] : contacts.slice(0, 1).map((c) => c.email);
  const who = contacts.find((c) => c.email === to[0])?.name ?? "";
  const m = piEmail(await piTemplate("po"), {
    name: who, number: d.pi.number, quote: d.quote?.number ?? "", po: d.poNumber, training: "", dates: "", location: "", people: "",
    total: typeof so.total === "number" ? inrText(so.total) : "", sign: "Warm regards," + LF_MARK + signature(so.salesperson_name || me.name, await templateOverrides()),
  });
  return { to, cc: mergeCc(to, []), subject: m.subject, text: m.text, contacts, emailed: d.pi.emailed ?? null, live: process.env.VERCEL_ENV === "production" };
}
const LF_MARK = String.fromCharCode(10);

/** Send the PI (Zoho attaches its PDF) and remember who it went to. */
export async function emailPoPi(id: string, m: { to: string[]; cc: string[]; subject: string; text: string }, by: string): Promise<void> {
  const d = await one(id);
  if (!d.pi) throw new Error("Make the PI first.");
  const { emailPerforma } = await import("./performa");
  const { textToHtml } = await import("./performaRules");
  await emailPerforma(d.pi.id, { to: m.to, cc: m.cc, subject: m.subject, body: textToHtml(m.text) });
  await (await pos()).updateOne({ _id: id }, { $set: { "pi.emailed": { at: now(), by, to: m.to } } });
}

/** Forget the picked / made quotation (before a PI): pick another. A made one stays in Zoho. */
export async function dropQuote(id: string): Promise<void> {
  const d = await one(id);
  if (d.pi) throw new Error(`The PI ${d.pi.number} is already made from it.`);
  await (await pos()).updateOne({ _id: id }, { $unset: { quote: "" } });
}

/* ---------------- The story ---------------- */

/** The next step done (only the first not done), with an optional note, or the last one undone. */
export async function markStep(id: string, step: PoStep, undo: boolean, by: string, note?: unknown): Promise<void> {
  const d = await one(id);
  const keys = PO_STEPS.map((s) => s.key);
  const steps = stepsOf(d);
  if (undo) {
    const last = [...keys].reverse().find((k) => steps[k]);
    if (last && !d.steps[last]) throw new Error("That step counts as done because the PI is made.");
    if (last !== step || step === "received") throw new Error("Only the last step done can be undone.");
    await (await pos()).updateOne({ _id: id }, { $unset: { [`steps.${step}`]: "" } });
    return;
  }
  if (stepOf(steps) !== step) throw new Error("Do the steps in order.");
  const text = typeof note === "string" ? note.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  await (await pos()).updateOne({ _id: id }, { $set: { [`steps.${step}`]: { at: now(), by, ...(text ? { note: text } : {}) } } });
}

/** Where it ships: the PI's ship-to address (else the customer's) and who to call, from Zoho Books. */
export async function shipTo(id: string): Promise<{ from: "pi" | "customer"; lines: string[]; people: { name: string; phone: string; email: string }[] }> {
  const { booksApi } = await import("./quotations");
  const d = await one(id);
  if (!d.customerId) throw new Error("Pick the customer first.");
  type Addr = { attention?: string; address?: string; street2?: string; city?: string; state?: string; zip?: string; country?: string; phone?: string };
  type Person = { first_name?: string; last_name?: string; phone?: string; mobile?: string; email?: string; is_primary_contact?: boolean };
  let addr: Addr | undefined, from: "pi" | "customer" = "customer";
  if (d.pi) {
    addr = ((await booksApi("GET", `/salesorders/${d.pi.id}`)).salesorder as { shipping_address?: Addr } | undefined)?.shipping_address;
    if (addr?.address || addr?.city) from = "pi";
  }
  const contact = (await booksApi("GET", `/contacts/${d.customerId}`)).contact as { shipping_address?: Addr; billing_address?: Addr; contact_persons?: Person[] } | undefined;
  if (from === "customer") addr = contact?.shipping_address?.address ? contact.shipping_address : contact?.billing_address;
  const a = addr ?? {};
  const lines = [a.attention, a.address, a.street2, [a.city, a.state, a.zip].filter(Boolean).join(", "), a.country, a.phone ? `Phone ${a.phone}` : ""].map((x) => String(x ?? "").trim()).filter(Boolean);
  const sender = d.source.kind === "mail" ? d.source.from.toLowerCase() : "";
  const people = (contact?.contact_persons ?? [])
    .sort((x, y) => Number(y.email?.toLowerCase() === sender) - Number(x.email?.toLowerCase() === sender) || Number(Boolean(y.is_primary_contact)) - Number(Boolean(x.is_primary_contact)))
    .slice(0, 3).map((p) => ({ name: [p.first_name, p.last_name].filter(Boolean).join(" "), phone: p.mobile || p.phone || "", email: p.email ?? "" }));
  return { from, lines, people };
}

export async function hidePo(id: string, hide: boolean, by: string): Promise<void> {
  await one(id);
  await (await pos()).updateOne({ _id: id }, hide ? { $set: { hidden: { at: now(), by } } } : { $unset: { hidden: "" } });
}

/** Read again from its text (after the rules changed): picks and hand-added lines are kept. */
export async function rereadPo(id: string): Promise<void> {
  const d = await one(id);
  await understand(d, d.source.kind === "mail" ? d.source.from : "");
  const { _id, pdf: _p, ...rest } = d; void _p;
  await (await pos()).updateOne({ _id }, { $set: rest });
}

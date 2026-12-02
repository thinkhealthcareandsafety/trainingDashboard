import "server-only";
import { db } from "./db";
import type { ZItem } from "./zoho";
import type { ShipLite } from "./poIntake";
import { type AccCustomer, type AccInvoice, type Finance, type Marks, type Note, cleanFinance, cleanMarks, cleanNote, groupByCustomer, isOverdue } from "./accountsRules";
import { piOf } from "./invoiceConverterRules";

/*
 * Accounts → Overdue invoices (owner, 2 Dec). The invoices come from our copy of Zoho (salesDocs, kept fresh by the sync),
 * so opening the page costs no Zoho call. What's marked here lives in MongoDB only:
 *  - accountsInvoices { _id: invoice id, delivered, doneOn, submitted, emailed, epd, notes: [{ text, by, at }] (last 50), by, at }
 *  - accountsFinance  { _id: customer id, name, phone, email, by, at }
 * Delivery dates come from SureShip (its kept copy, never waited for) when a shipment carries the invoice
 * or its PI; a date typed here wins. Goods vs service: from Zoho Analytics' copy of the invoice lines (training items =
 * service, "completed" instead of "delivered").
 */

type SalesRow = { _id: string; id: string; row: Record<string, unknown> };
type MarkDoc = Marks & { _id: string; by?: string; at?: string; notes?: Note[] };
type FinanceDoc = Finance & { _id: string; by?: string; at?: string };

const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const istDate = (iso: string) => (Number.isNaN(Date.parse(iso)) ? iso.slice(0, 10) : new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10));
const marksCol = async () => (await db()).collection<MarkDoc>("accountsInvoices");
const financeCol = async () => (await db()).collection<FinanceDoc>("accountsFinance");

/** Invoice ids whose every line is a training / service item. */
async function serviceInvoices(ids: Set<string>): Promise<Set<string>> {
  try {
    const { copyTables } = await import("./analytics/source");
    const { itemSets } = await import("./zoho");
    const t = await copyTables();
    const zItems = (((await (await db()).collection<{ _id: string; items?: ZItem[] }>("kv").findOne({ _id: "zoho_items" }))?.items) ?? []);
    const training = itemSets(zItems).training;
    const lines = new Map<string, string[]>();
    for (const r of (t.invoiceItems ?? []) as Record<string, string>[]) {
      const id = String(r["Invoice ID"] ?? "");
      if (ids.has(id)) lines.set(id, [...(lines.get(id) ?? []), String(r["Product ID"] ?? "")]);
    }
    return new Set([...lines].filter(([, p]) => p.length && p.every((x) => training.has(x))).map(([id]) => id));
  } catch {
    return new Set(); // no Analytics copy yet: everything counts as goods
  }
}

async function keptShipments(): Promise<ShipLite[]> {
  return ((await (await db()).collection<{ _id: string; list?: ShipLite[] }>("kv").findOne({ _id: "sureship_ships" }))?.list) ?? [];
}

export async function accountsBoard(): Promise<{ customers: AccCustomer[] }> {
  const today = istToday();
  const rows = (await (await db()).collection<SalesRow>("salesDocs").find({ kind: "invoices", "row.status": { $in: ["overdue", "partially_paid"] } }, { projection: { id: 1, row: 1 } }).toArray())
    .filter((r) => isOverdue(r.row, today));
  const ids = rows.map((r) => String(r.id));
  const [marks, finance, ships, services] = await Promise.all([
    (await marksCol()).find({ _id: { $in: ids } }).toArray(),
    (await financeCol()).find({}).toArray(),
    // SureShip's kept copy only, never a fresh read: SureShip sleeps on Render and can take a minute to wake (owner, 2 Dec:
    // "the loader is mega stuck"). Logistics Follow-ups keeps the copy fresh.
    keptShipments(),
    serviceInvoices(new Set(ids)),
  ]);
  const markOf = new Map(marks.map((m) => [m._id, m]));
  // SureShip's delivery per invoice number and per PI (its shipment carries one or both).
  const deliveredBy = new Map<string, string>();
  for (const s of ships) {
    if (!s.deliveredAt) continue;
    for (const k of [s.invoice, s.pi]) if (k) { const key = k.toLowerCase(); const d = istDate(s.deliveredAt); if (!deliveredBy.has(key) || d > deliveredBy.get(key)!) deliveredBy.set(key, d); }
  }
  const list = rows.map((r) => {
    const id = String(r.id), m: Omit<MarkDoc, "_id"> = markOf.get(id) ?? {}, number = String(r.row.invoice_number ?? "");
    const kind: AccInvoice["kind"] = services.has(id) ? "service" : "goods";
    const pi = piOf(r.row.reference_number);
    const shipped = kind === "goods" ? deliveredBy.get(number.toLowerCase()) ?? (pi ? deliveredBy.get(pi.toLowerCase()) : undefined) : undefined;
    const doneOn = m.doneOn ?? shipped;
    return {
      customerId: String(r.row.customer_id ?? r.row.customer_name ?? ""), customerName: String(r.row.customer_name ?? ""),
      id, number, date: String(r.row.date ?? "").slice(0, 10), due: String(r.row.due_date ?? "").slice(0, 10),
      total: Number(r.row.total) || 0, balance: Number(r.row.balance) || 0, kind,
      delivered: m.delivered ?? Boolean(shipped), ...(doneOn ? { doneOn } : {}), ...(!m.doneOn && shipped ? { fromSureship: true } : {}),
      submitted: Boolean(m.submitted), emailed: Boolean(m.emailed), ...(m.epd ? { epd: m.epd } : {}), ...(m.notes?.length ? { notes: m.notes } : {}),
    };
  });
  const fin = new Map(finance.map(({ _id, name, phone, email }) => [_id, { name, phone, email }]));
  return { customers: groupByCustomer(list, fin) };
}

/** Marks an invoice (delivered / completed and when, submitted, emailed, EPD). */
export async function markInvoice(invoiceId: string, raw: unknown, by: string): Promise<Marks> {
  const c = cleanMarks(raw);
  if ("error" in c) throw new Error(c.error);
  const inv = await (await db()).collection<SalesRow>("salesDocs").findOne({ _id: `invoices:${invoiceId}` }, { projection: { _id: 1 } });
  if (!inv) throw new Error("That invoice isn't in our copy of Zoho. Refresh the page.");
  const unset = Object.fromEntries(c.clear.map((k) => [k, "" as const]));
  const doc = await (await marksCol()).findOneAndUpdate({ _id: invoiceId }, { $set: { ...c.set, by, at: new Date().toISOString() }, ...(c.clear.length ? { $unset: unset } : {}) }, { upsert: true, returnDocument: "after" });
  const { _id: _i, by: _b, at: _a, notes: _n, ...marks } = doc ?? { _id: invoiceId };
  void _i; void _b; void _a; void _n;
  return marks;
}

/** A note on chasing an invoice; the last 50 are kept. */
export async function addNote(invoiceId: string, raw: unknown, by: string): Promise<Note[]> {
  const text = cleanNote(raw);
  if (typeof text !== "string") throw new Error(text.error);
  const inv = await (await db()).collection<SalesRow>("salesDocs").findOne({ _id: `invoices:${invoiceId}` }, { projection: { _id: 1 } });
  if (!inv) throw new Error("That invoice isn't in our copy of Zoho. Refresh the page.");
  const note: Note = { text, by, at: new Date().toISOString() };
  const doc = await (await marksCol()).findOneAndUpdate({ _id: invoiceId }, { $push: { notes: { $each: [note], $slice: -50 } } }, { upsert: true, returnDocument: "after" });
  return doc?.notes ?? [note];
}

/** A customer's finance person (all blank removes it). */
export async function setFinance(customerId: string, raw: unknown, by: string): Promise<Finance | null> {
  const f = cleanFinance(raw);
  if (f && "error" in f) throw new Error(f.error);
  const col = await financeCol();
  if (!f) { await col.deleteOne({ _id: customerId }); return null; }
  await col.replaceOne({ _id: customerId }, { ...f, by, at: new Date().toISOString() }, { upsert: true });
  return f;
}

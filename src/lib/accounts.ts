import "server-only";
import { db } from "./db";
import type { ZItem } from "./zoho";
import type { ShipLite } from "./poIntake";
import { type AccCustomer, type AccInvoice, type Finance, type FinanceChoices, type FinanceUse, type Marks, type Note, type NeedFinance, cleanFinance, financeChoicesFrom, piFinanceOf, isFinanceContact, cleanMarks, cleanNote, financeList, groupByCustomer, isOverdue, piFinance, sameAsCurrent, useFinance, zohoCanKeep } from "./accountsRules";
export type { FinanceChoices, NeedFinance } from "./accountsRules";
import { piOf } from "./invoiceConverterRules";
import { kvDoc } from "./cachedRead";

/*
 * Accounts → Overdue invoices (owner, 2 Dec). The invoices come from our copy of Zoho (salesDocs, kept fresh by the sync),
 * so opening the page costs no Zoho call. What's marked here lives in MongoDB only:
 *  - accountsInvoices { _id: invoice id, delivered, doneOn, submitted, emailed, epd, notes: [{ text, by, at }] (last 50), by, at }
 *  - accountsFinance  { _id: customer id, list: [{ name, phone, email, at, by, contactPersonId }] } newest first: the finance
 *    people used for the customer, the first is the default on the next PI (owner, 2 Dec); each is also a contact person
 *    on the customer in Zoho (designation "Finance"). An older doc { name, phone, email } reads as a list of one.
 * Delivery dates come from SureShip (its kept copy, never waited for) when a shipment carries the invoice
 * or its PI; a date typed here wins. Goods vs service: from Zoho Analytics' copy of the invoice lines (training items =
 * service, "completed" instead of "delivered").
 */

type SalesRow = { _id: string; id: string; row: Record<string, unknown> };
type MarkDoc = Marks & { _id: string; by?: string; at?: string; notes?: Note[]; finance?: Finance };
type FinanceDoc = { _id: string; list?: FinanceUse[]; name?: string; phone?: string; email?: string; by?: string; at?: string };
export const FINANCE_DESIGNATION = "Finance";

const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const istDate = (iso: string) => (Number.isNaN(Date.parse(iso)) ? iso.slice(0, 10) : new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10));
const marksCol = async () => (await db()).collection<MarkDoc>("accountsInvoices");
const financeCol = async () => (await db()).collection<FinanceDoc>("accountsFinance");

/** Invoice ids whose every line is a training / service item (among `ids`). */
async function serviceInvoices(ids: Set<string>): Promise<Set<string>> {
  try {
    const all = await allServiceInvoices();
    return new Set([...ids].filter((id) => all.has(id)));
  } catch {
    return new Set(); // no Analytics copy yet: everything counts as goods
  }
}

/*
 * Which invoices are service-only, worked out once per Analytics refresh and item list (4 Dec: a fresh server read the
 * Analytics invoice lines, ~0.2 MB zipped, and the item list, ~250 KB, from the slowed database just for this). The first
 * server to work it out saves the answer (a list of invoice ids) in `packs` under that version; others read just that.
 */
type ServicePack = { _id: string; key: string; ids: string[]; at: string };
const SERVICE_PACK = "accountsServiceIds";
const GS = globalThis as unknown as { __thServiceIds?: { key: string; ids: Set<string> } | null };

/** A kv document's hash, worked out by Mongo (a few bytes); "" where it can't (tests). */
async function kvHash(id: string): Promise<string> {
  const [r] = await (await db()).collection<{ _id: string }>("kv").aggregate<{ h: unknown }>([{ $match: { _id: id } }, { $project: { _id: 0, h: { $toHashedIndexKey: "$$ROOT" } } }]).toArray().catch(() => [] as { h: unknown }[]);
  return r ? String(r.h) : "";
}

async function allServiceInvoices(): Promise<Set<string>> {
  const { copyTable, dataState } = await import("./analytics/source");
  const [state, itemsHash] = await Promise.all([dataState(), kvHash("zoho_items")]);
  const key = state.refreshedAt && itemsHash ? `${state.refreshedAt}|${itemsHash}` : "";
  if (key && GS.__thServiceIds?.key === key) return GS.__thServiceIds.ids;
  const packs = (await db()).collection<ServicePack>("packs");
  if (key) {
    const saved = await packs.findOne({ _id: SERVICE_PACK, key }).catch(() => null);
    if (saved?.key === key && Array.isArray(saved.ids)) {
      GS.__thServiceIds = { key, ids: new Set(saved.ids) };
      return GS.__thServiceIds.ids;
    }
  }
  const { itemSets } = await import("./zoho");
  // Only the invoice lines (not the whole Analytics copy), with the item list at the same time.
  const [invoiceItems, zDoc] = await Promise.all([copyTable("invoiceItems"), kvDoc<{ items?: ZItem[] }>("zoho_items")]);
  const training = itemSets(zDoc?.items ?? []).training;
  const lines = new Map<string, string[]>();
  for (const r of (invoiceItems ?? []) as Record<string, string>[]) {
    const id = String(r["Invoice ID"] ?? "");
    if (id) lines.set(id, [...(lines.get(id) ?? []), String(r["Product ID"] ?? "")]);
  }
  const ids = new Set([...lines].filter(([, p]) => p.length && p.every((x) => training.has(x))).map(([id]) => id));
  if (key) {
    GS.__thServiceIds = { key, ids };
    await packs.replaceOne({ _id: SERVICE_PACK }, { key, ids: [...ids], at: new Date().toISOString() }, { upsert: true })
      .catch((e) => console.warn(`[accounts] service ids not saved (${e instanceof Error ? e.message : e})`));
  }
  return ids;
}

/**
 * SureShip's kept copy, only what Accounts uses: invoice, PI and delivery date of delivered shipments (~30 KB of the
 * 580 KB doc; the free database is slowed once over its weekly transfer, 4 Dec). Read again only when the doc changed
 * (a tiny hash check first, like kvDoc). Where the database can't run the aggregation (tests), the whole doc.
 */
const slimShips: { h?: string; list: ShipLite[] } = { list: [] };
async function keptShipments(): Promise<ShipLite[]> {
  const col = (await db()).collection<{ _id: string }>("kv");
  const match = { $match: { _id: "sureship_ships" } };
  const [r] = await col.aggregate<{ h: unknown }>([match, { $project: { _id: 0, h: { $toHashedIndexKey: "$$ROOT" } } }]).toArray().catch(() => [] as { h: unknown }[]);
  if (!r) return ((await kvDoc<{ list?: ShipLite[] }>("sureship_ships"))?.list) ?? [];
  if (slimShips.h === String(r.h)) return slimShips.list;
  const [d] = await col.aggregate<{ list?: ShipLite[] }>([match, { $project: { _id: 0, list: { $map: {
    input: { $filter: { input: { $ifNull: ["$list", []] }, as: "s", cond: { $gt: ["$$s.deliveredAt", null] } } },
    as: "s", in: { invoice: "$$s.invoice", pi: "$$s.pi", deliveredAt: "$$s.deliveredAt" },
  } } } }]).toArray();
  slimShips.h = String(r.h);
  slimShips.list = d?.list ?? [];
  return slimShips.list;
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
  // Each invoice's PI (its reference names it) and the finance person on that PI (owner, 3 Dec: "PI → invoice").
  const piNumbers = [...new Set(rows.map((r) => piOf(r.row.reference_number)).filter((x): x is string => Boolean(x)))];
  const piRows = piNumbers.length ? await (await db()).collection<SalesRow>("salesDocs").find({ kind: "salesorders", "row.salesorder_number": { $in: piNumbers } }, { projection: { "row.salesorder_number": 1, "row.cf_finance_person_s_name": 1, "row.cf_finance_person_s_number": 1, "row.cf_finance_person_s_email": 1 } }).toArray() : [];
  const piFinance = new Map(piRows.flatMap((r) => { const f = piFinanceOf(r.row); return f ? [[String(r.row.salesorder_number).toLowerCase(), f] as const] : []; }));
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
    const fromPi = pi ? piFinance.get(pi.toLowerCase()) : undefined;
    const fin = m.finance ? { finance: m.finance, financeFrom: "here" as const } : fromPi ? { finance: fromPi, financeFrom: "pi" as const } : {};
    return {
      customerId: String(r.row.customer_id ?? r.row.customer_name ?? ""), customerName: String(r.row.customer_name ?? ""),
      id, number, date: String(r.row.date ?? "").slice(0, 10), due: String(r.row.due_date ?? "").slice(0, 10),
      total: Number(r.row.total) || 0, balance: Number(r.row.balance) || 0, kind,
      delivered: m.delivered ?? Boolean(shipped), ...(doneOn ? { doneOn } : {}), ...(!m.doneOn && shipped ? { fromSureship: true } : {}),
      submitted: Boolean(m.submitted), emailed: Boolean(m.emailed), ...(m.epd ? { epd: m.epd } : {}), ...(m.notes?.length ? { notes: m.notes } : {}), ...fin,
    };
  });
  const fin = new Map(finance.map((d) => [d._id, financeList(d).map(({ name, phone, email }) => ({ name, phone, email }))]));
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
  const { _id: _i, by: _b, at: _a, notes: _n, finance: _f, ...marks } = doc ?? { _id: invoiceId };
  void _i; void _b; void _a; void _n; void _f;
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

/**
 * The finance person typed for one invoice on Accounts (owner, 3 Dec: an invoice's PI can name someone else than the
 * customer's usual one): kept on the invoice here, and saved to the customer in Zoho as Finance. All blank goes back to
 * the PI's. Never written to the PI or the invoice in Zoho.
 */
export async function setInvoiceFinance(invoiceId: string, raw: unknown, by: string): Promise<{ finance: Finance | null; zohoError?: string }> {
  const f = cleanFinance(raw);
  if (f && "error" in f) throw new Error(f.error);
  if (f && !f.name) throw new Error("Type the finance person's name");
  const inv = await (await db()).collection<SalesRow>("salesDocs").findOne({ _id: `invoices:${invoiceId}` }, { projection: { "row.customer_id": 1 } });
  if (!inv) throw new Error("That invoice isn't in our copy of Zoho. Refresh the page.");
  if (!f) { await (await marksCol()).updateOne({ _id: invoiceId }, { $unset: { finance: "" } }); return { finance: null }; }
  await (await marksCol()).updateOne({ _id: invoiceId }, { $set: { finance: f, by, at: new Date().toISOString() } }, { upsert: true });
  const customerId = String(inv.row.customer_id ?? "");
  const zohoError = customerId ? (await recordFinance(customerId, f, by)).zohoError : undefined;
  return { finance: f, ...(zohoError ? { zohoError } : {}) };
}

/** The customer's finance people, newest first (the first is the default). */
export async function financeFor(customerId: string): Promise<FinanceUse[]> {
  return financeList(await (await financeCol()).findOne({ _id: customerId }));
}
/** The finance person to put on a new PI: the one used last for this customer. */
export async function currentFinance(customerId: string): Promise<Finance | null> {
  const f = (await financeFor(customerId))[0];
  return f ? { name: f.name, phone: f.phone, email: f.email } : null;
}

/**
 * `f` was used for the customer (typed on Accounts, on a PI, or picked when a PI was made): it's saved in Zoho as a contact
 * person on the customer (designation Finance) and becomes the first of their finance people. Zoho refusing the contact
 * doesn't lose it here: the error comes back as `zohoError`. Zoho is only called for a new or changed person, and only
 * when there's an email or number to find them by again (a name alone would add a new contact on every save).
 */
export async function recordFinance(customerId: string, f: Finance, by: string): Promise<{ finance: Finance; zohoError?: string }> {
  let contactPersonId: string | undefined, zohoError: string | undefined;
  const col = await financeCol();
  const had = financeList(await col.findOne({ _id: customerId }));
  if (!zohoCanKeep(f)) zohoError = "add a number or email to save them in Zoho too";
  else if (/^\d+$/.test(customerId) && !sameAsCurrent(had, f)) {
    try {
      const { upsertContactPerson } = await import("./quotations");
      const parts = f.name.trim().split(/\s+/).filter(Boolean);
      contactPersonId = (await upsertContactPerson({ contactId: customerId, firstName: parts[0] ?? f.name, lastName: parts.slice(1).join(" "), email: f.email, phone: f.phone }, FINANCE_DESIGNATION)).id;
      await (await zohoFinCol()).deleteOne({ _id: customerId }); // the dropdown reads Zoho again
    } catch (e) {
      zohoError = e instanceof Error ? e.message : String(e);
      console.error(`[accounts] finance contact for ${customerId}: ${zohoError}`);
    }
  }
  const list = useFinance(had, f, by, new Date().toISOString(), contactPersonId);
  await col.replaceOne({ _id: customerId }, { list }, { upsert: true });
  return { finance: f, ...(zohoError ? { zohoError } : {}) };
}

/**
 * The finance person for a new PI (owner, 2 Dec: "fill silently, ask only if unknown"): the one sent with the request
 * (picked or typed in the box), else the customer's last one when it's complete. Otherwise what the box needs: what we
 * know so far and the customer's contact persons in Zoho to pick from.
 */
export async function financeForNewPi(customerId: string, customerName: string, raw: unknown): Promise<{ finance: Finance } | NeedFinance> {
  const ask = async (error?: string): Promise<NeedFinance> => {
    const { contactPeople } = await import("./quotations");
    const contacts = /^\d+$/.test(customerId) ? await contactPeople(customerId).catch(() => []) : [];
    return { needFinance: true, customer: customerName, known: await currentFinance(customerId), contacts, ...(error ? { error } : {}) };
  };
  if (raw) {
    const f = piFinance(raw);
    return "error" in f ? ask(f.error) : { finance: f };
  }
  const known = await currentFinance(customerId);
  const f = known ? piFinance(known) : null;
  return f && !("error" in f) ? { finance: f } : ask();
}

/** A customer's finance person from the Accounts page; all blank takes the current one off our list (Zoho keeps the contact). */
export async function setFinance(customerId: string, raw: unknown, by: string): Promise<{ finance: Finance | null; earlier: Finance[]; zohoError?: string }> {
  const f = cleanFinance(raw);
  if (f && "error" in f) throw new Error(f.error);
  if (!f?.name) { if (f) throw new Error("Type the finance person's name"); }
  const col = await financeCol();
  let zohoError: string | undefined;
  if (!f) {
    const rest = financeList(await col.findOne({ _id: customerId })).slice(1);
    await col.replaceOne({ _id: customerId }, { list: rest }, { upsert: true });
  } else zohoError = (await recordFinance(customerId, f, by)).zohoError;
  const list = (await financeFor(customerId)).map(({ name, phone, email }) => ({ name, phone, email }));
  return { finance: list[0] ?? null, earlier: list.slice(1), ...(zohoError ? { zohoError } : {}) };
}

/*
 * The finance dropdown (owner, 3 Dec: on every PI screen and on Accounts, "fetch directly from the customer"): the
 * customer's contact persons in Zoho with "finance" in Designation or Department. Kept 30 minutes in zohoFinance
 * { _id: customer id, list, at } so a page with many customers doesn't call Zoho for each every time; a finance person
 * saved here clears it, and `fresh` reads Zoho again.
 */
type ZohoFinDoc = { _id: string; list: Finance[]; at: string };
const zohoFinCol = async () => (await db()).collection<ZohoFinDoc>("zohoFinance");
const ZOHO_FIN_MS = 30 * 60_000;

/** The customer's Finance contacts in Zoho; null when Zoho can't be read and nothing is kept. */
async function zohoFinance(customerId: string, fresh: boolean): Promise<Finance[] | null> {
  if (!/^\d+$/.test(customerId)) return null;
  const col = await zohoFinCol();
  const kept = await col.findOne({ _id: customerId });
  if (!fresh && kept && Date.now() - Date.parse(kept.at) < ZOHO_FIN_MS) return kept.list;
  try {
    const { contactPeople } = await import("./quotations");
    const list = (await contactPeople(customerId)).filter(isFinanceContact).map(({ name, phone, email }) => ({ name, phone, email }));
    await col.replaceOne({ _id: customerId }, { list, at: new Date().toISOString() }, { upsert: true });
    return list;
  } catch (e) {
    console.error(`[accounts] Finance contacts of ${customerId}: ${e instanceof Error ? e.message : e}`);
    return kept?.list ?? null;
  }
}

/** The finance dropdown for one customer: their Finance contacts in Zoho and the one picked at first. */
export async function financeChoices(customerId: string, fresh = false): Promise<FinanceChoices> {
  const [zoho, ours] = await Promise.all([zohoFinance(customerId, fresh), financeFor(customerId)]);
  return financeChoicesFrom(zoho, ours.map(({ name, phone, email }) => ({ name, phone, email })));
}

/** The same for many customers (Accounts), a few Zoho reads at a time. */
export async function financeChoicesMany(ids: string[], fresh = false): Promise<Record<string, FinanceChoices>> {
  const out: Record<string, FinanceChoices> = {};
  const queue = [...new Set(ids)];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) out[id] = await financeChoices(id, fresh);
  }));
  return out;
}

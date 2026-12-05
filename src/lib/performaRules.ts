import { type Proposal, fmtProposalDate } from "./portalRules";
import { renderTemplate } from "./templateText";

/*
 * Accept date → Performa (owner, 12 Nov): Accept on a proposed date converts the quotation into a Draft sales order in
 * Zoho Books (the org's Performa Invoice, numbered Performa-…), the same as Zoho's "Convert to Sales Order". The draft is
 * then edited on our dashboard and saved straight to the Zoho draft; Performa email templates send it.
 * Pure: the fields as Zoho has them (read 12 Nov from Settings → Sales Order fields), the defaults, the checks.
 */

/** The org's sales order custom fields (field id, as Zoho lists them, 12 Nov 2026). Dropdown options are spelt exactly as Zoho has them,
 * stray spaces included, so what we send always matches; shown and compared trimmed. */
export const PI_FIELDS = {
  poDate: { id: "982417000008510351", label: "Purchase Order Date", type: "date", required: true },
  trainer: { id: "982417000020925027", label: "Trainer Name", type: "dropdown", options: [" None", "Sumit Shah ", "Ashish Dalal", " Baiju Stephen", "Shikha Dixit", "Priyanka ", "Other "] },
  poNumber: { id: "982417000003206201", label: "Purchase Order Number #", type: "text" },
  trainingDate: { id: "982417000020925037", label: "Training Date", type: "date" },
  leadSource: { id: "982417000020925014", label: "Lead Source", type: "dropdown", options: ["Indiamart", "BuyAEDINDIA ", "Direct ", "Events ", "Social Media", "Reference ", "Amazon"] },
  businessType: { id: "982417000020925044", label: "Business Type", type: "dropdown", options: ["Autofill", "Products ", "Services", "Both"] },
  // The finance person (owner, 2 Dec: required in Zoho from now on; used further down our processes).
  financeName: { id: "982417000025284103", label: "Finance Person's Name", type: "text", required: true },
  financePhone: { id: "982417000025284106", label: "Finance Person's Number", type: "phone", required: true },
  financeEmail: { id: "982417000025284109", label: "Finance Person's Email", type: "email", required: true },
  productType: { id: "982417000020925143", label: "Product Type", type: "dropdown", options: ["AED", "Battery ", "pads ", "Training ", "AED( Battery + Pads)", " AED Cabinet", " AED Accessories", " Trauma Kit", " First Aid Training", " CPR Training", " AED Maintenance", " 5SU ", "SAFETY Supplies", " Ambulance Service", " Training Products", " Fire Blanket", " Evacuation", "Other "] },
} as const;
export type PiFieldKey = keyof typeof PI_FIELDS;
export type PiFields = Record<PiFieldKey, string>;
export const FINANCE_KEYS = ["financeName", "financePhone", "financeEmail"] as const;
/** The PI's finance fields from a finance person (and back). */
export const financeFields = (f: { name: string; phone: string; email: string } | null | undefined) => ({ financeName: f?.name ?? "", financePhone: f?.phone ?? "", financeEmail: f?.email ?? "" });
export const financeOfFields = (f: Partial<PiFields>) => ({ name: (f.financeName ?? "").trim(), phone: (f.financePhone ?? "").trim(), email: (f.financeEmail ?? "").trim().toLowerCase() });

/** Zoho's dropdown values carry stray spaces ("Sumit Shah ", " None"); compared trimmed. */
export const sameOption = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type PiLine = { lineItemId?: string; itemId: string; name: string; description: string; qty: number; rate: number; taxId?: string; training: boolean };
export type PiDraft = {
  salesorderId: string;
  number: string;
  status: string;
  reference: string;
  date: string;
  shipmentDate: string;
  paymentTerms: string;
  salesperson: string;
  customer: string;
  /** Zoho's customer id (for their finance person). */
  customerId?: string;
  fields: PiFields;
  lines: PiLine[];
  notes: string;
  total: number;
};

/** The training line in the Notes: "Training: Fri, 4 Dec 2026, 10:00 am + Sat, 5 Dec 2026 · The Grand, Ballroom 2 · 36 people". */
export const trainingNote = (p: Pick<Proposal, "dates" | "location" | "headcount" | "tentative">) =>
  `Training: ${p.dates.map(fmtProposalDate).join(" + ")}${p.tentative ? " (tentative)" : ""} · ${p.location} · ${p.headcount} people`;

/**
 * The draft's starting values on Accept: today's dates, PO "Verbal" (the team's usual), Product Type Training, Business
 * Type Services ("training is a service") and Lead Source Direct (owner, 13 Nov), the proposal's first day as Training
 * Date, and the training lines at the coordinator's headcount (owner: "it should take whatever value they put; if they
 * didn't, keep ours").
 */
export function acceptDefaults(p: Proposal | null, today: string, finance?: { name: string; phone: string; email: string } | null): { fields: PiFields; trainingQty: number | null; note: string } {
  return {
    fields: { poDate: today, trainer: "None", poNumber: "Verbal", trainingDate: p?.dates[0]?.date ?? "", leadSource: "Direct", businessType: "Services", productType: "Training", ...financeFields(finance) },
    trainingQty: p?.headcount && p.headcount > 0 ? p.headcount : null,
    note: p ? trainingNote(p) : "",
  };
}

/**
 * A PI made from a PO (Logistics: no training date). Zoho refuses a PI whose Product Type is Training without a Training
 * Date (live test, 4 Dec: "Product Type: Please Enter Training Date"), so it takes the quote's own Product Type (else
 * Other), Business Type from its lines (Products / Services / Both), and no "Verbal" PO number (the PO's is set after).
 */
export function poPiFields(fields: PiFields, quoteProductType: string, trainingLines: number, lines: number): PiFields {
  const pt = PI_FIELDS.productType.options.find((o) => sameOption(o, quoteProductType));
  const businessType = trainingLines === 0 ? "Products" : trainingLines >= lines ? "Services" : "Both";
  return { ...fields, poNumber: "", trainingDate: "", productType: (pt ?? "Other").trim(), businessType };
}

/**
 * Trainers before Mark confirmed (owner, 13 Nov: "how can I even make a training PI confirm when the trainers aren't
 * selected"): at least one, as picked or typed (our trainers, external names), no repeats.
 */
export function readTrainers(raw: unknown): string[] | { error: string } {
  const names = (Array.isArray(raw) ? raw : []).map((t) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean);
  const list = names.filter((t, i) => names.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i); // the first spelling stays
  if (!list.length) return { error: "Pick the trainers first" };
  if (list.length > 6) return { error: "At most 6 trainers" };
  return list;
}

/**
 * Zoho's Trainer Name for these trainers (owner, 16 Nov): the first picked who is one of ours (in any position: a name in
 * Zoho's Trainer Name list, matched by first name), as Zoho spells it; nobody of ours → "Other". Our dashboard and the
 * Training board keep the real names.
 */
export function zohoTrainer(trainers: string[]): string {
  const opts = PI_FIELDS.trainer.options;
  const first = (s: string) => s.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const ours = (t: string) => { const f = first(t); return f && f !== "none" && f !== "other" ? opts.find((o) => first(o) === f) : undefined; };
  for (const t of trainers) { const o = ours(t); if (o) return o; }
  return opts.find((o) => sameOption(o, "Other"))!;
}

/*
 * The Performa's Trainer Name and the Trainers picker follow each other (owner, 14 Nov: "it should automatically select the
 * trainer … if I select the corresponding trainer in the PI").
 */
const firstName = (s: string) => s.trim().split(/\s+/)[0]?.toLowerCase() ?? "";

/** The picker's name for a Trainer Name option: our trainer's spelling when the first name matches, else Zoho's; null for None / Other / empty. */
export function trainerFromZoho(option: string, ours: string[]): string | null {
  const f = firstName(option ?? "");
  if (!f || f === "none" || f === "other") return null;
  return ours.find((t) => firstName(t) === f) ?? option.replace(/\s+/g, " ").trim();
}

/** Dropdown → picker: the chosen trainer goes first, replacing the one the previous choice had put first; None / Other change nothing. */
export function pickedForZohoTrainer(picked: string[], prevOption: string, nextOption: string, ours: string[]): string[] {
  const next = trainerFromZoho(nextOption, ours);
  if (!next) return picked;
  const prev = trainerFromZoho(prevOption, ours);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const rest = picked.filter((t, i) => !same(t, next) && !(i === 0 && prev && same(t, prev)));
  return [next, ...rest];
}

/** Picker → dropdown: Zoho's Trainer Name for what's picked; nobody picked → None. */
export function zohoTrainerFor(picked: string[]): string {
  return picked.length ? zohoTrainer(picked) : PI_FIELDS.trainer.options.find((o) => sameOption(o, "None"))!;
}

/**
 * What Mark confirmed still needs (owner, 16 Nov: "it should guide you"), in the order they sit on the page: the sales
 * order date and Purchase Order Date (Zoho requires them), the trainers; with the email, who it goes to, its subject and
 * message.
 */
export type PiNeed = "date" | "poDate" | "finance" | "trainers" | "to" | "subject" | "text";
export const PI_NEED_LABEL: Record<PiNeed, string> = { date: "Sales order date", poDate: "Purchase Order Date", finance: "Finance person", trainers: "Trainers", to: "To", subject: "Subject", text: "Message" };
export function piMissing(d: { date: string; fields: Partial<PiFields> }, trainers: string[], email?: { to: string[]; subject: string; text: string } | null): PiNeed[] {
  const out: PiNeed[] = [];
  if (!d.date) out.push("date");
  if (!(d.fields.poDate ?? "").trim()) out.push("poDate");
  if (FINANCE_KEYS.some((k) => !(d.fields[k] ?? "").trim())) out.push("finance");
  if (!trainers.length) out.push("trainers");
  if (email) {
    if (!email.to.length) out.push("to");
    if (!email.subject.trim()) out.push("subject");
    if (!email.text.trim()) out.push("text");
  }
  return out;
}

/** A full edit of the draft as Zoho has it (Save to Zoho's shape), to change one field before confirming. */
export const editOf = (d: PiDraft, fields: Partial<PiFields> = {}) => ({
  fields: { ...d.fields, ...fields }, notes: d.notes, shipmentDate: d.shipmentDate, date: d.date,
  lines: d.lines.map((l) => ({ lineItemId: l.lineItemId, description: l.description, qty: l.qty, rate: l.rate })),
});

/** Zoho's sales order status as the team sees it in Zoho: "open" is shown there as Confirmed. */
export const piStatusLabel = (s: string) => (s === "draft" ? "Draft" : s === "open" ? "Confirmed" : s ? s[0].toUpperCase() + s.slice(1).replace(/_/g, " ") : "");

/** The email fields from the Performa box, checked: who it goes to, the subject, the message. */
export function readPiEmailFields(b: { to?: unknown; cc?: unknown; subject?: unknown; text?: unknown }): { to: string[]; cc: string[]; subject: string; text: string } | { error: string } {
  const mails = (v: unknown) => String(v ?? "").split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const to = mails(b.to), cc = mails(b.cc).filter((m) => !to.includes(m));
  const subject = String(b.subject ?? "").trim().slice(0, 300), text = String(b.text ?? "").slice(0, 20000);
  const bad = [...to, ...cc].find((m) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m));
  if (!to.length) return { error: "Add who it goes to" };
  if (bad) return { error: `${bad} doesn't look like an email` };
  if (!subject || !text.trim()) return { error: "Type the subject and the message" };
  return { to, cc, subject, text };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Our side's edit of the draft, checked. */
export function readPiEdit(raw: unknown): { fields: PiFields; lines: { lineItemId: string; description: string; qty: number; rate: number }[]; notes: string; shipmentDate: string; date: string } | { error: string } {
  const r = (raw ?? {}) as { fields?: Record<string, unknown>; lines?: unknown; notes?: unknown; shipmentDate?: unknown; date?: unknown };
  const f = r.fields ?? {};
  const fields = {} as PiFields;
  for (const [key, def] of Object.entries(PI_FIELDS) as [PiFieldKey, (typeof PI_FIELDS)[PiFieldKey]][]) {
    const v = String(f[key] ?? "").trim().slice(0, 100);
    if (def.type === "date" && v && !DATE.test(v)) return { error: `${def.label}: pick a date` };
    if ("required" in def && def.required && !v) return { error: `${def.label} is required in Zoho` };
    if (def.type === "dropdown" && v && !def.options.some((o) => sameOption(o, v))) return { error: `${def.label}: pick one from the list` };
    if (def.type === "phone" && v && !/^\+?[\d\s()-]{6,20}$/.test(v)) return { error: `${def.label} doesn't look right` };
    if (def.type === "email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { error: `${def.label} doesn't look right` };
    fields[key] = v;
  }
  const lines: { lineItemId: string; description: string; qty: number; rate: number }[] = [];
  for (const l of Array.isArray(r.lines) ? (r.lines as Record<string, unknown>[]) : []) {
    const qty = Number(l.qty), rate = Number(l.rate);
    if (!/^\d+$/.test(String(l.lineItemId ?? ""))) return { error: "A line isn't on this Performa any more. Reopen it." };
    if (!(qty > 0) || qty > 100000) return { error: "Each quantity should be more than 0" };
    if (!(rate >= 0) || rate > 1e9) return { error: "A rate doesn't look right" };
    lines.push({ lineItemId: String(l.lineItemId), description: String(l.description ?? "").slice(0, 2000), qty, rate });
  }
  if (!lines.length) return { error: "The Performa needs its lines" };
  const shipmentDate = String(r.shipmentDate ?? "").trim(), date = String(r.date ?? "").trim();
  if (shipmentDate && !DATE.test(shipmentDate)) return { error: "Expected shipment date: pick a date" };
  if (!DATE.test(date)) return { error: "Sales order date: pick a date" };
  return { fields, lines, notes: String(r.notes ?? "").slice(0, 2000), shipmentDate, date };
}

/** Zoho's custom_fields for these values (a dropdown as Zoho spells it, stray spaces and all; empty ones left out). */
export function zohoCustomFields(fields: Partial<PiFields>): { customfield_id: string; value: string }[] {
  const out: { customfield_id: string; value: string }[] = [];
  for (const [key, v] of Object.entries(fields) as [PiFieldKey, string][]) {
    const def = PI_FIELDS[key];
    if (!def || !v) continue;
    out.push({ customfield_id: def.id, value: def.type === "dropdown" ? def.options.find((o) => sameOption(o, v)) ?? v : v });
  }
  return out;
}

/** Our fields from a Zoho sales order's custom_fields (matched by field id). */
export function fieldsFromZoho(custom: { customfield_id?: unknown; value?: unknown }[] | undefined): PiFields {
  const byId = new Map((custom ?? []).map((c) => [String(c.customfield_id ?? ""), String(c.value ?? "").trim()]));
  const out = {} as PiFields;
  for (const [key, def] of Object.entries(PI_FIELDS) as [PiFieldKey, (typeof PI_FIELDS)[PiFieldKey]][]) {
    const v = byId.get(def.id) ?? "";
    out[key] = def.type === "dropdown" ? (def.options.find((o) => sameOption(o, v)) ?? v) : v;
  }
  return out;
}

/* ---------------- The Performa email (Templates → Performa emails: a training's, and a PO's from Logistics) ---------------- */

export const PI_VARS = ["hi", "number", "quote", "po", "training", "dates", "location", "people", "total", "sign"] as const;
export type PiTemplate = { id: "training" | "po"; label: string; subject: string; body: string; note: string };
export const PI_TEMPLATES: PiTemplate[] = [{
  id: "training", label: "Performa for a training", subject: "Performa Invoice {number} · {training}",
  body: "{hi}\n\nThank you for confirming your training with us. Please find attached our Performa Invoice {number} (for quotation {quote}).\n\n[Training: {training}\n][On: {dates}\n][At: {location}\n][People: {people}\n]\nKindly arrange the payment as per the terms on the Performa, and share the payment details with us so we can lock in the date.\n\n{sign}",
  note: "Sent from the Trainings page with the Performa's PDF, to the training coordinator. The training's date, place and headcount fill in from what they proposed.",
}, {
  // 5 Dec, Jasmeet: from a PO that came by email, make the PI and send it from the Logistics page.
  id: "po", label: "Performa for a purchase order", subject: "Performa Invoice {number}[ against your PO {po}]",
  body: "{hi}\n\nThank you for your purchase order[ {po}]. Please find attached our Performa Invoice {number} for the same[, which comes to {total}].\n\nKindly arrange the payment as per the terms on the Performa and share the payment details with us. We'll go ahead with the order as soon as it's received.\n\n{sign}",
  note: "Sent from Logistics → Orders with the Performa's PDF, to whoever sent the PO (you can change who before sending).",
}];

export type PiEmailVars = { name: string; number: string; quote: string; po?: string; training: string; dates: string; location: string; people: string; total: string; sign: string };

/** The Performa email's subject and HTML, from the template's wording. */
export function piEmail(t: { subject: string; body: string }, v: PiEmailVars): { subject: string; text: string } {
  const vars: Record<string, string> = { ...v, hi: v.name ? `Dear ${v.name.split(" ")[0]},` : "Hello," };
  return { subject: renderTemplate(t.subject, vars), text: renderTemplate(t.body, vars) };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Plain text → the email's HTML (paragraphs, line breaks). */
export const textToHtml = (s: string) => `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1f2937;line-height:1.55">${s.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 1em">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}</div>`;

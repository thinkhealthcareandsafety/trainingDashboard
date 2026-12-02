import { z } from "zod";

/*
 * What Claude reads off a PO (lib/poRead.ts), and how it's used: the customer by GST number, the PO's lines and prices,
 * the payment terms, and the checks against Zoho (owner, 2 Dec). Pure and client-safe.
 */

export const PO_READ_SCHEMA = z.object({
  poNumber: z.string(),
  poDate: z.string(),
  buyer: z.object({ name: z.string(), gstin: z.string(), address: z.string() }),
  lines: z.array(z.object({ description: z.string(), qty: z.number().nullable(), unit: z.string(), rate: z.number().nullable(), amount: z.number().nullable() })),
  total: z.number().nullable(),
  paymentTerms: z.string(),
  paymentDays: z.number().nullable(),
  remarks: z.string(),
});
export type PoRead = z.infer<typeof PO_READ_SCHEMA>;

/**
 * The PO's full reading on our order: waiting for Claude, done (with what was read, and `by` whom: Claude, or the free
 * pattern reading of its text), or failed. `error`: why Claude couldn't (the pattern reading stands in).
 */
export type PoAi = { state: "due" | "done" | "failed"; by?: "claude" | "patterns"; at?: string; error?: string; read?: PoRead };

/** A GSTIN tidied for comparing: upper case, no spaces; "" unless it has the 15-character shape. */
export function cleanGstin(raw: unknown): string {
  const g = String(raw ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  return /^\d{2}[A-Z0-9]{10}[0-9A-Z]Z[0-9A-Z]$/.test(g) || /^\d{2}[A-Z0-9]{13}$/.test(g) ? g : "";
}

/** The Zoho customer whose GSTIN is the PO's (only one with it). */
export function customerByGstin<T extends { id: string; gst?: string }>(gstin: string, customers: T[]): T | null {
  const g = cleanGstin(gstin);
  if (!g) return null;
  const hits = customers.filter((c) => cleanGstin(c.gst) === g);
  return hits.length === 1 ? hits[0] : null;
}

/** "45 days" / "100% advance" → Zoho's payment terms days (advance = 0); null when the PO gives none. */
export function paymentDaysOf(read: Pick<PoRead, "paymentDays" | "paymentTerms">): number | null {
  if (read.paymentDays !== null && Number.isFinite(read.paymentDays) && read.paymentDays >= 0 && read.paymentDays <= 365) return Math.round(read.paymentDays);
  const t = read.paymentTerms.toLowerCase();
  if (/\badvance\b|\bagainst\s+(pi|proforma)\b/.test(t)) return 0;
  const m = t.match(/(\d{1,3})\s*days?/);
  return m ? Number(m[1]) : null;
}

/** What doesn't match Zoho: the GSTIN against the customer's, each PO price against the picked quotation's. */
export type PoCheck = { gst?: { po: string; zoho: string } ; prices: { text: string; po: number; quote: number }[] };
export function poChecks(
  po: { gstin: string; lines: { text: string; itemId?: string; rate: number | null }[] },
  customerGst: string | undefined,
  quoteLines: { itemId: string; rate?: number }[] | null,
): PoCheck {
  const out: PoCheck = { prices: [] };
  const a = cleanGstin(po.gstin), b = cleanGstin(customerGst);
  if (a && b && a !== b) out.gst = { po: a, zoho: b };
  if (quoteLines) {
    for (const l of po.lines) {
      const q = l.itemId ? quoteLines.find((x) => x.itemId === l.itemId && typeof x.rate === "number") : undefined;
      if (q && l.rate !== null && Math.abs(l.rate - (q.rate as number)) > 0.5) out.prices.push({ text: l.text, po: l.rate, quote: q.rate as number });
    }
  }
  return out;
}

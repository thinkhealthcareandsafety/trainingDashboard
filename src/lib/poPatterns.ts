import { poDateOf, poLines } from "./poIntake";
import { type PoRead, cleanGstin, paymentDaysOf } from "./poReadRules";

/*
 * The free full reading of a PO (owner, 2 Dec: "improve our program that scans the documents" instead of paying for
 * Claude): from the PO's text (or a scan's words) by patterns: the buyer's GST number, the payment terms wherever they're
 * written (terms, notes, remarks), the grand total, the date and the item lines with prices. Gives the same shape as
 * Claude's reading, so the order's "From the PO", the customer by GST number, the checks and the PI use either.
 * Measured on 88 stored POs (2 Dec): a GST number is in the text of 86, payment wording in 71. Pure.
 */

const GSTIN = /\b\d{2}\s?[A-Z]{5}\s?\d{4}\s?[A-Z]\s?[0-9A-Z]\s?Z\s?[0-9A-Z]\b/g;

/** Every GST number in the text, in order, once each. */
export function gstinsIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.toUpperCase().matchAll(GSTIN)) { const g = cleanGstin(m[0]); if (g && !out.includes(g)) out.push(g); }
  return out;
}

/**
 * Our own GST numbers: the ones printed on at least half of all POs (we're the supplier on every one; ours was on 63 of
 * 88 on 2 Dec, while even a frequent customer is on far fewer), so they're never taken for the buyer's. Worked out from
 * the stored PO texts, not written in the code.
 */
export function oursFrom(texts: string[], share = 0.5, atLeast = 5): string[] {
  const count = new Map<string, number>();
  for (const t of texts) for (const g of gstinsIn(t)) count.set(g, (count.get(g) ?? 0) + 1);
  const need = Math.max(atLeast, Math.ceil(texts.length * share));
  return [...count].filter(([, n]) => n >= need).map(([g]) => g);
}

/** The buyer's GST number: the first one that isn't ours (a customer's GST number on the PO wins when known). */
export function buyerGstin(text: string, ours: string[], known: string[] = []): string {
  const all = gstinsIn(text).filter((g) => !ours.includes(g));
  return all.find((g) => known.includes(g)) ?? all[0] ?? "";
}

// Only lines about paying: "within 14 days of being notified" or "acknowledge within 2 days of receipt of our PO" aren't.
const PAY = /(payment\s*(terms?|conditions?|schedule|mode)?\s*[:\-–]|terms\s+of\s+payment|payment\s+terms|payment\s+(shall|will|would|to)\s+be|payment\s+within|credit\s*(period|days|terms?)|\d+\s*%\s*(advance|against|after|on|before)|\badvance\s+(payment|against|with)|\b(100|full)\s*%?\s*advance|\d+\s*days?\s*(credit|from|after|of)\s*(the\s*)?(date\s+of\s+)?(invoice|bill|delivery|supply|submission|receipt\s+of\s+(the\s+)?(goods|material|materials|invoice|bill))|\bnet\s*\d+\s*days?)/i;
const SPECIFIC = /\d|advance|immediate|against\s+(delivery|pi|proforma|invoice)/i;
const PAYISH = /pay|advance|credit|\bnet\s*\d/i;
const NUMBERING = /^\s*(\(?[0-9ivx]{1,4}[.)\]:]|[•·\-*])\s*/i;

/**
 * The payment terms in the PO's own words: each line that talks about payment (with the next line when the sentence
 * runs on), the specific ones first (days, percentages, "advance"), at most two, joined with " · ".
 */
export function paymentTermsOf(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const found: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!PAY.test(lines[i])) continue;
    let s = lines[i].replace(NUMBERING, "");
    const next = lines[i + 1];
    if (next && !/[.;]$/.test(s) && next.length < 140 && !NUMBERING.test(next) && !PAY.test(next)) s = `${s} ${next}`;
    s = s.slice(0, 220).trim();
    if (s.length >= 8 && !found.some((f) => f.toLowerCase() === s.toLowerCase())) found.push(s);
  }
  const ranked = [...found.filter((f) => SPECIFIC.test(f)), ...found.filter((f) => !SPECIFIC.test(f))];
  // A second phrase only when it's specific about paying too (else it's usually a general clause).
  // …and not the same terms again ("Net 60 Days" on the first line and in the header).
  const key = (f: string) => (f.toLowerCase().match(/net\s*\d+|\d+\s*%?\s*(advance|days?)|advance/)?.[0] ?? f.toLowerCase()).replace(/\s+/g, "");
  const pick = ranked.slice(0, 1).concat(ranked.slice(1).filter((f) => SPECIFIC.test(f) && PAYISH.test(f) && (!ranked[0] || key(f) !== key(ranked[0]))).slice(0, 1));
  return pick.join(" · ").slice(0, 400);
}

const n2 = (s: string) => Number(s.replace(/[,\s]/g, ""));
/**
 * The PO's grand total: the figure after "grand total", "total PO / order amount / value", "PO value", "net payable" or
 * "amount payable" or "final amount" (the last such), else the largest figure on a line starting "Total" or with "Total :".
 */
export function totalOf(text: string): number | null {
  const LABEL = /(grand\s*total|final\s*amount|total\s*(po|order|purchase\s*order)?\s*(amount|value)|(po|order)\s*(value|amount)|net\s*(payable|amount)|amount\s*payable|total\s*\(?(inr|rs\.?|₹)\)?|total\s*(incl|including)[^\n\d]{0,20})[^\d\n]{0,30}(\d[\d,]*(?:\.\d{1,2})?)/gi;
  const ok = (v: number) => Number.isFinite(v) && v > 0;
  const labelled = [...text.matchAll(LABEL)].map((m) => n2(m[m.length - 1])).filter(ok);
  if (labelled.length) return labelled[labelled.length - 1];
  const totals = text.split(/\r?\n/).filter((l) => /^\s*total\b|(?<!sub\s?)\btotal\s*:/i.test(l)).flatMap((l) => [...l.matchAll(/\d[\d,]*\.\d{2}\b|\d{1,3}(?:,\d{2,3})+\b/g)].map((m) => n2(m[0]))).filter(ok);
  return totals.length ? Math.max(...totals) : null;
}

/** The whole reading from the text, in Claude's shape (buyer name, address and remarks are left to Claude). */
export function patternRead(text: string, ours: string[], knownGst: string[] = []): PoRead {
  const paymentTerms = paymentTermsOf(text);
  return {
    poNumber: "",
    poDate: poDateOf(text) ?? "",
    buyer: { name: "", gstin: buyerGstin(text, ours, knownGst), address: "" },
    lines: poLines(text).map((l) => ({ description: l.text, qty: l.qty, unit: l.unit ?? "", rate: l.rate, amount: l.qty !== null && l.rate !== null ? l.qty * l.rate : null })),
    total: totalOf(text),
    paymentTerms,
    paymentDays: paymentDaysOf({ paymentDays: null, paymentTerms }),
    remarks: "",
  };
}

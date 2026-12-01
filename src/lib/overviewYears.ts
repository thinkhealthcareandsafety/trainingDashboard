import { day, money } from "./analytics/build";
import { type PersonKey, personKey } from "./overviewMath";

/*
 * Year by year and month by month, back to 2021 (owner, 1 Dec: "a yearly wise table, 2021 … 2026: quotations, invoiced,
 * conversion rate", and "monthly wise 2 year comparisons, between my own selected years"). Financial years (April–March),
 * like the rest of the Overview. From the Zoho Analytics copy, which holds every invoice since July 2021 but quotations
 * only since April 2024 (when quoting moved into Zoho Books) — before that, quotations are unknown, not zero. Values
 * before GST (the copy's sub-totals). Sent = a quotation that isn't a draft; invoiced = an invoice not draft or void.
 */

type Raw = Record<string, string>;
export type YearRow = { fy: number; label: string; quoted: number | null; invoiced: number; quotes: number | null; invoices: number; conversion: number | null };
/** Twelve months, April first, per year: [quoted, invoiced]; quoted null before quotations were in Zoho. */
export type MonthCells = { quoted: number | null; invoiced: number }[];
export type YearsData = { years: YearRow[]; months: Record<number, MonthCells>; quotesFrom: string | null };

export const FIRST_FY = 2021;
export const fyLabel = (fy: number) => `${fy}-${String(fy + 1).slice(2)}`;
const fyOf = (ymd: string) => { const y = Number(ymd.slice(0, 4)), m = Number(ymd.slice(5, 7)); return m >= 4 ? y : y - 1; };
/** April = 0 … March = 11. */
const slotOf = (ymd: string) => (Number(ymd.slice(5, 7)) + 8) % 12;

export function yearsData(t: { quotes?: Raw[]; invoices?: Raw[]; salespersons?: Raw[] }, who: PersonKey, today: string): YearsData {
  const names = new Map((t.salespersons ?? []).map((s) => [s["Salesperson ID"], s["Name"] ?? ""]));
  const mine = (r: Raw) => who === "all" || personKey(names.get(r["Salesperson ID"]) ?? "") === who;
  const lastFy = fyOf(today);
  const fys = Array.from({ length: Math.max(0, lastFy - FIRST_FY + 1) }, (_, k) => FIRST_FY + k);
  const months: Record<number, MonthCells> = Object.fromEntries(fys.map((fy) => [fy, Array.from({ length: 12 }, () => ({ quoted: null as number | null, invoiced: 0 }))]));
  const count = Object.fromEntries(fys.map((fy) => [fy, { quotes: 0, invoices: 0 }]));
  // The first quotation in the copy (company-wide): months from then on count quotations, even at ₹0.
  let quotesFrom: string | null = null;
  for (const r of t.quotes ?? []) { const d = day(r["Quote Date"]); if (d && (!quotesFrom || d < quotesFrom)) quotesFrom = d; }
  if (quotesFrom) for (const fy of fys) for (let s = 0; s < 12; s++) {
    const monthStart = `${s < 9 ? fy : fy + 1}-${String(((s + 3) % 12) + 1).padStart(2, "0")}`;
    if (monthStart >= quotesFrom.slice(0, 7)) months[fy][s].quoted = 0;
  }
  for (const r of t.quotes ?? []) {
    const d = day(r["Quote Date"]);
    if (!d || d > today || /^draft$/i.test(r["Status"] ?? "") || !mine(r)) continue;
    const cell = months[fyOf(d)]?.[slotOf(d)];
    if (!cell) continue;
    cell.quoted = (cell.quoted ?? 0) + (money(r["Sub Total (BCY)"]) ?? 0);
    count[fyOf(d)].quotes++;
  }
  for (const r of t.invoices ?? []) {
    const d = day(r["Invoice Date"]);
    if (!d || d > today || /^(draft|void)$/i.test(r["Invoice Status"] ?? "") || !mine(r)) continue;
    const cell = months[fyOf(d)]?.[slotOf(d)];
    if (!cell) continue;
    cell.invoiced += money(r["Sub Total (BCY)"]) ?? 0;
    count[fyOf(d)].invoices++;
  }
  const years = fys.map((fy): YearRow => {
    const m = months[fy];
    const known = m.some((c) => c.quoted !== null);
    const quoted = known ? m.reduce((n, c) => n + (c.quoted ?? 0), 0) : null;
    const invoiced = m.reduce((n, c) => n + c.invoiced, 0);
    // A year only partly in the quotations' time (FY 24-25 began 1 April, quoting in Zoho on the 19th) still counts.
    return { fy, label: fyLabel(fy), quoted, invoiced, quotes: known ? count[fy].quotes : null, invoices: count[fy].invoices, conversion: quoted ? Math.round((invoiced / quoted) * 100) : null };
  });
  return { years, months, quotesFrom };
}

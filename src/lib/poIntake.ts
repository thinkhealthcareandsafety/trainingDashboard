import { words } from "./boq";

/*
 * Logistics Follow-ups (owner, 30 Nov): purchase orders that come to po@thinkhealth.in, mostly as PDFs. Pure rules: the
 * items read off a PO's text, the customer it's from, which of their quotations it answers, and the story it goes
 * through until the goods are delivered. The server side is poIntakeServer.ts.
 *
 *  - Items: the PO's table (from the row naming Description / Item and Qty down to its Sub Total), one line per row
 *    (rows start with their serial number); qty and rate are the two numbers whose product is the row's amount. PDFs are
 *    often scans read from their picture, so this is a first guess the user corrects on the page.
 *  - Quotations: one of ours answers a PO when its items are the PO's (matched items, or their names on the PO).
 */

export type PoLine = {
  /** Kept per line so a pick survives the PO being read again. */
  id: string;
  text: string;
  qty: number | null;
  unit?: string;
  rate: number | null;
  itemId?: string;
  /** 0–1 how close the matched item's name is; 1 = picked by someone. */
  score?: number;
  picked?: boolean;
};

const n2 = (s: string) => Number(s.replace(/,/g, ""));
const NUM = /(?<![\w.])\(?(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)\)?(?![\w])/g;
const UNIT = /\b(nos?|numbers?|pcs|pieces?|pc|units?|sets?|ea|each|kgs?|ltrs?|litres?|boxes|box|pairs?|rolls?|mtrs?|meters?|packs?|pkts?|bottles?)\b\.?/i;
const HEAD_ITEM = /\b(description|particulars?|item\s*(name|code|description)?|material|product|goods|services?)\b/i;
const HEAD_QTY = /\b(qty|qnty|quantity|quan\.?)\b/i;
const END = /^(sub\s*-?\s*total|total\b|grand\s*total|amount\s*(chargeable\s*)?in\s*words|rupees|terms|taxable\s*(value|amount)|net\s*(amount|value|total)|total\s*amount|in\s*words|authori[sz]ed|remarks|note\b|notes\b)/i;
const ROW_START = /^(\d{1,3})(?:[.)]|\s)+(?=\S)/;
const TAX_WORD = /\b(c?gst|sgst|igst|utgst|cess|tax(es)?|hsn|sac|@)\b/i;

/** The numbers on a piece of text, in order (commas taken out, "5%" left out). */
function numbersOf(s: string): { v: number; raw: string; pos: number }[] {
  const out: { v: number; raw: string; pos: number }[] = [];
  for (const m of s.matchAll(NUM)) {
    const after = s.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 1);
    if (after === "%") continue;
    out.push({ v: n2(m[1]), raw: m[1], pos: m.index ?? 0 });
  }
  return out;
}

const GST_RATES = [0.05, 0.12, 0.18, 0.28];

/**
 * Qty × rate = amount among a row's numbers (in that order), allowing a discount up to 30 % and rounding. Some POs print
 * the amount with GST in it (2 × 89,000 at 5 % = 1,86,900): that counts too, after an exact product and before "1 × 500 =
 * 500" (which a row's tax figures can fake: "1,975.00 … 1,975.00").
 */
export function qtyRate(nums: number[]): { qty: number; rate: number; amount: number } | null {
  return qtyRateInOrder(nums) ?? anyOrder(nums);
}

/** Some layouts print the columns out of order ("6,000.00 5.00 … 1,200.00" = amount, qty, rate): only an exact product. */
function anyOrder(nums: number[]): { qty: number; rate: number; amount: number } | null {
  if (nums.length > 12) return null;
  for (let i = 0; i < nums.length; i++) for (let j = 0; j < nums.length; j++) for (let k = 0; k < nums.length; k++) {
    const q = nums[i], r = nums[j], a = nums[k];
    if (i === j || j === k || i === k || !Number.isInteger(q) || q < 2 || q > 1000 || r < 10 || q >= r) continue;
    if (Math.abs(q * r - a) <= 0.01) return { qty: q, rate: r, amount: a };
  }
  return null;
}

function qtyRateInOrder(nums: number[]): { qty: number; rate: number; amount: number } | null {
  let best: { qty: number; rate: number; amount: number; err: number } | null = null;
  for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) for (let k = j + 1; k < nums.length; k++) {
    const q = nums[i], r = nums[j], a = nums[k];
    if (!(q > 0 && q <= 100_000 && r > 0 && a > 0)) continue;
    if (!Number.isInteger(q * 1000) || r < 1 || a < 1) continue;
    const full = q * r;
    // Rounding: paise on the rate, or (both figures 10 and up) up to 1.2 %; not "1 × 242 = 243".
    const near = Math.abs(full - a) <= 0.5 + 0.005 * Math.min(q, r) || Math.min(q, r) >= 10;
    const err = near ? Math.abs(full - a) / a : 1;
    const disc = a < full && a >= full * 0.7;
    const taxErr = Math.min(...GST_RATES.map((t) => Math.abs(full * (1 + t) - a) / a));
    const taxed = err > 0.012 && taxErr <= 0.003 && q * r >= 10;
    if (err > 0.012 && !disc && !taxed) continue;
    const trivial = q === 1 && r === a;
    // An exact product, then one with GST in it, then "1 × 500 = 500", then a discounted one.
    const e = err <= 0.012 ? (trivial && nums.length > 3 ? 0.3 : err) : taxed ? 0.2 + taxErr : 0.5 + err;
    // "12500 1 12500": the small whole number is the qty (a rate under its qty only with paise, like 5000 masks at 6.85).
    const [qq, rr] = Number.isInteger(r) && r <= 1000 && q >= 10 * r && Number.isInteger(q) ? [r, q] : [q, r];
    if (!best || e < best.err || (e === best.err && qq < best.qty)) best = { qty: qq, rate: rr, amount: a, err: e };
  }
  return best ? { qty: best.qty, rate: best.rate, amount: best.amount } : null;
}

/** A row's words without its numbers, codes, units and tax labels: what the item is called. */
export function describe(s: string): string {
  return s
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, " ") // dates
    .replace(/\b\d{1,3}(?:\.\d+)?\s*%/g, " ")
    .replace(/\b(c?gst|sgst|igst|utgst)\s*@?\s*\d*%?/gi, " ")
    .replace(/(?<![A-Za-z])(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+\.\d+)(?![A-Za-z])/g, " ")
    .replace(/(?<![A-Za-z0-9-])\d{4,8}(?![A-Za-z0-9-])/g, (m) => (m.length >= 6 ? " " : m)) // HSN codes, item codes
    .replace(/\b(nos|pcs|ea|each|hsn|sac|uom|qty)\b\.?/gi, " ")
    .replace(/\b(Rs|INR)\b\.?|\s(line\s+)?edit$/gi, " ")
    .replace(/[|_=~*•]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-.,:;#)]+|[\s\-.,:;#(]+$/g, "")
    .trim();
}

/** An item name without the codes in front ("000", "Mat. no - 1800003991", "NOS90189094") and filler after. */
export function tidyName(s: string): string {
  let t = s.replace(/\b(?:basic\s*)?sub\s*-?\s*total\b.*$/i, " ").replace(/(?:\b\d{1,3}\s*)?\.\s*20\d{2}\b(?:\s+\d{1,5}\b)?/g, " ").replace(/\bmat(?:erial)?\.?\s*(?:no|code)\.?\s*[-:]?\s*\d+/gi, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 4; i++) t = t.replace(/^(?:\d+|[A-Z]{0,4}-?\d{4,}|[#/:\-–—|]+)\s+/i, "");
  t = t.replace(/(?:\s+(?:numbers?|nos?|pcs|each|\d{1,2}[-/][a-z]{3}[-/]?\d*|\d+|[/\][)(\-]+))+$/i, "");
  return t.split(" ").slice(0, 24).join(" ").trim();
}
const JUNK = /\bof\s*page\b|purchase\s*order\b|delivery\s*date|payment\s*due|page\s*\d+\s*of|^(s\.?\s*no|rate|price|quantity)\b/i;

export const lineId = (text: string, n: number) => `${n}:${words(text).slice(0, 6).join("-").slice(0, 60)}`;

/**
 * A PDF's words as some layouts come out: figures run together ("89,000.001" = 89,000.00 and row 1; "6,000.005.00";
 * "1,200.00HANDS"), "Rs11,800.00", the unit stuck to the name ("2 NOSPhilips"). Pulled apart so the numbers read.
 */
export function unglue(line: string): string {
  return line
    // Dates aren't figures: "28/09/2026", "2031-05-31", "21-Oct-2026", "Oct'26".
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)?\d{2}\b|\b(?:19|20)\d{2}[/.-]\d{1,2}[/.-]\d{1,2}\b|\b\d{1,2}[-/ ](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/ ,]+\d{2,4}\b/gi, " ")
    .replace(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\s*['’]\s*\d{2}\b/gi, "$1")
    .replace(/(\d\.\d{2})(?=[1-9]|0[.,]\d)/g, "$1 ")
    .replace(/(\d\.\d{2})(?=[A-Za-z])/g, "$1 ")
    .replace(/\b(Rs\.?|INR)(?=\d)/g, "$1 ")
    .replace(/(\d\s+)(NOS|PCS|NUMBERS?)(?=[A-Z])/g, "$1$2 ");
}

// A row's lines that aren't its name: dates, tax and charge breakdowns, a portal's buttons.
const NOT_NAME = /^(delivery\s*date|taxes?\s*:|disc\s*:|frt\b|in:\s|(line\s+)?edit$|alloc$|[\d\s/.:-]+$|(sku|serial\s*no|batch\s*no|lot\s*no|includes|note)\s*:)/i;
const NO_DIGITS = /^\D*$/;

/** A row's name: its lines up to the first that isn't (a tax breakdown, a date), stopping after the line with its figures. */
function rowName(g: string[]): string {
  const keep: string[] = [];
  for (const l of g) {
    if (keep.length && NOT_NAME.test(l)) break;
    if (TAX_WORD.test(l) && l.length <= 40) continue;
    keep.push(l);
    if (numbersOf(l).length >= 3 && describe(keep.join(" ")).split(" ").length >= 2) break;
  }
  return describe(keep.join(" "));
}

type Line = Omit<PoLine, "itemId" | "score" | "picked">;
const priced = (ls: Line[]) => ls.filter((l) => l.qty !== null && l.rate !== null).length;
// Not an item: the sign-off of an e-approved PO ("Date and Time: … Authorized Agent …").
const SIGN_OFF = /date\s+and\s+time|authori[sz]ed\s+(agent|signat)|approved\s+electronically|this\s+document\s+(was|is)/i;

/**
 * The PO's item lines, as well as the text allows: read by the table's row numbers and line by line, the one with more
 * priced items wins (a row's qty in front, "1 NOS …", looks like its row number). A PDF holding the PO twice (a copy
 * for each department) gives each item once.
 */
export function poLines(text: string): Line[] {
  const rows = text.split(/\r?\n/).map((l) => unglue(l.replace(/\s+/g, " ").trim())).filter(Boolean);
  // The table: from its header (item and qty words on the same line or the next three) to the first total.
  let start = -1;
  for (let i = 0; i < rows.length; i++) {
    if (!HEAD_ITEM.test(rows[i]) || rows[i].length >= 120) continue;
    const q = [0, 1, 2, 3].find((k) => rows[i + k] && rows[i + k].length < 120 && HEAD_QTY.test(rows[i + k]));
    if (q !== undefined) { start = i + q + 1; break; }
  }
  const numbered = start >= 0 ? numberedRows(rows, start) : [];
  const loose = looseRows(rows, start >= 0 ? start : 0);
  // Line by line also picks up stray figures (codes, sizes), so the numbered rows win unless clearly fewer are priced.
  const pick = numbered.length && (priced(numbered) * 1.5 >= priced(loose) || !priced(loose)) ? numbered : loose;
  const seen = new Set<string>();
  const out: Line[] = [];
  for (const l of pick) {
    const key = `${l.text.toLowerCase()}|${l.qty}|${l.rate}`;
    if (seen.has(key) || SIGN_OFF.test(l.text)) continue;
    seen.add(key);
    out.push({ ...l, id: lineId(l.text, out.length + 1) });
  }
  return out;
}

/** Rows by serial number: "1 First Aid Kit …" up to "2 …" (or SAP's 10, 20, 30), down to the table's first total. */
function numberedRows(rows: string[], start: number): Line[] {
  // A word-only total ("Total Amount (INR)") ends it only once a figure has been seen (else it's the header).
  let end = rows.length, seen = false, priceSeen = false;
  for (let i = start; i < rows.length; i++) {
    // "Note: …" under a row whose price hasn't come yet is part of that row.
    if (ROW_START.test(rows[i])) priceSeen = false;
    if (END.test(rows[i]) && (seen || !NO_DIGITS.test(rows[i])) && !(/^(note|remarks)/i.test(rows[i]) && !priceSeen)) { end = i; break; }
    if (/,\d{3}|\d\.\d\d/.test(rows[i])) priceSeen = true;
    if (/\d{3}/.test(rows[i])) seen = true;
  }
  const groups: string[][] = [];
  let expect = 1, step = 1;
  for (const r of rows.slice(start, end)) {
    const m = r.match(ROW_START);
    if (m && !groups.length && Number(m[1]) === 10) { expect = 10; step = 10; }
    if (m && Number(m[1]) === expect) { groups.push([r.slice(m[0].length)]); expect += step; continue; }
    if (groups.length) groups[groups.length - 1].push(r);
  }
  const out: Line[] = [];
  for (const g of groups) {
    const joined = g.join(" ");
    // The figures from the row's first lines that multiply out (a long row can run on into the PO's scope of work).
    // First a line of its own with prices on it ("16 Each 98,525.00 15,76,400.00"), so codes and sizes ("14 X 14") above
    // it don't count.
    let qr: ReturnType<typeof qtyRate> = null;
    for (const l of g.slice(0, 30)) {
      if (numbersOf(l).filter((x) => /,|\.\d\d/.test(x.raw)).length < 2) continue;
      if ((qr = qtyRate(numbersOf(l).map((x) => x.v)))) break;
    }
    const nums: number[] = [];
    for (let k = 0; !qr && k < Math.min(g.length, 30); k++) {
      const more = numbersOf(g[k]).map((x) => x.v);
      if (!more.length) continue;
      nums.push(...more);
      qr = qtyRate(nums.slice(-40));
    }
    const name = tidyName(rowName(g));
    if (!name || !/[a-z]{3}/i.test(name) || JUNK.test(name) || (!qr && name.split(" ").length > 12)) continue;
    out.push({ id: "", text: name, qty: qr?.qty ?? smallQty(joined), unit: joined.match(UNIT)?.[1]?.toLowerCase(), rate: qr?.rate ?? null });
  }
  return out;
}

/**
 * Line by line: any line whose numbers multiply out (with the qty up to two lines above it, since the last row read:
 * "2 NOS Philips Heart Start …" / "Defibrillator" / "89,000.00 1 186,900.00"), named by the words since then.
 */
function looseRows(rows: string[], from: number): Line[] {
  const out: Line[] = [];
  const isTax = (l: string) => TAX_WORD.test(l) && !/[a-z]{4,}.*[a-z]{4,}/i.test(l.replace(TAX_WORD, ""));
  let last = from - 1;
  for (let i = from; i < rows.length; i++) {
    // A word-only "Total Net Value" right under a header is the table's header again on the next page.
    if (END.test(rows[i]) && out.length && !(NO_DIGITS.test(rows[i]) && rows.slice(Math.max(0, i - 3), i).some((l) => HEAD_QTY.test(l)))) break;
    if (isTax(rows[i]) || /^(sub\s*-?\s*total|total|grand)\b/i.test(rows[i])) continue;
    let qr = qtyRate(numbersOf(rows[i]).map((x) => x.v)), from2 = i;
    for (let k = 1; !qr && k <= 2 && i - k > last; k++) {
      if (isTax(rows[i - k]) || END.test(rows[i - k])) break;
      const nums = rows.slice(i - k, i + 1).flatMap((l) => numbersOf(l).map((x) => x.v));
      const hit = qtyRate(nums);
      // Only when the qty comes from the lines above (else it's this line's own figures, already tried).
      if (hit && numbersOf(rows[i]).every((x) => x.v !== hit.qty)) { qr = hit; from2 = i - k; }
    }
    if (!qr) continue;
    let name = describe(rows.slice(from2, i + 1).filter((l) => !isTax(l)).join(" "));
    if (!/[a-z]{3}.*[a-z]{3}/i.test(name) && i > 0 && i - 1 > last && !isTax(rows[i - 1])) name = describe(`${rows[i - 1]} ${name}`);
    name = tidyName(name);
    if (!/[a-z]{3}/i.test(name) || JUNK.test(name) || /^(sub\s*total|total|grand)/i.test(name) || name.split(" ").length > 16) continue;
    out.push({ id: "", text: name, qty: qr.qty, unit: rows.slice(from2, i + 1).join(" ").match(UNIT)?.[1]?.toLowerCase(), rate: qr.rate });
    last = i;
    if (out.length >= 40) break;
  }
  return out;
}

/** A row with no amount to go by: the number next to its unit ("NOS 1", "2 pcs"). */
function smallQty(s: string): number | null {
  const m = s.match(new RegExp(`(?:${UNIT.source})\\s*(\\d{1,5}(?:\\.\\d+)?)(?![\\d,])|(?<![\\d,.])(\\d{1,5}(?:\\.\\d+)?)\\s*(?:${UNIT.source})`, "i"));
  const v = m ? Number(m.slice(1).find((x) => x && /^\d/.test(x))) : NaN;
  return v > 0 ? v : null;
}

/** The PO's date: the date after "PO Date" / "Date", else the first date on it (YYYY-MM-DD). */
/** No PO number read from the words: the file's own number ("ThinkhHealth-26273445.pdf") when the PO carries it too. */
export function poFromFileName(fileName: string, text: string): string {
  const flat = text.replace(/\s+/g, "");
  const base = fileName.replace(/\.[a-z]+$/i, "").replace(/\s*\(\d+\)$/, "");
  // The whole name's numbered parts ("PO-00542", "4500349392") and, on their own, its digit runs ("ThinkhHealth-26273445" → 26273445).
  const nums = [...(base.match(/[A-Z0-9][A-Z0-9\-\/]{4,}/gi) ?? []), ...(base.match(/\d{5,}/g) ?? [])].filter((n) => /\d{4,}/.test(n) && !/^20\d{2}$/.test(n));
  return nums.sort((a, b) => b.length - a.length).find((n) => flat.includes(n.replace(/\s+/g, ""))) ?? "";
}

export function poDateOf(text: string): string | undefined {
  const t = text.replace(/\s+/g, " ");
  const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const D = "(\\d{1,2})[-/. ]([a-z]{3,9}|\\d{1,2})[-/., ]+(\\d{4}|\\d{2})";
  const read = (m: RegExpMatchArray | null) => {
    if (!m) return undefined;
    const d = Number(m[1]), mo = /\d/.test(m[2]) ? Number(m[2]) : MON.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
    let y = Number(m[3]); if (y < 100) y += 2000;
    if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 2020 && y <= 2100)) return undefined;
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  return read(t.match(new RegExp(`(?:p\\.?\\s?o\\.?|order)\\s*date\\s*[:\\-]?\\s*${D}`, "i"))) ?? read(t.match(new RegExp(`\\bdated?\\s*[:\\-]?\\s*${D}`, "i"))) ?? read(t.match(new RegExp(`(?<![\\d])${D}`, "i")));
}

/* ---------------- The customer ---------------- */

export type CustomerLite = { id: string; name: string; email?: string };
const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|live|rediffmail|icloud|proton|zoho|ymail|aol)\./i;
const OUR = /thinkhealth/i;
const CO_WORDS = new Set(["private", "pvt", "limited", "ltd", "llp", "india", "the", "co", "company", "corporation", "corp", "inc", "services", "service", "solutions", "solution", "technologies", "technology", "group", "and", "enterprises", "industries", "international", "systems", "infra", "projects", "hospital", "hospitals", "foundation", "trust"]);
const nameWords = (s: string) => words(s).filter((w) => !CO_WORDS.has(w) && w.length > 1);
/** Words every PO prints as labels (5 Dec test: a Zoho customer named "Buyer" was guessed from "Buyer:"): a name made
 * only of these is never found on a PO by its words. */
const PO_LABEL_WORDS = new Set(["buyer", "buyers", "bill", "billing", "ship", "shipping", "to", "from", "customer", "client", "consignee", "consignor", "supplier", "vendor", "seller", "purchaser", "party", "address", "delivery", "deliver", "invoice", "order", "purchase", "po", "details", "name", "contact", "total", "amount", "remarks", "terms", "payment", "date"]);

/** Who sent the PO: the customer with the sender's email, else the same company domain, else the name on the PO. */
/** Our own lines on a PO (we're its supplier): our name, address, GSTIN, people — never the customer. */
const OUR_WORDS = /think\s*h(?:ealth|ealh)\s*(?:care\s*(?:&|and)\s*safety|india)?|rainbow\s*plaza|rahatani|pimpri\s*chinchwad|27BAVPS9321N1Z\w?|[\w.]*@thinkhealth\.in|sumit\s*(?:a\.?\s*)?shah|9356080806|9823101908/gi;
/** The PO without our own words (we're its supplier): our name, address, GSTIN, emails, people — never the customer's. */
export const withoutUs = (text: string) => text.replace(OUR_WORDS, " ");

/**
 * Who sent the PO: the customer with the sender's email, else the same company domain, else the name on the PO. A PO
 * forwarded by one of us (from our own address) goes by the emails written on the PO instead.
 */
export function guessCustomer(from: string, text: string, customers: CustomerLite[]): { id: string; name: string; how: "email" | "domain" | "name" } | null {
  const theirs = withoutUs(text);
  const sender = (from.match(/[\w.+-]+@[\w.-]+\.\w+/)?.[0] ?? "").toLowerCase();
  const onPo = [...theirs.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0].toLowerCase().replace(/\.$/, ""));
  const emails = [...new Set([...(sender && !OUR.test(sender) ? [sender] : []), ...(!sender || OUR.test(sender) ? onPo : [])])].filter((e) => !OUR.test(e));
  for (const email of emails) {
    const exact = customers.find((c) => c.email?.toLowerCase() === email);
    if (exact) return { id: exact.id, name: exact.name, how: "email" };
  }
  // Forwarded by one of us: the company named on the PO is surer than a person who once wrote from that domain.
  const forwarded = !sender || OUR.test(sender);
  const named = forwarded ? bestByName(theirs, customers) : null;
  if (named) return { ...named, how: "name" };
  for (const email of emails) {
    if (FREE_MAIL.test(email)) continue;
    const domain = email.split("@")[1];
    const same = customers.filter((c) => c.email?.toLowerCase().endsWith(`@${domain}`));
    if (same.length === 1) return { id: same[0].id, name: same[0].name, how: "domain" };
    if (same.length > 1) {
      const best = bestByName(theirs, same);
      return best ? { ...best, how: "domain" } : { id: same[0].id, name: same[0].name, how: "domain" };
    }
  }
  const byName = bestByName(theirs, customers);
  return byName ? { ...byName, how: "name" } : null;
}

/** The customer whose distinctive name words are all on the PO (the longest name wins). */
function bestByName(text: string, customers: CustomerLite[]): { id: string; name: string } | null {
  const seq = words(withoutUs(text));
  const have = new Set(seq);
  const flat = ` ${seq.join(" ")} `;
  // Its words side by side, in order ("USHA ARMOUR PVT LTD"), beat words scattered over the page ("Total" … "Place of supply").
  let best: { id: string; name: string; n: number } | null = null;
  for (const c of customers) {
    const w = [...new Set(nameWords(c.name))];
    if (!w.length || (w.length === 1 && w[0].length < 5)) continue;
    if (c.name === c.name.toLowerCase()) continue; // "good quality", "business": not company names
    if (w.every((x) => PO_LABEL_WORDS.has(x))) continue; // "Buyer", "Bill To": labels on every PO, not a company
    if (!w.every((x) => have.has(x))) continue;
    // How many of its words, from the first, stand side by side on the PO ("Lalit Grand Palace" = 3).
    const all = nameWords(c.name);
    let run = 0;
    while (run < all.length && flat.includes(` ${all.slice(0, run + 1).join(" ")} `)) run++;
    const n = (run >= 2 || run === all.length ? run : 0) * 1000 + w.join("").length;
    if (!best || n > best.n) best = { id: c.id, name: c.name, n };
  }
  return best ? { id: best.id, name: best.name } : null;
}

/* ---------------- Which quotation it answers ---------------- */

export type QuoteForMatch = { id: string; number: string; date: string; status: string; total: number; lines: { itemId: string; name: string; qty: number; rate?: number }[] };
export type QuoteHit = QuoteForMatch & { match: number; found: number };

/** How much of a name is on the PO (its words, numbers weighing more). */
export function nameOnPo(name: string, poWords: Set<string>): number {
  const w = [...new Set(words(name))].slice(0, 12);
  if (!w.length) return 0;
  const wt = (x: string) => (/\d/.test(x) ? 1.5 : 1);
  const all = w.reduce((s, x) => s + wt(x), 0);
  return w.filter((x) => poWords.has(x)).reduce((s, x) => s + wt(x), 0) / all;
}

/**
 * The customer's quotations, the best match first: the share of the quote's lines that are on the PO (the same item
 * matched to a PO line, or its name on the PO), half weighted by how many of the PO's lines it covers. Newer first on a tie.
 */
export function rankQuotes(quotes: QuoteForMatch[], poItemIds: string[], text: string): QuoteHit[] {
  const poWords = new Set(words(text));
  const ids = new Set(poItemIds);
  return quotes.map((q) => {
    const on = q.lines.filter((l) => ids.has(l.itemId) || nameOnPo(l.name, poWords) >= 0.7);
    const covers = ids.size ? q.lines.filter((l) => ids.has(l.itemId)).length / ids.size : on.length / Math.max(1, q.lines.length);
    const share = q.lines.length ? on.length / q.lines.length : 0;
    return { ...q, found: on.length, match: Math.round((0.6 * share + 0.4 * Math.min(1, covers)) * 100) / 100 };
  }).sort((a, b) => b.match - a.match || b.date.localeCompare(a.date));
}

/*
 * A PO from email (5 Dec, Jasmeet): the customer is confirmed by someone before a quote or PI is made ("we will know by
 * the GST matching"). Picking or making the customer by hand is a confirmation; orders that came from Zoho or from a
 * quotation already have theirs.
 */
export function needsCustomerCheck(o: { source: { kind: string }; customerId?: string; customerHow?: string; customerConfirmed?: unknown; quote?: unknown; pi?: unknown }): boolean {
  return (o.source.kind === "mail" || o.source.kind === "upload") && Boolean(o.customerId) && !o.quote && !o.pi && o.customerHow !== "picked" && !o.customerConfirmed;
}

/** The quotation this PO answers, when one clearly does: the best match covers most of it (else a new one is made from the PO). */
export function matchingQuote<T extends { match: number; found: number }>(ranked: T[]): T | null {
  const best = ranked[0];
  return best && best.match >= 0.6 && best.found > 0 ? best : null;
}

/* ---------------- Stock ---------------- */

export type StockState = "service" | "ok" | "short" | "none" | "unknown";
/** In stock for this line? Only to know what to order: the PI can be made either way. */
export function stockState(qty: number | null, onHand: number | null | undefined, service?: boolean): { state: StockState; short: number } {
  if (service) return { state: "service", short: 0 };
  if (onHand === null || onHand === undefined) return { state: "unknown", short: 0 };
  if (onHand <= 0) return { state: "none", short: qty ?? 0 };
  if (qty && onHand < qty) return { state: "short", short: qty - onHand };
  return { state: "ok", short: 0 };
}

/* ---------------- The story ---------------- */

/**
 * Our steps, up to calling the shipment company. From "Shipment sent" on (updates to the customer, delivery, thank you /
 * feedback) everything happens in Sureship (owner, 30 Nov): this page only shows Sureship's status for the order.
 */
export const PO_STEPS = [
  { key: "received", label: "PO received" },
  { key: "stock", label: "Check stock" },
  { key: "packing", label: "Start packing" },
  { key: "label", label: "Create label" },
  { key: "address", label: "Confirm address" },
  { key: "courier", label: "Call shipment company" },
] as const;
export type PoStep = (typeof PO_STEPS)[number]["key"];
export const isPoStep = (s: unknown): s is PoStep => PO_STEPS.some((x) => x.key === s);
export type StepMark = { at: string; by: string; note?: string };
/** What "done" with all our steps reads as: the order is with Sureship. */
export const AFTER_STEPS = "With Sureship";

/** Days a PO has waited on its step (since the last step done): amber from 2, red from 5. */
export function waitingDays(steps: Partial<Record<PoStep, StepMark>>, now = Date.now()): number {
  const last = PO_STEPS.map((x) => steps[x.key]?.at).filter((x): x is string => Boolean(x)).sort().at(-1);
  return last ? Math.floor((now - Date.parse(last)) / 86_400_000) : 0;
}
export const waitTone = (days: number): "" | "amber" | "red" => (days >= 5 ? "red" : days >= 2 ? "amber" : "");

/** The "Check stock" note: what's in stock and what to order, as it stood when ticked. */
export function stockNote(lines: { text: string; itemName?: string; itemId?: string; qty: number | null; onHand: number | null; service?: boolean }[]): string {
  const order = lines.map((l) => ({ l, s: stockState(l.qty, l.onHand, l.service) })).filter((x) => x.l.itemId && (x.s.state === "none" || x.s.state === "short"));
  const ok = lines.filter((l) => l.itemId && ["ok", "service"].includes(stockState(l.qty, l.onHand, l.service).state)).length;
  return `${ok} of ${lines.length} in stock${order.length ? `; to order: ${order.map((x) => `${x.l.itemName ?? x.l.text} ×${x.s.short || x.l.qty || 1}`).join(", ")}` : ""}`.slice(0, 300);
}

/** Where a PO is: the first step not done yet (all done = "done"). "received" is done when the PO arrives. */
export function stepOf(steps: Partial<Record<PoStep, StepMark>>): PoStep | "done" {
  for (const s of PO_STEPS) if (!steps[s.key]) return s.key;
  return "done";
}

/* ---------------- Sureship (from "Shipment sent" on) ---------------- */

/**
 * One Sureship shipment as this page keeps it (owner, 30 Nov: "copy its status, if it's done or needs to be addressed").
 * Sureship ties a shipment to our documents: the Zoho shipment's sales order (our PI, "Performa-25-1246") and the invoice.
 */
export type ShipLite = {
  id: string; tracking: string; carrier: string; status: string; shippedOn?: string; deliveredAt?: string;
  pi?: string; invoice?: string; product?: string; last?: { text: string; at?: string; place?: string };
  followUp?: boolean; unknown?: boolean; link?: string;
  /** When SureShip told the customer, by itself: booked, out for delivery, delivered (= our thank you, owner 30 Nov). */
  notices?: { booked?: string; outForDelivery?: string; delivered?: string };
  /** Who received it and how (confirmed by staff or the customer). */
  receipt?: { at: string; by?: string; relation?: string; condition?: string; via?: string };
  /** The courier's updates, oldest first (the last 10). */
  checkpoints?: { text: string; at?: string; place?: string; status?: string }[];
};
export type ShipState = "done" | "moving" | "attention";

/** A raw Sureship shipment → what we keep. */
export function shipLite(s: Record<string, unknown>): ShipLite {
  const o = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
  const cps = Array.isArray(s.checkpoints) ? (s.checkpoints as Record<string, unknown>[]) : [];
  const last = cps.at(-1);
  return {
    id: str(s._id), tracking: str(s.trackingNumber), carrier: str(s.carrierName || s.carrierCode), status: str(s.status).toLowerCase(),
    shippedOn: str(s.shippingDate).slice(0, 10) || undefined, deliveredAt: str(s.deliveredAt) || undefined,
    pi: str(o(s.zohoShipment).salesorderNumber) || undefined,
    invoice: str(o(s.zohoInvoice).number) || str(o(s.booking).invoiceNumber) || undefined,
    product: str(o(s.productDetails).name) || undefined,
    last: last ? { text: str(last.description || last.status), at: str(last.checkpointTime) || undefined, place: str(last.location) || undefined } : undefined,
    followUp: o(s.exceptionFollowUp).isBeingFollowedUp === true || undefined,
    unknown: s.trackingUnknown === true || undefined,
    link: str(o(s.booking).trackingLink) || undefined,
    notices: (() => { const n = { booked: str(s.bookedNoticeSentAt) || undefined, outForDelivery: str(s.outForDeliveryNoticeSentAt) || undefined, delivered: str(s.deliveryNoticeSentAt) || undefined }; return n.booked || n.outForDelivery || n.delivered ? n : undefined; })(),
    receipt: str(o(s.receipt).confirmedAt) ? { at: str(o(s.receipt).confirmedAt), by: str(o(s.receipt).receivedBy) || undefined, relation: str(o(s.receipt).relation) || undefined, condition: str(o(s.receipt).condition) || undefined, via: str(o(s.receipt).via) || undefined } : undefined,
    checkpoints: cps.slice(-10).map((c) => ({ text: str(c.description || c.status), at: str(c.checkpointTime) || undefined, place: str(c.location) || undefined, status: str(c.status) || undefined })),
  };
}

/**
 * A courier update in plain words (owner, 2 Dec): "ORDER_CONFIRMED,Order Has been Confirmed" → "Order has been confirmed",
 * a bare code "IN_TRANSIT" → "In transit". Shouting capitals are calmed; place names in the text are left as they are.
 */
export function cpText(raw: string): string {
  const t = raw.trim();
  const m = t.match(/^([A-Z][A-Z_]+)\s*[,:-]\s*(.+)$/);
  if (m) return sentence(m[2]);
  if (/^[A-Z_]+$/.test(t)) return sentence(t.replace(/_/g, " ").toLowerCase());
  return t;
}
const sentence = (s: string) => {
  const t = s.trim();
  // "Order Has been Confirmed" (every word capitalised, no all-caps words) → "Order has been confirmed".
  const words = t.split(/\s+/);
  const titled = words.length > 1 && words.every((w) => /^[A-Z][a-z]*$/.test(w) || /^[a-z]+$/.test(w)) && words.filter((w) => /^[A-Z]/.test(w)).length > 1;
  const out = titled ? words.map((w, i) => (i === 0 ? w : w.toLowerCase())).join(" ") : t;
  return out.charAt(0).toUpperCase() + out.slice(1);
};

const BAD = /exception|fail|undeliver|return|rto|lost|damage|cancel|hold|delay|late|attempt/;
/** Done (delivered), moving, or needs attention: a problem status, Sureship following it up, unknown tracking, or no news for 5 days. */
export function shipState(s: ShipLite, now = Date.now()): { state: ShipState; why: string } {
  if (s.status === "delivered") return { state: "done", why: "Delivered" };
  if (BAD.test(s.status)) return { state: "attention", why: s.status.replace(/_/g, " ") };
  if (s.followUp) return { state: "attention", why: "Being followed up in Sureship" };
  if (s.unknown) return { state: "attention", why: "Courier doesn't know this tracking number" };
  const since = Date.parse(s.last?.at ?? s.shippedOn ?? "");
  if (Number.isFinite(since) && now - since > 5 * 86_400_000) return { state: "attention", why: `No update for ${Math.floor((now - since) / 86_400_000)} days` };
  return { state: "moving", why: s.status.replace(/_/g, " ") || "Booked" };
}

/** The shipments of one order: by its PI number, or an invoice made from that PI. */
export function shipmentsOf(all: ShipLite[], pi: string | undefined, invoices: string[]): ShipLite[] {
  const inv = new Set(invoices.map((x) => x.toLowerCase()));
  const p = pi?.toLowerCase();
  return all.filter((s) => (p && s.pi?.toLowerCase() === p) || (s.invoice && inv.has(s.invoice.toLowerCase())));
}

/** Several shipments of one order: the worst state shows (attention › moving › done). */
export function orderShipState(list: ShipLite[], now = Date.now()): { state: ShipState; why: string } | null {
  if (!list.length) return null;
  const st = list.map((s) => shipState(s, now));
  return st.find((x) => x.state === "attention") ?? st.find((x) => x.state === "moving") ?? st[0];
}

/* ---------------- One stage per order (the page's tiles, owner 30 Nov: "see all POs and their progress") ---------------- */

export type OrderStage = "new" | "packing" | "shipping" | "attention" | "delivered";
export const ORDER_STAGES: { key: OrderStage; label: string }[] = [
  { key: "new", label: "New PO" }, { key: "packing", label: "Packing" }, { key: "shipping", label: "Shipping" },
  { key: "attention", label: "Needs attention" }, { key: "delivered", label: "Delivered" },
];
/** The list's order: what needs work first. */
export const STAGE_RANK: Record<OrderStage, number> = { attention: 0, new: 1, packing: 2, shipping: 3, delivered: 4 };

/**
 * Where an order stands: New (no PI yet) → Packing (PI made, our steps going) → Shipping / Needs attention / Delivered
 * (SureShip's say). Our steps all done with no SureShip shipment: delivered when Zoho invoiced it (a PI brought in from
 * Zoho already invoiced — counted as gone), else waiting to show up in SureShip (shipping).
 */
export function orderStage(o: { pi?: unknown; steps: Partial<Record<PoStep, StepMark>>; ships: ShipLite[]; source?: { kind: string } }, now = Date.now()): OrderStage {
  if (!o.pi) return "new";
  const sh = orderShipState(o.ships, now);
  if (sh) return sh.state === "done" ? "delivered" : sh.state === "attention" ? "attention" : "shipping";
  if (stepOf(o.steps) !== "done") return "packing";
  return o.source?.kind === "zoho" ? "delivered" : "shipping";
}

/** A delivered shipment whose "delivered" message (our thank you) SureShip didn't send. */
export const thankYouMissing = (s: ShipLite) => s.status === "delivered" && !s.notices?.delivered;

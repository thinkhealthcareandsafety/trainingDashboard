import { words } from "./boq";

/**
 * SureShip's "Manual stock" (owner, 1 Dec: Arti counts the stock by hand there) against our Zoho items. Her items carry
 * short names of their own ("FRX Pads" in "Aed Pads") and no Zoho link, so each Zoho item is matched by name: taken
 * when one of hers clearly fits, else offered (best few first, or a search) for her to pick once.
 */
export type SsItem = { id: string; name: string; cat: string; qty: number };
export type SsHit = { id: string; score: number };

/** "batteries" → "battery", "pads" → "pad", "padz" → "pad". */
const stem = (w: string) => w.replace(/ies?$/, "y").replace(/(?<=..)[sz]$/, "");
/** One word fits another when they're the same or one holds the other ("pad" in "smartpad"; 3+ letters). */
const fits = (x: string, y: string) => { const a = stem(x), b = stem(y); return a === b || (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))); };
/** What kind of thing it is: our item says "pads" and hers doesn't → most likely another thing of the same make. */
const KINDS = ["pad", "battery", "cabinet", "bag", "trainer", "training", "key", "case", "kit", "box", "signage", "bracket", "mask", "manikin", "stretcher", "helmet"];
const kinds = (ws: string[]) => KINDS.filter((k) => ws.some((w) => fits(w, k) && stem(w).length <= k.length + 6));

/**
 * 0–1: how well her item explains our item's name. Her name's words count fully, her category's half (it often says
 * what the thing is: "FRX" under "AED"); numbers count more. At least one of her name's words must be in ours.
 */
export function ssScore(zohoName: string, it: SsItem): number {
  const ours = [...new Set(words(zohoName))];
  const name = [...new Set(words(it.name))];
  const cat = [...new Set(words(it.cat))].filter((w) => !name.includes(w));
  if (!ours.length || !name.length) return 0;
  const w = (x: string) => (/\d/.test(x) ? 1.5 : 1);
  const has = (x: string) => ours.some((o) => fits(o, x));
  const nameHit = name.filter(has);
  if (!nameHit.length) return 0;
  const got = nameHit.reduce((s, x) => s + w(x), 0) + cat.filter(has).reduce((s, x) => s + w(x) / 2, 0);
  const all = name.reduce((s, x) => s + w(x), 0) + cat.reduce((s, x) => s + w(x) / 2, 0);
  // How much of ours her words explain: a short name ("Red") on a long item is weak.
  const cover = ours.filter((o) => [...name, ...cat].some((x) => fits(o, x))).length / ours.length;
  // A kind on one side only ("Battery" vs her "Hs1" AED, her "Training Pads" vs our pads) counts against it.
  const ok = kinds(ours), hers = kinds([...name, ...cat]);
  const odd = ok.filter((k) => !hers.includes(k)).length + hers.filter((k) => !ok.includes(k)).length;
  return Math.round((0.75 * (got / all) + 0.25 * cover) * 0.75 ** odd * 100) / 100;
}

/** Her items that fit, best first. */
export function ssCandidates(zohoName: string, items: SsItem[], top = 6): SsHit[] {
  return items.map((i) => ({ id: i.id, score: ssScore(zohoName, i) })).filter((h) => h.score >= 0.3)
    .sort((a, b) => b.score - a.score).slice(0, top);
}

/** Taken without asking from this score up, and only this far ahead of the next one. */
export const SS_SURE = 0.7;
export const SS_AHEAD = 0.15;

/** The one clear match, else none (then she picks). */
export function ssGuess(zohoName: string, items: SsItem[]): SsHit | undefined {
  const [a, b] = ssCandidates(zohoName, items, 2);
  return a && a.score >= SS_SURE && (!b || a.score - b.score >= SS_AHEAD) ? a : undefined;
}

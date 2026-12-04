import type { CardView } from "@/lib/pipeline";

/*
 * A training date changed on the board also changes the PI's Training Date in Zoho (owner, 4 Dec: two-way; "carefully
 * tell the person, one time popup"). The first time someone changes a date on a card with a PI, they're told and can
 * cancel; after that it's only the small line under the date (`piDateLine`). Remembered in this browser.
 */
const KEY = "th.piDateNotice.v1";

/** The PI behind a card (its own, or the one merged in / cited), for the notice. */
export const cardPi = (card: CardView) => card.pi ?? card.linkedPI;

/** True to go ahead with the date: no PI, TBD, already told, or the person pressed OK. */
export function okToChangePiDate(card: CardView, value: string): boolean {
  const pi = cardPi(card);
  if (!pi || value === "TBD" || typeof window === "undefined") return true;
  try { if (window.localStorage.getItem(KEY)) return true; } catch { return true; }
  const ok = window.confirm(`Changing this training date also changes the Training Date on ${pi.number} in Zoho Books.\n\nThis message shows only once.`);
  if (ok) try { window.localStorage.setItem(KEY, new Date().toISOString()); } catch { /* private mode: asks again next time */ }
  return ok;
}

/** The small line under the date on a card with a PI (always). */
export const piDateLine = (card: CardView) => (cardPi(card) ? `Also updates the Training Date on ${cardPi(card)!.number} in Zoho` : "");

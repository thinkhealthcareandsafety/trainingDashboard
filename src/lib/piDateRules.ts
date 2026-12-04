/*
 * The training date kept the same on the PI in Zoho and on our Training board (owner, 4 Dec: "if training date is put on
 * the quote/PI, even updated later, that same should be updated here"; two-way, the latest change wins). Zoho's PI has one
 * Training Date; the board can hold several days, so Zoho gets the first day and a Zoho change moves all the days along.
 * A small memory per PI (`piTrainingDates`: the date last seen in Zoho) stops the two sides bouncing a change back and forth,
 * and keeps old differences from before this existed from being "fixed" all at once (the first sight is only noted).
 */

/** What we remember about one PI's Training Date: the value last seen in (or written to) Zoho. */
export type PiDateMemo = { zoho?: string };
/** The board's schedule for the PI's card, as far as these rules need it. */
export type BoardDates = { status: "scheduled" | "postponed" | "tbd"; dates: string[]; completed?: boolean } | undefined;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A board day ("2026-12-10" or "2026-12-10T10:00") as the date part only. */
export const dayOf = (v: string | undefined) => (v ?? "").slice(0, 10);
/** The first training day, or "" (TBD / none). */
export const firstDay = (b: BoardDates) => (b && b.status !== "tbd" && b.dates.length ? dayOf(b.dates[0]) : "");

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * The board's days moved so the first one is `day`: one day becomes `day`; several days keep their spacing (a 2-day training
 * moved from 10–11 Dec to 15 Dec becomes 15–16 Dec). A time on a day ("T10:00") stays with it.
 */
export function moveDays(dates: string[], day: string): string[] {
  if (dates.length <= 1) return [day];
  const shift = daysBetween(dayOf(dates[0]), day);
  return dates.map((d) => addDays(dayOf(d), shift) + d.slice(10));
}

export type PullInput = {
  /** The PI's Training Date in Zoho now ("" = empty). */
  zoho: string;
  piStatus: string;
  memo: PiDateMemo | undefined;
  /** False until every PI has been noted once (the first run notes, never changes). */
  seeded: boolean;
  board: BoardDates;
  /** A Training Manager PI not confirmed yet (Mark confirmed puts it on the board with its trainers). */
  pendingConfirm: boolean;
};
/** Zoho → board: the board value to set (`set`), or nothing; `note` is what to remember either way. */
export function pullDecision(x: PullInput): { set?: string; note: PiDateMemo } {
  const zoho = DAY.test(x.zoho) ? x.zoho : "";
  const note = { zoho };
  if (!zoho || x.piStatus === "void" || x.board?.completed) return { note };
  if (!x.memo && !x.seeded) return { note }; // first run: only note it
  if (x.memo?.zoho === zoho) return { note }; // Zoho hasn't changed since we last saw (or wrote) it
  const first = firstDay(x.board);
  if (first === zoho) return { note };
  // No date on the board yet: only a PI in use (not a draft, not waiting for Mark confirmed) schedules the card. Not noted
  // as seen (4 Dec), so once the PI is confirmed its date still comes through.
  if (!first && (x.piStatus === "draft" || x.pendingConfirm)) return { note: x.memo ?? {} };
  const days = first && x.board ? moveDays(x.board.dates, zoho) : [zoho];
  return { set: days.join(","), note };
}

export type PushInput = { value: string; zoho: string; piStatus: string };
/** Board → Zoho: the Training Date to write on the PI, or nothing (TBD, a PI Zoho won't let us change, already the same). */
export function pushDecision(x: PushInput): { write?: string } {
  const day = dayOf(x.value.split(",")[0]);
  if (!DAY.test(day)) return {};
  if (["invoiced", "partially_invoiced", "void", "closed"].includes(x.piStatus)) return {};
  if (dayOf(x.zoho) === day) return {};
  return { write: day };
}

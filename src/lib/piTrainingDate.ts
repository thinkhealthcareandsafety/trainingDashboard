import "server-only";
import { db } from "./db";
import { readAll } from "./cachedRead";
import type { CardEvent } from "./types";
import type { CardView } from "./pipeline";
import { PI_FIELDS } from "./performaRules";
import { type BoardDates, type PiDateMemo, firstDay, pullDecision, pushDecision } from "./piDateRules";

/*
 * The PI's Training Date in Zoho and the Training board kept the same, both ways (rules in piDateRules.ts):
 *  - pull (each Zoho sync): a PI whose Training Date changed in Zoho moves its card's date (an event by "Zoho Books");
 *  - push (a date saved on the board): the PI's Training Date in Zoho follows the board's first day.
 * Memory: piTrainingDates { _id: salesorder id, so, zoho, at } — the date last seen in (or written to) Zoho.
 * Only the live site writes (like the board writer): a local copy shares the team's database and Zoho.
 */

type MemoDoc = { _id: string; so: string; zoho: string; at: string };
const memoCol = async () => (await db()).collection<MemoDoc>("piTrainingDates");
const live = () => process.env.VERCEL_ENV === "production";
export const ZOHO_BY = "Zoho Books (PI's Training Date)";

/** A Zoho record's Training Date as YYYY-MM-DD ("" when empty). */
export function zohoTrainingDate(doc: Record<string, unknown>): string {
  const arr = (doc.custom_fields as { api_name?: string; customfield_id?: string; value?: unknown }[] | undefined) ?? [];
  const v = String(arr.find((f) => f.api_name === "cf_training_date" || f.customfield_id === PI_FIELDS.trainingDate.id)?.value ?? doc.cf_training_date ?? "").trim();
  const dmy = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : v.slice(0, 10);
}

const boardOf = (c: CardView): BoardDates => (c.schedule ? { status: c.schedule.status, dates: c.schedule.dates, completed: Boolean(c.schedule.completed) } : undefined);

/** Every live card by the PI it holds (a PI merged on into its invoice is found on the invoice's card). */
function cardsByPi(cards: Iterable<CardView>): Map<string, CardView> {
  const out = new Map<string, CardView>();
  for (const c of cards) {
    if (c.mergedInto || c.deleted) continue;
    for (const id of c.historyIds) if (id.startsWith("pi:")) out.set(id.slice(3), c);
  }
  return out;
}

async function remember(rows: { so: string; zoho: string }[]): Promise<void> {
  if (!rows.length) return;
  const at = new Date().toISOString();
  await (await memoCol()).bulkWrite(rows.map((r) => ({ replaceOne: { filter: { _id: r.so }, replacement: { _id: r.so, so: r.so, zoho: r.zoho, at }, upsert: true } })), { ordered: false });
}

/**
 * Cheap check before the full one (4 Dec): only the training PIs' date fields (~40 KB), against what we last saw. True when a
 * PI in use has a Training Date we haven't seen, so the sync loads the Zoho copy and the board only then.
 */
export async function piDatesMoved(): Promise<boolean> {
  if (!live()) return false;
  const rows = await (await db()).collection<{ _id: string; id: string; status?: string; doc: Record<string, unknown> }>("zohoDocs")
    .find({ kind: "salesorders", training: true }, { projection: { id: 1, status: 1, "doc.cf_training_date": 1, "doc.custom_fields.api_name": 1, "doc.custom_fields.customfield_id": 1, "doc.custom_fields.value": 1 } }).toArray();
  const memos = new Map((await readAll<Omit<MemoDoc, "_id">>("piTrainingDates")).docs.map((m) => [m.so, m.zoho]));
  return rows.some((r) => {
    const zoho = zohoTrainingDate(r.doc);
    return Boolean(zoho) && !["draft", "void"].includes(String(r.status ?? "")) && memos.get(String(r.id)) !== zoho;
  });
}

type Snap = NonNullable<Awaited<ReturnType<typeof import("./zohoSync").getSnapshot>>>;

/** Zoho → board, after a sync. Returns how many cards got Zoho's date. */
export async function pullPiDates(snap: Snap): Promise<number> {
  if (!live()) return 0;
  const { boardsNow, recordServerEvent } = await import("./fulfilServer");
  const pis = snap.docs.filter((d) => d.kind === "salesorders" && d.training);
  if (!pis.length) return 0;
  const memos = new Map((await readAll<Omit<MemoDoc, "_id">>("piTrainingDates")).docs.map((m) => [m.so, m]));
  const seeded = memos.size > 0;
  const byPi = cardsByPi((await boardsNow(snap)).board.cards.values());
  // Training Manager PIs made by Convert to PI but not Mark confirmed yet (Mark confirmed puts them on the board).
  const pending = new Set((await (await db()).collection<{ _id: string; confirmed?: { salesorderId?: string; zohoAt?: string } }>("portalTrainings")
    .find({ "confirmed.salesorderId": { $exists: true }, "confirmed.zohoAt": { $exists: false } }, { projection: { "confirmed.salesorderId": 1 } }).toArray())
    .map((t) => String(t.confirmed?.salesorderId ?? "")));
  const notes: { so: string; zoho: string }[] = [];
  let moved = 0;
  for (const p of pis) {
    const so = String(p.id);
    const memo: PiDateMemo | undefined = memos.get(so);
    const card = byPi.get(so);
    const d = pullDecision({ zoho: zohoTrainingDate(p.doc), piStatus: String(p.status ?? p.doc.status ?? ""), memo, seeded, board: card ? boardOf(card) : undefined, pendingConfirm: pending.has(so) });
    if (d.set && card) {
      const s = card.schedule;
      await recordServerEvent({
        cardIds: [card.id], kind: "set_training_date", value: d.set, at: new Date().toISOString(), by: ZOHO_BY,
        ...(s ? { before: s.status === "tbd" ? "TBD" : s.dates.join(","), trainers: s.trainers, ...(s.underName ? { underName: s.underName } : {}), ...(s.status !== "tbd" ? { mode: "change" as const } : {}) } : { trainers: [] }),
      });
      moved++;
      console.log(`[pi dates] ${String(p.doc.salesorder_number ?? so)}: Training Date ${d.note.zoho} from Zoho → the board`);
    }
    if (memo?.zoho !== d.note.zoho) notes.push({ so, zoho: d.note.zoho ?? "" });
  }
  await remember(notes);
  return moved;
}

/**
 * Board → Zoho, after training dates were saved on the board (store route). Each card's date as it now stands (a revert
 * counts too) goes to its PI's Training Date. A refusal from Zoho becomes a note on the card; the board keeps its date.
 */
export async function pushPiDates(events: Pick<CardEvent, "kind" | "cardIds" | "by">[]): Promise<void> {
  if (!live()) return;
  // Every date saved here, an Undo of a date that came from Zoho too: the card's date as it now stands is what counts.
  const touched = [...new Set(events.filter((e) => e.kind === "set_training_date").flatMap((e) => e.cardIds))];
  if (!touched.length) return;
  const { getSnapshot } = await import("./zohoSync");
  const { boardsNow, recordServerEvent } = await import("./fulfilServer");
  const { booksApi } = await import("./quotations");
  const snap = await getSnapshot();
  if (!snap) return;
  const cards = [...(await boardsNow(snap)).board.cards.values()].filter((c) => !c.mergedInto && !c.deleted);
  const done = new Set<string>();
  for (const id of touched) {
    const card = cards.find((c) => c.historyIds.includes(id));
    if (!card || done.has(card.id) || !firstDay(boardOf(card))) continue;
    done.add(card.id);
    for (const so of card.historyIds.filter((h) => h.startsWith("pi:")).map((h) => h.slice(3))) {
      let number = so;
      try {
        const doc = ((await booksApi("GET", `/salesorders/${so}`)).salesorder ?? {}) as Record<string, unknown>;
        number = String(doc.salesorder_number ?? so);
        const zoho = zohoTrainingDate(doc);
        const d = pushDecision({ value: card.schedule!.dates.join(","), zoho, piStatus: String(doc.status ?? "") });
        if (d.write) {
          await booksApi("PUT", `/salesorder/${so}/customfields`, {}, { custom_fields: [{ customfield_id: PI_FIELDS.trainingDate.id, value: d.write }] });
          console.log(`[pi dates] ${number}: Training Date ${d.write} from the board → Zoho`);
        }
        await remember([{ so, zoho: d.write ?? zoho }]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(`[pi dates] ${number}: couldn't write the Training Date to Zoho: ${msg}`);
        await recordServerEvent({ cardIds: [card.id], kind: "add_note", value: `Couldn't change the Training Date on ${number} in Zoho Books (${msg.slice(0, 160)}). Change it there by hand.`, at: new Date().toISOString(), by: "Dashboard" }).catch(() => undefined);
      }
    }
  }
}

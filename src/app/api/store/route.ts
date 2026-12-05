import { ROUTE_PIECES, isWarmCall, warmUp } from "@/lib/warm";
import { after } from "next/server";
import { withBump } from "@/lib/changes";
import { COLLECTIONS, db, mongoConfigured, type CollectionName } from "@/lib/db";
import { fingerprint, keptParts, readAll, withoutId } from "@/lib/cachedRead";
import { partsDelta, partsKey } from "@/lib/storeDelta";
import { memberIdOf, signedInMember, unauthorized } from "@/lib/auth";
import { SERVER_KINDS, canEditEntry, canRevert, canSeeEntry, canWriteEvent, goodTrainingDate, isAdmin, missingCertFields } from "@/lib/roles";
import { cascadeOf } from "@/lib/cascade";
import { boardsNow } from "@/lib/fulfilServer";
import { getSnapshot } from "@/lib/zohoSync";
import type { CalendarEntry, CardEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
// A training date saved here sends its PI's Training Date to Zoho after the answer (after()), which may need the Zoho copy
// and the board first: on a fresh server ~1 min on the slowed free database (4 Dec live test: it was cut off). after() gets
// the route's own limit, so the same as the sync's.
export const maxDuration = 300;

type Doc = { id: string } & Record<string, unknown>;

// GET: everything the team shares. Documents are stored with _id = our id. Calendar entries: only the member's own
// (Admin, Shikha, Sumit and Ashish: everyone's — roles.ts).
export async function GET(request: Request) {
  if (isWarmCall(request)) return Response.json(await warmUp(ROUTE_PIECES["store"])); // keep-warm (warm.ts): before sign-in
  if (!memberIdOf(request)) return unauthorized();
  if (!mongoConfigured()) return Response.json({ enabled: false });
  try {
    const me = await signedInMember(request);
    if (!me) return unauthorized();
    // Each collection is downloaded from Mongo only when it changed (cachedRead.ts — the free cluster's 10 GB a week),
    // and `?v=` = the version the browser already has: nothing new → a one-line answer instead of everything (27 Oct).
    // The fingerprints first (a few bytes each): when the browser already has this version, a server that just started
    // answers without downloading the collections (4 Dec: 29 s on a fresh server for the 3.2 MB card log).
    const params = new URL(request.url).searchParams;
    const known = params.get("v");
    // Card log ids this tab saved since its last pull (storeDelta.ts): their parts come back as the server has them.
    const saved = (params.get("s") ?? "").split(",").filter(Boolean);
    const firstFps = await Promise.all(COLLECTIONS.map((c) => fingerprint(c).catch(() => "")));
    const firstV = firstFps.every(Boolean) ? `${me.id}|${firstFps.join("|")}` : "";
    if (firstV && known === firstV && !saved.length) return Response.json({ enabled: true, same: true, v: firstV });
    // What the browser already has, collection by collection (the same member's version only).
    const [knownMe, ...knownFps] = (known ?? "").split("|");
    const has = (i: number, fp: string) => knownMe === me.id && knownFps.length === COLLECTIONS.length && Boolean(fp) && knownFps[i] === fp;
    const out: Record<string, unknown> = { enabled: true };
    const kept: string[] = [];
    const fps: string[] = [];
    for (const [i, c] of COLLECTIONS.entries()) {
      if (c !== "cardEvents" && firstFps[i] && has(i, firstFps[i])) { fps.push(firstFps[i]); kept.push(c); continue; }
      const { docs, fp } = await readAll<Record<string, unknown>>(c);
      fps.push(fp);
      if (c === "cardEvents") {
        // 5 Dec (Vercel CPU): only the parts that moved instead of the whole ~2.4 MB card log after every card save.
        const parts = fp ? keptParts(c, fp) : null;
        const p = params.get("p") ?? "";
        if (parts && p && knownMe === me.id) {
          if (has(i, fp) && !saved.length) { kept.push(c); continue; }
          const delta = partsDelta(parts, p, saved, withoutId);
          if (delta) { out.cardEventsDelta = delta; continue; }
        }
        if (parts) out.cardEventsParts = { p: partsKey(parts.fp), b: [...parts.byId.values()].map((e) => e.b) };
      }
      out[c] = c === "entries" ? docs.filter((e) => canSeeEntry(me, e as unknown as CalendarEntry)) : docs;
    }
    // Calendar entries differ per member, so the version carries who it's for.
    const v = fps.every(Boolean) ? `${me.id}|${fps.join("|")}` : "";
    if (v && known === v && !saved.length) return Response.json({ enabled: true, same: true, v });
    return Response.json({ ...out, kept, v });
  } catch (e) {
    return Response.json({ enabled: true, error: e instanceof Error ? e.message : "Database error" }, { status: 502 });
  }
}

/**
 * The change log is stamped by the server, not the browser: a new entry gets the signed-in member's name
 * ("Zoho Books" notices excepted) and must be something that member may do (roles.ts); an existing entry can only be
 * reverted (recorded under the signed-in name) — your own entries, plus the later steps of their flow that go with them
 * (cascade.ts); Admin may revert any. Only Admin may delete entries. Members are managed by Admin only.
 */
const onSaleCard = (d: Doc) => ((d.cardIds as string[] | undefined) ?? []).some((id) => id.startsWith("sale:"));

async function stampCardEvents(upserts: Doc[], me: { id: string; name: string }): Promise<Doc[]> {
  const col = (await db()).collection<Doc & { _id: string }>("cardEvents");
  const existing = new Map((await col.find({ _id: { $in: upserts.map((u) => u.id) } }).toArray()).map((e) => [e._id, e]));
  const reverting = upserts.map((d) => existing.get(d.id)).filter((h, i) => h && !h.revertedAt && upserts[i].revertedAt) as (Doc & { _id: string })[];
  // Which reverts this member may make: their own, and what those take along (others' later steps of the same flow).
  let allowed: Set<string> | null = null;
  if (!isAdmin(me) && reverting.length) {
    const own = reverting.filter((h) => canRevert(me, h as unknown as CardEvent));
    allowed = new Set(own.map((h) => h._id));
    if (own.length < reverting.length) {
      const all = (await col.find({}).toArray()) as unknown as CardEvent[];
      for (const e of cascadeOf(own as unknown as CardEvent[], all)) allowed.add(e.id);
    }
  }
  const exists = await zohoCardsNow(upserts.some((d) => !existing.has(d.id) && d.kind === "zoho_change" && !onSaleCard(d)));
  return upserts.flatMap((doc): Doc[] => {
    const had = existing.get(doc.id);
    if (!had) {
      if (!canWriteEvent(me, doc as unknown as CardEvent)) return []; // not this member's board / action
      if (missingCertFields(doc as unknown as CardEvent)) return []; // a training date without its location + concerned email
      if (doc.kind === "set_training_date" && !goodTrainingDate(doc.value as string | undefined)) return []; // not a real date (e.g. year "20206")
      // Sales board cards are never in the Training board's copy: a notice on them is always false (31 Oct: 2,650 from old tabs).
      if (doc.kind === "zoho_change" && onSaleCard(doc)) return [];
      if (doc.kind === "zoho_change" && exists && (doc.cardIds as string[]).every((id) => exists.has(id))) return []; // both still in Zoho: a stale tab's false notice
      return [{ ...doc, by: doc.kind === "zoho_change" ? "Zoho Books" : me.name, revertedAt: undefined, revertedBy: undefined }];
    }
    const { _id, ...prev } = had;
    if (prev.revertedAt || !doc.revertedAt) return [prev as Doc]; // nothing to change, or already reverted
    if (SERVER_KINDS.has(prev.kind as CardEvent["kind"])) return [prev as Doc]; // a sent email can't be unsent (nor a reply, nor sheet rows)
    if (allowed && !allowed.has(_id)) return [prev as Doc]; // someone else's change
    return [{ ...prev, revertedAt: new Date().toISOString(), revertedBy: me.name } as Doc];
  });
}

/**
 * The cards that exist in the server's Zoho copy right now — to check a "no longer in Zoho Books" notice before keeping
 * it. A tab that slept for days (or runs old code, no Ctrl + Shift + R) judges merges by stale Zoho data; on 12–14 Oct
 * that wrote 9 false notices. Built only when a new notice arrives; null (notice kept) if the copy can't be read.
 */
async function zohoCardsNow(needed: boolean): Promise<Set<string> | null> {
  if (!needed) return null;
  try {
    const snap = await getSnapshot();
    return snap ? (await boardsNow(snap)).board.exists : null;
  } catch {
    return null;
  }
}

/**
 * Calendar entries: a new one is stamped with who made it; an existing one may be changed or deleted only by whoever made it,
 * is in it, or has full access (everyone sees it, owner 20 Nov) — and keeps who made it.
 */
async function guardEntries(upserts: Doc[], deletes: string[], me: { id: string; name: string }): Promise<{ upserts: Doc[]; deletes: string[] }> {
  const col = (await db()).collection<Doc & { _id: string }>("entries");
  const ids = [...upserts.map((u) => u.id), ...deletes];
  const existing = new Map((await col.find({ _id: { $in: ids } }).toArray()).map((e) => [e._id, e]));
  return {
    upserts: upserts.flatMap((doc) => {
      const had = existing.get(doc.id);
      if (!had) return [{ ...doc, createdBy: me.name }];
      return canEditEntry(me, had as unknown as CalendarEntry) ? [{ ...doc, createdBy: had.createdBy ?? me.name }] : [];
    }),
    deletes: deletes.filter((id) => { const had = existing.get(id); return !had || canEditEntry(me, had as unknown as CalendarEntry); }),
  };
}

// POST: { collection, upserts: Doc[], deletes: string[] } — only what changed.
async function handlePOST(request: Request) {
  if (!mongoConfigured()) return Response.json({ enabled: false }, { status: 400 });
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  const body = (await request.json()) as { collection: CollectionName; upserts?: Doc[]; deletes?: string[] };
  if (!COLLECTIONS.includes(body.collection)) return Response.json({ error: "Unknown collection" }, { status: 400 });
  const admin = isAdmin(me);
  if (body.collection === "members" && !admin) return Response.json({ error: "Only Admin manages members" }, { status: 403 });
  let upserts = (body.upserts ?? []).filter((x) => typeof x?.id === "string");
  let deletes = (body.deletes ?? []).filter((x) => typeof x === "string");
  try {
    if (body.collection === "cardEvents") {
      upserts = await stampCardEvents(upserts, me);
      if (!admin) deletes = []; // the log is append-only (Admin clears it via Clear logs)
    }
    if (body.collection === "entries") ({ upserts, deletes } = await guardEntries(upserts, deletes, me));
    const col = (await db()).collection(body.collection);
    const clean = (doc: Doc) => Object.fromEntries(Object.entries(doc).filter(([, v]) => v !== undefined));
    const ops = [
      ...upserts.map((doc) => ({ replaceOne: { filter: { _id: doc.id as never }, replacement: { ...clean(doc), _id: doc.id as never }, upsert: true } })),
      ...deletes.map((id) => ({ deleteOne: { filter: { _id: id as never } } })),
    ];
    if (ops.length) await col.bulkWrite(ops, { ordered: false });
    // A training date just set (or postponed): its reminder / postponement email goes now, not at the next sync.
    if (body.collection === "cardEvents" && upserts.some((d) => d.kind === "set_training_date" && !d.revertedAt)) {
      after(() => import("@/lib/trainingReminders").then((m) => m.runTrainingReminders()).then(() => undefined, (e) => console.error(`[reminders] failed: ${e instanceof Error ? e.message : e}`)));
    }
    // A training date saved or reverted on the board: its PI's Training Date in Zoho follows (owner, 4 Dec; piTrainingDate.ts).
    if (body.collection === "cardEvents" && upserts.some((d) => d.kind === "set_training_date")) {
      const dated = upserts.filter((d) => d.kind === "set_training_date").map((d) => ({ kind: "set_training_date" as const, cardIds: (d.cardIds as string[] | undefined) ?? [], by: String(d.by ?? "") }));
      after(() => import("@/lib/piTrainingDate").then((m) => m.pushPiDates(dated)).then(() => undefined, (e) => console.error(`[pi dates] failed: ${e instanceof Error ? e.message : e}`)));
    }
    return Response.json({ ok: true, upserted: upserts.length, deleted: deletes.length });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Database error" }, { status: 502 });
  }
}

// Live refresh (owner, 13 Nov): a change here shows in every open tab within seconds.
export const POST = withBump(["team"], handlePOST);

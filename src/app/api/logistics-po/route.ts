import { ROUTE_PIECES, isWarmCall, warmUp } from "@/lib/warm";
import { signedInMember, unauthorized } from "@/lib/auth";
import { dropResults, readLatest, writeResult } from "@/lib/resultPack";
import { canConvertInvoices, isAdmin } from "@/lib/roles";
import { SURESHIP_URL, refreshShipments, saveSureship, sureshipInfo } from "@/lib/sureship";
import { isLogisticsUser } from "@/lib/logistics";
import { isPoStep } from "@/lib/poIntake";
import {
  addPoUpload, checkPoMail, confirmCustomer, createItemForLine, emailPoPi, piEmailDraft, poEmail, customerSearch, linkSs, newCustomerFor, ssChoices, dropQuote, hidePo, isDuePo, itemChoices, mailState, makePi, makeQuote, markStep,
  pickQuote, poList, poPdf, poText, orderQuotes, quoteRows, quotesFor, readPoAi, shipTo, startFromQuote, rereadPo, saveLine, savePoPicture, setCustomer, setPoNumber, suggestions,
} from "@/lib/poIntakeServer";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * Logistics Follow-ups (owner, 30 Nov): purchase orders from po@thinkhealth.in → items → quotation / PI → shipped.
 * Converter users do everything; Arti (logistics) sees the POs and moves their steps.
 *  GET                    — the POs (newest first; ?hidden=1 with removed ones), po@'s connection; looks at po@ (≤ every 3 min);
 *                           ?mine=1 after the page's own change: built now, never a kept copy
 *  GET ?pdf=<id>          — the PO's file (PDF or photo); ?text=<id> — the words it was read from (an email PO)
 *  GET ?ship=<id>         — where it ships (PI's ship-to, else the customer's) and who to call
 *  GET ?items=1           — items to pick (name, rate, stock)
 *  GET ?ssItems=1         — SureShip's Manual stock items (to pick one for our item)
 *  GET ?suggest=<words>   — closest items for a line
 *  GET ?customers=<q>     — customers by name / email (our copy, then Zoho Books itself)
 *  GET ?customerForm=1    — what the new-customer form needs (states, Zoho's Type / Sector choices)
 *  GET ?openQuotes=1     — the quotations with no order yet (Waiting for PO tab)
 *  GET ?quotes=<id>       — the customer's quotations, best match for this PO first
 *  GET ?email=<id>        — the email an emailed PO came in (from, subject, when, its words)
 *  GET ?piEmail=<id>      — the PI email to check before sending (to the PO's sender, Cc sales@)
 *  POST multipart file    — a PO added by hand
 *  POST { action: "sureship", email, password } — Admin saves SureShip's login; { action: "refreshShips" } — read SureShip now
 *  POST { action, id, … } — ssLink (itemId, ssId) | checkMail | customer | poNumber | line | createItem | pickQuote | dropQuote | makeQuote | makePi | confirmCustomer | emailPi | newCustomer | step | hide | reread | picture
 */

const ID = /^po_[a-z0-9]{6,20}$/;
const ZID = /^\d{6,25}$/;
const json = (b: unknown, status = 200) => Response.json(b, { status });
const may = (m: { id: string; name: string }) => canConvertInvoices(m) || isLogisticsUser(m.name);
// The order list is heavy to build (hundreds of orders, stock, SureShip): kept a minute per server instance (30 Nov,
// Vercel CPU time), dropped on any change made here.
let listCache: { key: string; at: number; body: Record<string, unknown> } | null = null;
const LIST_MS = 60_000;
/*
 * Show the saved list, then refresh (owner, 4 Dec): a server that hasn't built the list took 10–18 s. The last list any
 * server built (up to SAVED_MS old) is answered at once with `stale: true`; the page shows it ("Updating…", nothing
 * started from it) and asks again with `fresh=1`, which builds it as before and saves it. Any change here drops the
 * saved lists, so nobody is shown the list from before their own change.
 */
const SAVED_MS = 30 * 60_000;
const savedId = (key: string) => `logisticsList:${key}`;
const dropSaved = () => dropResults([savedId("list"), savedId("hidden")]);

export async function GET(request: Request) {
  if (isWarmCall(request)) return Response.json(await warmUp(ROUTE_PIECES["logistics-po"])); // keep-warm (warm.ts): before sign-in
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  if (!may(me)) return json({ error: "Not for your account" }, 403);
  const q = new URL(request.url).searchParams;
  try {
    const pdf = q.get("pdf");
    if (pdf) {
      if (!ID.test(pdf)) return json({ error: "Unknown PO" }, 400);
      const f = await poPdf(pdf);
      return new Response(new Blob([f.bytes as BlobPart], { type: f.mime }), { headers: { "Content-Type": f.mime, "Content-Disposition": `inline; filename="${f.name.replace(/[^\w.\- ]+/g, "_")}"`, "Cache-Control": "private, max-age=3600" } });
    }
    const txt = q.get("text");
    if (txt) {
      if (!ID.test(txt)) return json({ error: "Unknown PO" }, 400);
      return new Response(await poText(txt), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    const ship = q.get("ship");
    if (ship) {
      if (!ID.test(ship)) return json({ error: "Unknown PO" }, 400);
      return json(await shipTo(ship));
    }
    if (q.get("items")) return json({ items: await itemChoices() });
    if (q.get("ssItems")) return json({ items: await ssChoices() });
    // The Waiting-for-PO tab: every goods quotation of the year with no order yet (removed orders' quotes count as taken).
    if (q.get("openQuotes")) return json({ quotes: await quoteRows(await orderQuotes()), canMake: canConvertInvoices(me) });
    const s = q.get("suggest");
    if (s !== null) return json({ suggest: await suggestions(s.slice(0, 300)) });
    if (q.get("customerForm")) {
      const { CUSTOMER_FIELDS, INDIA_STATES, quotesInfo } = await import("@/lib/quotations");
      return json({ states: INDIA_STATES, customerTypes: CUSTOMER_FIELDS.type.options, customerSectors: CUSTOMER_FIELDS.sector.options, connected: await quotesInfo(), live: process.env.VERCEL_ENV === "production" });
    }
    const c = q.get("customers");
    if (c !== null) return json({ customers: await customerSearch(c.slice(0, 80)) });
    const qid = q.get("quotes");
    if (qid) {
      if (!ID.test(qid)) return json({ error: "Unknown PO" }, 400);
      return json({ quotes: await quotesFor(qid) });
    }
    const em = q.get("email");
    if (em) {
      if (!ID.test(em)) return json({ error: "Unknown PO" }, 400);
      return json({ email: await poEmail(em) });
    }
    const pe = q.get("piEmail");
    if (pe) {
      if (!ID.test(pe)) return json({ error: "Unknown PO" }, 400);
      return json(await piEmailDraft(pe, me));
    }
    const key = q.get("hidden") === "1" ? "hidden" : "list";
    // mine=1: the page reloads after its own change (5 Dec test: another server's minute-old copy showed the PO as before).
    const mine = q.get("mine") === "1";
    if (!mine && listCache && listCache.key === key && Date.now() - listCache.at < LIST_MS) return json({ ...listCache.body, canMake: canConvertInvoices(me), sureship: { ...(listCache.body.sureship as object), canConnect: isAdmin(me) } });
    if (q.get("fresh") !== "1" && !mine) {
      const saved = await readLatest<Record<string, unknown>>(savedId(key), SAVED_MS);
      if (saved) return json({ ...saved.data, stale: true, savedAt: saved.at, canMake: canConvertInvoices(me), sureship: { ...(saved.data.sureship as object), canConnect: isAdmin(me) } });
    }
    let mailError: string | undefined;
    if (q.get("look") !== "0") await checkPoMail(false).then((r) => { if (r.added) listCache = null; }).catch((e) => { mailError = e instanceof Error ? e.message : String(e); });
    const [pos, mail] = await Promise.all([poList(q.get("hidden") === "1"), mailState()]);
    const sureship = { ...(await sureshipInfo()), url: SURESHIP_URL, canConnect: isAdmin(me) };
    const { poReadOn } = await import("@/lib/poRead");
    const body = { pos, mail: { ...mail, ...(mailError ? { error: mailError } : {}) }, sureship, aiOn: poReadOn() };
    if (!mailError) {
      listCache = { key, at: Date.now(), body };
      await writeResult(savedId(key), String(Date.now()), body);
    }
    return json({ ...body, canMake: canConvertInvoices(me) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't load" }, 502);
  }
}

export async function POST(request: Request) {
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  if (!may(me)) return json({ error: "Not for your account" }, 403);
  listCache = null; // whatever changes, the next list is built fresh
  await dropSaved();
  const maker = canConvertInvoices(me);
  try {
    if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      if (!maker) return json({ error: "Only converter users add POs" }, 403);
      const form = await request.formData();
      const file = form.get("file");
      const quoteId = String(form.get("quoteId") ?? "");
      if (quoteId) {
        if (!ZID.test(quoteId)) return json({ error: "Unknown quotation" }, 400);
        return json({ ok: true, id: await startFromQuote(quoteId, file instanceof File ? file : null, me.name) });
      }
      if (!(file instanceof File)) return json({ error: "Pick a PDF" }, 400);
      return json({ ok: true, id: await addPoUpload(file, me.name) });
    }
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(b.action ?? "");
    if (action === "checkMail") return json({ ok: true, ...(await checkPoMail(true)) });
    if (action === "refreshShips") return json({ ok: true, shipments: (await refreshShipments(true)).length });
    if (action === "sureship") {
      if (!isAdmin(me)) return json({ error: "Admin connects SureShip" }, 403);
      await saveSureship(String(b.email ?? ""), String(b.password ?? ""), me.name);
      return json({ ok: true });
    }
    // Arti (or anyone here) says which of SureShip's stock items one of ours is ("" = not kept there).
    if (action === "ssLink") {
      if (!ZID.test(String(b.itemId ?? "")) || !/^[a-f0-9]{0,24}$/.test(String(b.ssId ?? ""))) return json({ error: "Unknown item" }, 400);
      await linkSs(String(b.itemId), String(b.ssId ?? ""), me.name);
      return json({ ok: true });
    }
    if (action === "fromQuote") {
      if (!maker) return json({ error: "Only converter users start orders" }, 403);
      if (!ZID.test(String(b.estimateId ?? ""))) return json({ error: "Unknown quotation" }, 400);
      return json({ ok: true, id: await startFromQuote(String(b.estimateId), null, me.name) });
    }
    const id = String(b.id ?? "");
    if (!ID.test(id)) return json({ error: "Unknown PO" }, 400);
    if (action === "step") {
      if (!isPoStep(b.step)) return json({ error: "Unknown step" }, 400);
      await markStep(id, b.step, b.undo === true, me.name, b.note);
      return json({ ok: true });
    }
    if (action === "picture") {
      if (!(await isDuePo(id))) return json({ ok: true });
      await savePoPicture(id, typeof b.text === "string" ? b.text.slice(0, 60_000) : null);
      return json({ ok: true });
    }
    // Claude reads one PO (owner, 2 Dec: full PO reading); the page asks for the next. again = "Read again".
    if (action === "aiRead") {
      const ai = await readPoAi(id, b.again === true);
      listCache = null;
      await dropSaved();
      return json({ ok: true, state: ai.state, ...(ai.error ? { readError: ai.error } : {}) });
    }
    if (!maker) return json({ error: "Only converter users change POs" }, 403);
    switch (action) {
      case "customer":
        if (!ZID.test(String(b.customerId ?? ""))) return json({ error: "Pick a customer" }, 400);
        await setCustomer(id, String(b.customerId));
        return json({ ok: true });
      case "newCustomer":
        if (process.env.VERCEL_ENV !== "production") return json({ error: "Only the live site creates customers in Zoho Books" }, 409);
        return json({ ok: true, customer: await newCustomerFor(id, (b.customer ?? {}) as Record<string, unknown>) });
      case "poNumber":
        await setPoNumber(id, b.value);
        return json({ ok: true });
      case "line":
        if (b.itemId !== undefined && b.itemId !== "" && !ZID.test(String(b.itemId))) return json({ error: "Unknown item" }, 400);
        await saveLine(id, { lineId: typeof b.lineId === "string" ? b.lineId : undefined, text: b.text, qty: b.qty, rate: b.rate, itemId: b.itemId, remove: b.remove === true }, me.name);
        return json({ ok: true });
      case "createItem":
        if (typeof b.lineId !== "string") return json({ error: "Unknown line" }, 400);
        return json({ ok: true, ...(await createItemForLine(id, b.lineId, { name: b.name, rate: b.rate, gst: b.gst, service: b.service, hsn: b.hsn }, me.name)) });
      case "pickQuote":
        if (!ZID.test(String(b.estimateId ?? ""))) return json({ error: "Pick a quotation" }, 400);
        await pickQuote(id, String(b.estimateId), me.name);
        return json({ ok: true });
      case "dropQuote":
        await dropQuote(id);
        return json({ ok: true });
      case "makeQuote":
        return json({ ok: true, ...(await makeQuote(id, b.send === true, me)) });
      case "confirmCustomer":
        await confirmCustomer(id, me.name);
        return json({ ok: true });
      case "emailPi": {
        if (process.env.VERCEL_ENV !== "production") return json({ error: "Only the live site sends email" }, 409);
        const { readPiEmailFields } = await import("@/lib/performaRules");
        const m = readPiEmailFields(b);
        if ("error" in m) return json({ error: m.error }, 400);
        await emailPoPi(id, m, me.name);
        console.log("[logistics po] " + me.name + " emailed the PI of " + id);
        return json({ ok: true });
      }
      case "makePi": {
        // No finance person known for the customer (owner, 2 Dec: required on PIs): 409 with what the box needs.
        const r = await makePi(id, me, b.finance);
        return "needFinance" in r ? json(r, 409) : json({ ok: true, ...r });
      }
      case "hide":
        await hidePo(id, b.hide !== false, me.name);
        return json({ ok: true });
      case "reread":
        await rereadPo(id);
        return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Something went wrong" }, 400);
  }
}

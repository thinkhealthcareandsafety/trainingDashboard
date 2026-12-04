import { ROUTE_PIECES, isWarmCall, warmUp } from "@/lib/warm";
import { signedInMember, unauthorized } from "@/lib/auth";
import { canConvertInvoices, canPairDscSigner, isAdmin } from "@/lib/roles";
import { partPdf, zohoEwayPdf, attachExtra, attachFoundPo, attachPdf, attachSigned, mergeAttachments, checkInvoiceSign, converterData, draftInvoiceSign, mergedInvoicePdf, removeExtra, setEway, setPoForPi, setSigner, signedInvoicePdf, signerOf, startInvoiceSign } from "@/lib/invoiceConverter";
import { connectSign, signInfo } from "@/lib/zohoSign";
import { checkAgain, isDue, poFileFor, poLog, poLogFile, savePageText, scanPoFolder } from "@/lib/poFolder";
import { goodWdId, workdriveOpen } from "@/lib/workdrive";
import { attachPiPo, attachToPi, attachToPiById, piFiles, piFilesById, piMerged, piPdf, removePiFile, setPiPo } from "@/lib/piFiles";
import { partsFrom } from "@/lib/invoiceConverterRules";
import { failJob, finishJob, jobStatus, nextJob, pairSigner, queueJob, signerByKey, signerState } from "@/lib/dscJobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * The Invoice Converter (owner, 17 Nov). Full access and logistics only.
 *  GET                         — every customer with their invoices (PO, e-way bill, signing), Zoho Sign's connection, your signer details
 *  GET ?signed=<invoice id>    — the signed PDF (once Zoho Sign says completed)
 *  GET ?ewayPdf=<invoice id>   — Zoho's own e-way bill PDF (an e-way bill made in Zoho), read live, to open
 *  GET ?view=<invoice id>&part=invoice|po|eway — the invoice, PO or e-way bill PDF on its own, to look at
 *  GET ?merged=<invoice id>&parts=invoice,po,eway,others,pi,pifiles — those, in that order, as one PDF, unsigned (with=po,others = older form)
 *  GET ?po=<WorkDrive file>&id=<invoice> — a PO PDF found for that invoice, to look at (only one that carries its PO number)
 *  POST { action: "scanPo" }                       — read the new PDFs in the WorkDrive PO folder; { files, left, due, … } (ask again while left > 0)
 *  GET ?poLog                                      — the log of the PO folder's PDFs
 *  GET ?poView=<WorkDrive file>                    — a PDF of the log to look at (only one that reads like an order)
 *  POST { action: "checkPo", files }               — PDFs already read, compared again (up to 40); their log lines
 *  GET ?scan=<WorkDrive file>                      — a PDF whose picture is to be read (one of `due`, nothing else)
 *  POST { action: "pageText", file, text }         — the words the browser read on it (text null = it couldn't)
 *  POST { action: "usePo", id, file }              — the found PO PDF attached to the invoice in Zoho
 *  POST { action: "po", id, value }                — the Purchase Order Number, on every invoice of the same PI
 *  POST multipart { id, which: "po" | "eway", file, value? } — a PDF attached in Zoho (a PO: to every invoice of the same PI; value = the PO number typed with it; replace=1 deletes the old one first)
 *  POST multipart { id, which: "extra", file }  — any other file attached to the invoice in Zoho under its own name
 *  POST multipart { id, which: "signed", file } — the PDF signed with the DSC token on the owner's PC (dsc-signer), put on the invoice as "Invoice <n> signed.pdf"
 *  GET ?signed=<invoice id> also gives that DSC-signed copy
 *  POST { action: "eway", id, value }              — an e-way bill number typed in (kept here; Zoho invoices have no field for it)
 *  POST { action: "signer", email, name }          — your email and full name for Zoho Sign (once)
 *  POST { action: "draft", id }                    — merge and make a Zoho Sign "Sign yourself" draft with the boxes placed (never signed / sent here); its Zoho Sign page
 *  POST { action: "sign", id }                   — merge the invoice + PO + e-way bill PDFs and open Zoho Sign's signing page
 *  POST { action: "check", id }                    — how the signing stands
 *  POST { action: "connectSign", code, clientId?, clientSecret? } — Admin: connect Zoho Sign once
 * The invoice's PI (owner, 28 Nov; src/lib/piFiles.ts):
 *  GET ?mergeFiles=<invoice id>                    — the attachments to tick one by one (the invoice's, then its PI's; same names once)
 *  GET ?piFiles=<invoice id>                       — its PI's number and the files on the PI
 *  GET ?piPdf=<invoice id>&with=others             — the PI's PDF (with: followed by its attachments)
 *  POST multipart { id, which: "pi", file }        — any file put on the PI in Zoho
 * PIs on their own (owner, 28 Nov: every PI is listed, its invoices inside it):
 *  GET ?piMergeFiles=<PI id>                       — the files on the PI
 *  GET ?piMerged=<PI id>&parts=pi,doc:<id>,inv:<id> — the PI, its files and its invoices, in that order, as one PDF
 *  POST { action: "piPo", so, value }              — the PO number on the PI and every invoice made from it
 *  POST multipart { so, which: "piPo", file, value? } — the PO PDF on the PI (and on its invoices without one)
 *  POST multipart { so, which: "piFile", file }    — any file on the PI
 * Signing with the DSC token from anyone's login (owner, 28 Nov; src/lib/dscJobs.ts):
 *  POST { action: "dscSign", id, parts }           — queue the merged PDF (parts in order, as ?merged) for the signer PC; { job, signer }
 *  GET ?dscJob=<job>                               — how it stands: waiting / signing / done / failed
 *  POST { action: "dscPair" }                      — Sumit or Admin: a new key for the signer PC (the page hands it to the PC's signer)
 *  The signer PC (header x-dsc-key, no login):
 *  GET ?dscNext                                    — the next PDF to sign (headers x-job, x-sign-at, x-reason), 204 = none
 *  POST multipart { job, file }                    — the signed PDF; put on the invoice in Zoho
 *  POST { action: "dscFail", job, error }          — it couldn't sign
 */
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const ID = /^\d{6,25}$/;

/** The signer PC's own calls (its key, no login), or null when it isn't one. */
async function signerCall(request: Request): Promise<Response | null> {
  const key = request.headers.get("x-dsc-key");
  if (key === null) return null;
  if (!(await signerByKey(key, decodeURIComponent(request.headers.get("x-dsc-cert") ?? "")))) return json({ error: "This signer isn't connected (or was replaced). Connect it again from the Invoice Converter." }, 401);
  try {
    if (request.method === "GET") {
      if (!new URL(request.url).searchParams.has("dscNext")) return json({ error: "Unknown" }, 400);
      const j = await nextJob();
      if (!j) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
      const s = j.spot;
      return new Response(Buffer.from(j.bytes), { headers: { "content-type": "application/pdf", "cache-control": "no-store", "x-job": j.id, "x-sign-at": `${s.page},${s.x},${s.y},${s.w},${s.h}`, "x-reason": encodeURIComponent(j.reason) } });
    }
    if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const f = await request.formData();
      const job = String(f.get("job") ?? ""), file = f.get("file");
      if (!/^[a-f0-9]{24}$/.test(job) || !(file instanceof File)) return json({ error: "No signed PDF for a job" }, 400);
      return json(await finishJob(job, file));
    }
    const b = (await request.json().catch(() => null)) as { action?: string; job?: unknown; error?: unknown } | null;
    if (b?.action === "dscFail" && typeof b.job === "string" && /^[a-f0-9]{24}$/.test(b.job)) { await failJob(b.job, String(b.error ?? "")); return json({ ok: true }); }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't do that" }, 502);
  }
}

export async function GET(request: Request) {
  if (isWarmCall(request)) return Response.json(await warmUp(ROUTE_PIECES["invoice-converter"])); // keep-warm (warm.ts): before sign-in
  const fromSigner = await signerCall(request);
  if (fromSigner) return fromSigner;
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  if (!canConvertInvoices(me)) return json({ error: "Not for your account" }, 403);
  try {
    const q = new URL(request.url).searchParams, view = q.get("poView"), po = view ?? q.get("po");
    if (po) {
      if (!goodWdId(po) || (!view && !ID.test(q.get("id") ?? ""))) return json({ error: "Unknown file" }, 400);
      const name = view ? await poLogFile(po) : (await poFileFor(q.get("id")!, po)).name;
      const res = await workdriveOpen(po);
      // Passed on as it arrives: a whole answer over 4.5 MB would be refused by the host.
      return new Response(res.body, { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
    }
    if (q.has("poLog")) return json(await poLog());
    const scan = q.get("scan");
    if (scan) {
      if (!goodWdId(scan) || !(await isDue(scan))) return json({ error: "Unknown file" }, 404);
      const res = await workdriveOpen(scan);
      return new Response(res.body, { headers: { "content-type": "application/pdf", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
    }
    const merged = q.get("merged");
    if (merged) {
      if (!ID.test(merged)) return json({ error: "Unknown invoice" }, 400);
      // parts=pi,invoice,po: what goes in, in that order (owner, 28 Nov); the older with=po,others still works.
      const f = await mergedInvoicePdf(merged, partsFrom(q.get("parts"), q.get("with")));
      // x-sign-at / x-invoice: where the DSC signer puts its stamp and the invoice number for its "Reason" (owner, 27 Nov).
      const s = f.spot;
      return new Response(Buffer.from(f.bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, no-store", "x-skipped": encodeURIComponent(f.skipped.join(", ")), "x-sign-at": `${s.page},${s.x},${s.y},${s.w},${s.h}`, "x-invoice": encodeURIComponent(f.number) } });
    }
    const pmf = q.get("piMergeFiles");
    if (pmf) return ID.test(pmf) ? json(await piFilesById(pmf)) : json({ error: "Unknown PI" }, 400);
    const pm = q.get("piMerged");
    if (pm) {
      if (!ID.test(pm)) return json({ error: "Unknown PI" }, 400);
      const order = [...new Set((q.get("parts") ?? "pi").split(",").map((x) => x.trim().toLowerCase()))].filter((x) => x === "pi" || /^(doc|inv):\d{6,25}$/.test(x));
      const f = await piMerged(pm, order.length ? order : ["pi"]);
      return new Response(Buffer.from(f.bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, no-store", "x-skipped": encodeURIComponent(f.skipped.join(", ")) } });
    }
    const mf = q.get("mergeFiles");
    if (mf) return ID.test(mf) ? json(await mergeAttachments(mf)) : json({ error: "Unknown invoice" }, 400);
    const piInv = q.get("piFiles");
    if (piInv) return ID.test(piInv) ? json(await piFiles(piInv)) : json({ error: "Unknown invoice" }, 400);
    const piPdfInv = q.get("piPdf");
    if (piPdfInv) {
      if (!ID.test(piPdfInv)) return json({ error: "Unknown invoice" }, 400);
      const f = await piPdf(piPdfInv, /\bothers\b/.test(q.get("with") ?? ""));
      return new Response(Buffer.from(f.bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, no-store", "x-skipped": encodeURIComponent(f.skipped.join(", ")) } });
    }
    const job = q.get("dscJob");
    if (job) {
      if (!/^[a-f0-9]{24}$/.test(job)) return json({ error: "Unknown job" }, 400);
      const st = await jobStatus(job);
      return st ? json(st) : json({ error: "Unknown job" }, 404);
    }
    const look = q.get("view");
    if (look) {
      const part = q.get("part");
      if (!ID.test(look) || (part !== "invoice" && part !== "po" && part !== "eway")) return json({ error: "Unknown file" }, 400);
      const f = await partPdf(look, part);
      return new Response(Buffer.from(f.bytes), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, no-store" } });
    }
    const ewb = q.get("ewayPdf");
    if (ewb) {
      if (!ID.test(ewb)) return json({ error: "Unknown invoice" }, 400);
      const f = await zohoEwayPdf(ewb);
      if (!f) return json({ error: "Zoho has no e-way bill PDF for this invoice (it wasn't made in Zoho)." }, 404);
      return new Response(Buffer.from(f.bytes), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, no-store" } });
    }
    const signed = new URL(request.url).searchParams.get("signed");
    if (signed) {
      if (!ID.test(signed)) return json({ error: "Unknown invoice" }, 400);
      const f = await signedInvoicePdf(signed);
      if (!f) return json({ error: "Not signed yet." }, 409);
      return new Response(Buffer.from(f.bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, no-store" } });
    }
    const [data, sign, signer, dsc] = await Promise.all([converterData(), signInfo(), signerOf(me.id), signerState()]);
    return json({ ...data, sign: { connected: Boolean(sign), canConnect: isAdmin(me), signer: signer ? { email: signer.email, name: signer.name } : null }, dsc: { ...dsc, canPair: canPairDscSigner(me) } });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't read the invoices" }, 502);
  }
}

export async function POST(request: Request) {
  const fromSigner = await signerCall(request);
  if (fromSigner) return fromSigner;
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  if (!canConvertInvoices(me)) return json({ error: "Not for your account" }, 403);
  try {
    if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const f = await request.formData();
      const id = String(f.get("id") ?? "");
      const file = f.get("file");
      if (f.get("which") === "extra") {
        if (!ID.test(id) || !(file instanceof File)) return json({ error: "Pick a file for an invoice" }, 400);
        return json(await attachExtra(id, file));
      }
      const so = String(f.get("so") ?? "");
      if (f.get("which") === "piPo" || f.get("which") === "piFile") {
        if (!ID.test(so) || !(file instanceof File)) return json({ error: "Pick a file for a PI" }, 400);
        if (f.get("which") === "piFile") return json(await attachToPiById(so, file));
        const value = f.get("value");
        return json(await attachPiPo(so, file, typeof value === "string" ? value.slice(0, 100) : undefined));
      }
      if (f.get("which") === "pi") {
        if (!ID.test(id) || !(file instanceof File)) return json({ error: "Pick a file for an invoice's PI" }, 400);
        return json(await attachToPi(id, file));
      }
      if (f.get("which") === "signed") {
        if (!ID.test(id) || !(file instanceof File)) return json({ error: "No signed PDF for an invoice" }, 400);
        return json(await attachSigned(id, file));
      }
      const which = f.get("which") === "eway" ? "eway" : "po";
      if (!ID.test(id) || !(file instanceof File)) return json({ error: "Pick a PDF for an invoice" }, 400);
      const value = f.get("value");
      return json(await attachPdf(id, which, file, typeof value === "string" ? value.slice(0, 100) : undefined, f.get("replace") === "1"));
    }
    const b = (await request.json().catch(() => null)) as { action?: string; id?: unknown; value?: unknown; file?: unknown; files?: unknown; text?: unknown; email?: unknown; name?: unknown; code?: unknown; clientId?: unknown; clientSecret?: unknown; with?: unknown; parts?: unknown; so?: unknown } | null;
    const id = String(b?.id ?? "");
    if (b?.action === "removePiFile") {
      const so = String(b.so ?? ""), doc = String(b.value ?? "");
      return ID.test(so) && ID.test(doc) ? json(await removePiFile(so, doc)) : json({ error: "Unknown PI file" }, 400);
    }
    if (b?.action === "removeExtra") return ID.test(id) ? json(await removeExtra(id, b.name)) : json({ error: "Unknown invoice" }, 400);
    if (b?.action === "signer") return json(await setSigner(me.id, { email: b.email, name: b.name }));
    if (b?.action === "piPo") {
      const so = String(b.so ?? "");
      return ID.test(so) ? json(await setPiPo(so, b.value)) : json({ error: "Unknown PI" }, 400);
    }
    if (b?.action === "dscPair") {
      if (!canPairDscSigner(me)) return json({ error: "Only Sumit or Admin connects the signer PC" }, 403);
      return json(await pairSigner(me.name));
    }
    if (b?.action === "connectSign") {
      if (!isAdmin(me)) return json({ error: "Only Admin connects Zoho Sign" }, 403);
      return json(await connectSign({ code: String(b.code ?? ""), clientId: b.clientId ? String(b.clientId) : undefined, clientSecret: b.clientSecret ? String(b.clientSecret) : undefined }, me.name));
    }
    if (b?.action === "scanPo") {
      const r = await scanPoFolder(4_000); // short, so the log's lines come as they are read
      return json({ ...r, log: r.read.length ? await poLog(r.read) : null });
    }
    if (b?.action === "checkPo") {
      const files = Array.isArray(b.files) ? b.files.filter(goodWdId).slice(0, 40) : [];
      return json({ log: await checkAgain(files) });
    }
    if (b?.action === "pageText") {
      if (!goodWdId(b.file) || (b.text !== null && typeof b.text !== "string")) return json({ error: "Unknown file" }, 400);
      const ids = await savePageText(b.file, b.text === null ? null : b.text.slice(0, 60_000));
      return json({ ok: true, log: ids.length ? await poLog(ids) : null });
    }
    if (!ID.test(id)) return json({ error: "Unknown invoice" }, 400);
    if (b?.action === "usePo") return goodWdId(b.file) ? json(await attachFoundPo(id, b.file)) : json({ error: "Unknown file" }, 400);
    if (b?.action === "po") return json(await setPoForPi(id, b.value));
    if (b?.action === "eway") return json(await setEway(id, b.value));
    if (b?.action === "check") return json({ status: await checkInvoiceSign(id) });
    if (b?.action === "dscSign") {
      const f = await mergedInvoicePdf(id, partsFrom(typeof b.parts === "string" ? b.parts : null, typeof b.with === "string" ? b.with : "") ?? ["invoice"]);
      return json({ ...(await queueJob({ invoiceId: id, number: f.number, title: f.name, spot: f.spot, bytes: f.bytes, by: me.name })), skipped: f.skipped });
    }
    if (b?.action === "draft") return json(await draftInvoiceSign(id));
    if (b?.action === "sign") {
      const signer = await signerOf(me.id);
      if (!signer) return json({ error: "Add your email and full name for Zoho Sign first." }, 409);
      const host = new URL(request.url).origin;
      return json(await startInvoiceSign(id, { name: signer.name, email: signer.email }, me.name, host));
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't do that" }, 502);
  }
}

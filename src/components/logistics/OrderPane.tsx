"use client";

import { useEffect, useState } from "react";
import type { PoView } from "@/lib/poIntakeServer";
import { PO_STEPS, needsCustomerCheck, orderShipState, orderStage, stepOf, stockNote, waitTone, waitingDays, type OrderStage, type PoStep } from "@/lib/poIntake";
import { zohoUrl } from "@/lib/zohoLinks";
import { API, Busy, CustomerRow, Lines, PiEmail, PoInFull, QuoteAndPi, type Shared, ShipTo, field, foundBy, mainBtn, post, when } from "./parts";
import { SureshipTimeline } from "./SureshipTimeline";
import { isNeedFinance, useFinancePick } from "../FinancePicker";

/*
 * One order (owner, 30 Nov: "see all POs, their progress and not too many details"). Top to bottom: who and which PO,
 * the 5-stage progress, ONE "Next" card (what to do now), then folded sections (items, quote & PI, packing steps) and
 * SureShip's timeline once it ships.
 */

const STRIP = ["New PO", "PI made", "Packing", "Shipping", "Delivered"];
/** Which of the five the order is at. */
function stripAt(po: PoView, stage: OrderStage): number {
  if (stage === "new") return 0;
  if (stage === "packing") return PO_STEPS.slice(1).some((s) => po.steps[s.key]) ? 2 : 1;
  return stage === "delivered" ? 4 : 3;
}

export function Progress({ at, bad, small = false }: { at: number; bad?: boolean; small?: boolean }) {
  return (
    <ol className={`flex items-center ${small ? "gap-0.5" : "gap-1"}`} aria-label={`At: ${STRIP[at]}`}>
      {STRIP.map((label, n) => (
        <li key={label} className="flex items-center gap-1" title={label}>
          {n > 0 && <span className={`h-px ${small ? "w-1.5" : "w-4"} ${n <= at ? "bg-low" : "bg-line"}`} aria-hidden />}
          <span className={`rounded-full ${small ? "size-2" : "size-2.5"} ${n < at ? "bg-low" : n === at ? (bad ? "bg-high" : at === 4 ? "bg-low" : "bg-brand") : "bg-line"}`} aria-hidden />
          {!small && <span className={`whitespace-nowrap text-[12.5px] ${n === at ? "font-semibold text-ink" : n < at ? "text-ink-2" : "text-muted"}`}>{label}</span>}
        </li>
      ))}
    </ol>
  );
}

function Fold({ title, summary, open: openAtFirst = false, children }: { title: string; summary: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(openAtFirst);
  return (
    <section className="border-t border-line/70 pt-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="-mx-2 flex w-[calc(100%+16px)] items-baseline gap-3 rounded-lg px-2 py-1 text-left hover:bg-surface-2/70">
        <span className="inline-flex w-[120px] shrink-0 items-center gap-1 text-[12.5px] font-semibold text-ink-2">
          <svg viewBox="0 0 16 16" width="12" height="12" className={`shrink-0 transition ${open ? "rotate-90" : ""}`} aria-hidden><path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {title}
        </span>
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">{summary}</span>
      </button>
      {open && <div className="mt-2">{children}</div>}
    </section>
  );
}

export function OrderPane({ po, canMake, needItems, items, onChange, sureshipUrl }: { po: PoView; sureshipUrl: string } & Shared) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [menu, setMenu] = useState(false);
  const finance = useFinancePick();
  const act = async (what: string, body: Record<string, unknown>, error?: string): Promise<Record<string, unknown> | null> => {
    // Make the PI: one box with what happens and the Finance person dropdown first (owner, 3 Dec).
    if (body.action === "makePi" && !body.finance) {
      const f = await finance.pick({
        customerId: po.customerId, customer: po.customerName ?? "the customer", title: `Make the PI for ${po.customerName ?? "the customer"}`, button: "Make the PI", error,
        intro: <p>From {po.quote?.number ?? "the quotation"}{po.poNumber ? `, with PO ${po.poNumber}` : ""}{po.hasPdf ? " and the PO's PDF attached" : ""}.</p>,
      });
      return f ? act(what, { ...body, finance: f }) : null;
    }
    setBusy(what); setErr("");
    const j = await post({ id: po._id, ...body });
    setBusy("");
    if (isNeedFinance(j)) return act(what, { ...body, finance: undefined }, j.error ?? "Pick their finance person");
    if (j.error) { setErr(String(j.error)); return null; }
    await onChange();
    return j;
  };
  const [poNo, setPoNo] = useState(po.poNumber);
  useEffect(() => setPoNo(po.poNumber), [po.poNumber]);
  const stage = orderStage(po);
  const at = stripAt(po, stage);
  const src = po.source;
  const doneSteps = PO_STEPS.filter((s) => po.steps[s.key]);
  return (
    <article className="space-y-4 px-5 py-5 sm:px-6">
      {finance.box}
      {/* Who and which PO */}
      <div className="space-y-1.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1"><CustomerRow po={po} canMake={canMake} onPick={(customerId) => act("customer", { action: "customer", customerId })} onNew={async (customer) => { const j = await post({ id: po._id, action: "newCustomer", customer }); if (!j.error) await onChange(); return j as { ok?: boolean; error?: string; customer?: { id: string; name: string } }; }} /></div>
          {canMake && (
            <div className="relative shrink-0">
              <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="More" className="press grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink">⋯</button>
              {menu && (
                <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl bg-surface py-1 shadow-pop" onMouseLeave={() => setMenu(false)}>
                  {src.kind !== "zoho" && <button type="button" onClick={() => { setMenu(false); void act("reread", { action: "reread" }); }} className="block w-full px-3 py-2 text-left text-[13px] text-ink hover:bg-surface-2">Read the PO file again</button>}
                  {src.kind !== "zoho" && po.ai && po.ai.state !== "due" && <button type="button" onClick={() => { setMenu(false); void act("ai", { action: "aiRead", again: true }); }} className="block w-full px-3 py-2 text-left text-[13px] text-ink hover:bg-surface-2">Read it fully again (Claude)</button>}
                  <button type="button" onClick={() => { setMenu(false); if (po.hidden || confirm("Remove this order from the list? (Removed brings it back.)")) void act("hide", { action: "hide", hide: !po.hidden }); }} className="block w-full px-3 py-2 text-left text-[13px] text-high hover:bg-high-bg">{po.hidden ? "Bring back" : "Remove from the list"}</button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          <span className="inline-flex items-center gap-1">
            <span className="text-muted">PO</span>
            {canMake ? (
              <input value={poNo} onChange={(e) => setPoNo(e.target.value)} onBlur={() => { if (poNo.trim() !== po.poNumber) void act("po", { action: "poNumber", value: poNo }); }} placeholder="number" aria-label="PO number"
                className="num h-7 w-[170px] rounded-md border border-transparent bg-transparent px-1.5 font-semibold text-ink hover:border-line focus:border-brand focus:bg-surface focus:outline-none" />
            ) : <span className="num font-semibold text-ink">{po.poNumber || "—"}</span>}
          </span>
          {po.pi && <a href={zohoUrl("salesorder", po.pi.id)} target="_blank" rel="noreferrer" className="num font-semibold text-brand hover:underline">{po.pi.number}</a>}
          {po.quote && <a href={zohoUrl("estimate", po.quote.id)} target="_blank" rel="noreferrer" className="num text-ink-2 hover:underline">{po.quote.number}</a>}
          {src.kind !== "zoho" && <a href={po.hasPdf ? `${API}?pdf=${po._id}` : `${API}?text=${po._id}`} target="_blank" rel="noreferrer" className="text-brand hover:underline">PO file</a>}
          <span className="text-muted">{src.kind === "mail" ? `from ${src.from} · ${when(src.at)}` : src.kind === "zoho" ? "from Zoho Books" : `added by ${src.by}`}</span>
          {/* Only while the browser will read it (OrdersView): once the PO is read in full, it never is (5 Dec test: stuck). */}
          {po.look === "due" && po.hasPdf && po.ai?.state !== "due" && po.ai?.state !== "done" && <span className="rounded-full bg-info-bg px-2 py-0.5 text-[12px] font-semibold text-info">Scan, reading…</span>}
          {(po.ai?.state === "due" || busy === "ai") && <span className="rounded-full bg-info-bg px-2 py-0.5 text-[12px] font-semibold text-info">Reading the PO…</span>}
        </div>
        <FromPo po={po} />
      </div>

      {/* The PO in full: the email, every detail read off it, the file on the page (5 Dec, Jasmeet) */}
      {src.kind !== "zoho" && (
        <Fold title="The PO" summary={[src.kind === "mail" ? src.subject || "Email" : src.kind === "quote" ? "Started from a quotation" : "Added by hand", po.hasPdf ? po.fileName : "", po.ai?.state === "done" && po.ai.read?.lines.length ? po.ai.read.lines.length + (po.ai.read.lines.length === 1 ? " line" : " lines") : ""].filter(Boolean).join(" · ")} open={!po.pi}>
          <PoInFull po={po} />
        </Fold>
      )}

      <Progress at={at} bad={stage === "attention"} />

      {/* The one thing to do now */}
      <Next po={po} stage={stage} canMake={canMake} act={act} busy={busy} />

      <Lines po={po} canMake={canMake} needItems={needItems} items={items} act={act} busy={busy} />

      {stage !== "new" && (
        <Fold title="Quote & PI" summary={[po.quote ? `From ${po.quote.number}` : "", po.pi ? `PI ${po.pi.number}` : "", po.pi ? (po.pi.poAttached ? "PO file on the PI ✓" : "PO file not on the PI") : ""].filter(Boolean).join(" · ")}>
          <QuoteAndPi po={po} canMake={canMake} act={act} busy={busy} />
        </Fold>
      )}

      {po.pi && (
        <Fold title="Packing steps" summary={`${doneSteps.length - 1} of ${PO_STEPS.length - 1} done`}>
          <ul className="space-y-1 text-[13px]">
            {PO_STEPS.map((s) => {
              const m = po.steps[s.key];
              return (
                <li key={s.key} className={m ? "text-ink" : "text-muted"}>
                  <span className={m ? "font-semibold text-low" : ""}>{m ? "✓" : "○"}</span> {s.label}
                  {m && <span className="text-muted"> · {m.by} · {when(m.at)}{m.note ? ` · ${m.note}` : ""}</span>}
                </li>
              );
            })}
          </ul>
        </Fold>
      )}

      {po.ships.length > 0 && (
        <section className="border-t border-line/70 pt-3">
          <p className="mb-2 text-[12.5px] font-semibold text-ink-2">SureShip</p>
          <SureshipTimeline ships={po.ships} url={sureshipUrl} />
        </section>
      )}

      {err && <p className="rounded-xl bg-high-bg px-4 py-2.5 text-[13px] text-high">{err}</p>}
    </article>
  );
}

/* ---------------- Next: what to do now ---------------- */

function Next({ po, stage, canMake, act, busy }: { po: PoView; stage: OrderStage; canMake: boolean; act: (what: string, body: Record<string, unknown>) => Promise<Record<string, unknown> | null>; busy: string }) {
  const card = (tone: "brand" | "amber" | "red" | "green" | "blue", title: string, children?: React.ReactNode) => (
    <section className={`rounded-xl px-4 py-3.5 ${tone === "red" ? "bg-high-bg" : tone === "amber" ? "bg-medium-bg" : tone === "green" ? "bg-low-bg" : tone === "blue" ? "bg-info-bg" : "bg-brand-soft"}`}>
      <p className={`text-[14px] font-semibold ${tone === "red" ? "text-high" : tone === "green" ? "text-low" : "text-ink"}`}>{title}</p>
      {children && <div className="mt-2 space-y-2">{children}</div>}
    </section>
  );

  if (stage === "new") {
    if (!po.customerId) return card("amber", "Next: pick the customer", <p className="text-[13px] text-ink-2">Use “Pick the customer” at the top. Then their quotations show here.</p>);
    // An emailed PO: someone checks the customer first (5 Dec, Jasmeet: "we will know by the GST matching").
    if (needsCustomerCheck(po)) return card(po.customerHow === "gst" ? "brand" : "amber", "Next: confirm the customer", (
      <>
        <p className="text-[13px] text-ink-2">{foundBy(po)}</p>
        {canMake && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void act("confirm", { action: "confirmCustomer" })} disabled={!!busy} className={mainBtn}>{busy === "confirm" ? <Busy text="Saving…" /> : "Yes, it's " + (po.customerName ?? "them")}</button>
            <span className="text-[12.5px] text-muted">Not them? Click “Change” next to the name at the top.</span>
          </div>
        )}
      </>
    ));
    return card("brand", po.quote ? "Next: make the PI" : "Next: pick their quotation, or make one from this PO", <QuoteAndPi po={po} canMake={canMake} act={act} busy={busy} />);
  }

  if (stage === "packing") {
    const step = stepOf(po.steps) as PoStep;
    const label = PO_STEPS.find((x) => x.key === step)?.label ?? step;
    const wait = waitingDays(po.steps), tone = waitTone(wait);
    const last = [...PO_STEPS].reverse().find((s) => po.steps[s.key] && s.key !== "received");
    return card(tone === "red" ? "red" : tone === "amber" ? "amber" : "brand", `Next: ${label}${tone ? ` · waiting ${wait} days` : ""}`, (
      <>
        {canMake && po.pi && !po.pi.emailed && po.source.kind !== "zoho" && (
          <div className="flex flex-wrap items-center gap-2"><span className="text-[13px] text-ink-2">PI {po.pi.number} is made.</span><PiEmail po={po} act={act} busy={busy} main /></div>
        )}
        {step === "address" && po.customerId && <ShipTo po={po} />}
        <StepForm key={step} step={step} label={label} po={po} busy={busy === `step:${step}`} onDone={(note) => void act(`step:${step}`, { action: "step", step, note })} />
        {last && <button type="button" onClick={() => void act(`step:${last.key}`, { action: "step", step: last.key, undo: true })} disabled={!!busy} className="text-[12.5px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline">Undo “{last.label}”</button>}
      </>
    ));
  }

  const o = orderShipState(po.ships);
  if (stage === "attention") return card("red", `Needs attention: ${o?.why ?? ""}`, <p className="text-[13px] text-ink-2">SureShip is tracking it; open the shipment there to follow it up.</p>);
  if (stage === "delivered") {
    if (!po.ships.length) return card("green", "Done — invoiced in Zoho Books (no SureShip shipment found)");
    return po.ships.every((x) => x.notices?.delivered)
      ? card("green", "Delivered — SureShip told the customer and sent the thank-you")
      : card("amber", "Delivered — but SureShip's thank-you (delivered) message wasn't sent", <p className="text-[13px] text-ink-2">Open the shipment in SureShip to send it.</p>);
  }
  return card("blue", po.ships.length ? `On its way · ${o?.why ?? ""}` : "Handed over — waiting for it to show in SureShip", <p className="text-[13px] text-ink-2">{po.ships.length ? "SureShip sends the customer the updates by itself." : "It shows up once SureShip has a shipment with this PI or its invoice number."}</p>);
}

function StepForm({ step, label, po, busy, onDone }: { step: PoStep; label: string; po: PoView; busy: boolean; onDone: (note: string) => void }) {
  const [note, setNote] = useState(step === "stock" ? stockNote(po.lines) : "");
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); onDone(note); }}>
      <input className={`${field} min-w-0 flex-1 bg-surface sm:max-w-md`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300}
        placeholder={step === "packing" ? "Note (optional): boxes, weight…" : step === "courier" ? "Note (optional): courier, pickup time…" : "Note (optional)"} />
      <button type="submit" disabled={busy} className={mainBtn}>{busy ? <Busy text="Saving…" /> : `Done: ${label}`}</button>
    </form>
  );
}

/**
 * What Claude read off the PO (owner, 2 Dec: customer, GST number, item – price, payment terms) and what doesn't match
 * Zoho: the GST number against the customer's, prices against the picked quotation's. Little text; only what matters.
 */
function FromPo({ po }: { po: PoView }) {
  const r = po.ai?.state === "done" ? po.ai.read : undefined;
  if (!r) return po.ai?.state === "failed" ? <p className="text-[12.5px] text-muted">Couldn&apos;t read the whole PO ({po.ai.error}).</p> : null;
  // The free pattern reading finds no buyer name; it shows what it found and stays quiet about the rest.
  if (po.ai?.by === "patterns" && !r.buyer.gstin && !r.paymentTerms && r.total === null) return null;
  const c = po.check;
  const warn = "rounded-md bg-medium-bg px-2 py-1 text-[12.5px] text-medium";
  return (
    <div className="space-y-1.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {r.buyer.name && <span><span className="text-muted">Buyer</span> <span className="text-ink">{r.buyer.name}</span></span>}
        {r.buyer.gstin
          ? <span><span className="text-muted">GST</span> <span className="num text-ink">{r.buyer.gstin}</span>{!c?.gst && po.customerGst ? <span className="text-low"> ✓ matches Zoho</span> : null}</span>
          : <span className="text-muted">No GST number on the PO</span>}
        {r.total !== null && <span><span className="text-muted">Total</span> <span className="num text-ink">₹{r.total.toLocaleString("en-IN")}</span></span>}
      </div>
      <p><span className="text-muted">Payment</span> <span className="text-ink">{r.paymentTerms || "not mentioned on the PO"}</span></p>
      {r.remarks && <p className="text-ink-2"><span className="text-muted">Remarks</span> {r.remarks}</p>}
      {c?.gst && <p className={warn}>GST number differs: the PO says {c.gst.po}, Zoho has {c.gst.zoho} for this customer.</p>}
      {c?.prices.map((x, i) => <p key={i} className={warn}>{x.text}: PO price ₹{x.po.toLocaleString("en-IN")}, quotation ₹{x.quote.toLocaleString("en-IN")}</p>)}
    </div>
  );
}

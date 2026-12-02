"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Member } from "@/lib/types";
import { type CardView, KIND_LABEL, cardLabel, FULFIL_LABEL, STAGE_RANK, buildAedBoard, fmtStamp, buildFulfillmentBoard, buildBoard, cardCustomers, cardDue, customerAliases, customerContacts, customerNameKeys, fmtMonth, isCustomerCard, mergeCandidates, peopleOf, zohoNotices } from "@/lib/pipeline";
import { LOGI_COLUMN_LABEL, buildLogisticsBoard } from "@/lib/logistics";
import { type BoardKind, boardsFor, hasFullAccess, isAdmin } from "@/lib/roles";
import { fmtDate, fmtINR } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { useSession } from "@/lib/session";
import { Avatar, Modal, Segmented, btn, inputCls } from "./ui";
import { HeaderTools } from "./AppShell";
import { AedCardModal } from "./followups/AedModal";
import { useAedInvoices, usePipeline, useSalesData } from "./followups/useBoards";
import { SALES_COLUMN, buildSalesBoard, fireDeals, isSaleCard, mergeAllSteps, overdueCards, splitForBoard } from "@/lib/sales";
import { docStatus } from "@/lib/docStatus";
import { SalesModal } from "./followups/SalesModal";
import { FulfillmentModal } from "./followups/FulfillmentModal";
import { StatePill } from "./followups/FulfilCerts";
import { LogiAedModal, LogisticsModal } from "./followups/LogisticsModal";
import { type DateFilterValue, DateFilterButton, matchesDateFilter, thisWeek } from "./followups/DateFilter";
import { AddPotentialModal, CardModal, DUE_TONE, DueChip, FlagBadge, MergeModal, SCHEDULE_TONE, scheduleText } from "./followups/CardModal";

type Stage = "lead" | "quotation" | "performa" | "training" | "training_completed" | "invoiced" | "paid" | "lost" | "potential"
  | "aed_invoices" | "aed_contacted" | "aed_training" | "aed_completed" | "aed_not_required"
  | "ful_completed" | "ful_gratitude" | "ful_generated" | "ful_logistics"
  | "logi_aed" | "logi_stl" | "logi_paid" | "logi_packages" | "logi_shipments" | "logi_received"
  | "s_lead" | "s_quote" | "s_pi" | "s_invoice" | "s_paid" | "s_lost";

const STAGES: { key: Stage; label: string; header: string; dot: string }[] = [
  { key: "lead", label: "Potential Leads", header: "bg-surface-2", dot: "bg-faint" },
  { key: "quotation", label: "Quotations", header: "bg-brand-soft", dot: "bg-brand-2" },
  { key: "performa", label: "Performa invoice", header: "bg-medium-bg", dot: "bg-medium" },
  { key: "training", label: "Training scheduled", header: "bg-scheduled-bg", dot: "bg-scheduled" },
  { key: "training_completed", label: "Training completed", header: "bg-completed-bg", dot: "bg-completed" },
  { key: "invoiced", label: "Invoice sent", header: "bg-medium-bg", dot: "bg-medium" },
  { key: "paid", label: "Payment received", header: "bg-low-bg", dot: "bg-low" },
  { key: "lost", label: "Deal lost", header: "bg-high-bg", dot: "bg-high" },
  { key: "potential", label: "Potential training", header: "bg-surface-2", dot: "bg-brand" },
];

/** Sales board (sales.ts): the Training board's columns without the training ones (owner, 30 Oct). */
const SALES_STAGES: { key: Stage; label: string; header: string; dot: string }[] = [
  { key: "s_lead", label: SALES_COLUMN.lead, header: "bg-surface-2", dot: "bg-faint" },
  { key: "s_quote", label: SALES_COLUMN.quote, header: "bg-brand-soft", dot: "bg-brand-2" },
  { key: "s_pi", label: SALES_COLUMN.pi, header: "bg-medium-bg", dot: "bg-medium" },
  { key: "s_invoice", label: SALES_COLUMN.invoice, header: "bg-medium-bg", dot: "bg-medium" },
  { key: "s_paid", label: SALES_COLUMN.payment, header: "bg-low-bg", dot: "bg-low" },
  { key: "s_lost", label: SALES_COLUMN.lost, header: "bg-high-bg", dot: "bg-high" },
];

/** AedSmartx Training board (Priyanka): AED invoices → Contacted (In process) → Training scheduled → Training completed, or not required. */
const AED_STAGES: { key: Stage; label: string; header: string; dot: string }[] = [
  { key: "aed_invoices", label: "Invoices sent", header: "bg-medium-bg", dot: "bg-medium" },
  { key: "aed_contacted", label: "Contacted", header: "bg-info-bg", dot: "bg-info" },
  { key: "aed_training", label: "Training scheduled", header: "bg-scheduled-bg", dot: "bg-scheduled" },
  { key: "aed_completed", label: "Training completed", header: "bg-completed-bg", dot: "bg-completed" },
  { key: "aed_not_required", label: "Training not required", header: "bg-purple-bg", dot: "bg-purple" },
];
/** Fulfillment board (Shreya): certificates for completed trainings, carried over from the training board. */
const FULFIL_COLUMNS: { key: Stage; label: string; header: string; dot: string }[] = [
  { key: "ful_completed", label: FULFIL_LABEL.completed, header: "bg-surface-2", dot: "bg-faint" },
  { key: "ful_gratitude", label: FULFIL_LABEL.gratitude, header: "bg-info-bg", dot: "bg-info" },
  { key: "ful_generated", label: FULFIL_LABEL.generated, header: "bg-brand-soft", dot: "bg-brand-2" },
  { key: "ful_logistics", label: FULFIL_LABEL.logistics, header: "bg-low-bg", dot: "bg-brand" },
];

/** Logistics board (Arti): AED deliveries, then certificates from Sent to Logistics through to the client. */
const LOGI_COLUMNS: { key: Stage; label: string; header: string; dot: string }[] = [
  { key: "logi_aed", label: LOGI_COLUMN_LABEL.aed, header: "bg-medium-bg", dot: "bg-medium" },
  { key: "logi_stl", label: LOGI_COLUMN_LABEL.stl, header: "bg-brand-soft", dot: "bg-brand" },
  { key: "logi_paid", label: LOGI_COLUMN_LABEL.payment, header: "bg-low-bg", dot: "bg-low" },
  { key: "logi_packages", label: LOGI_COLUMN_LABEL.packages, header: "bg-surface-2", dot: "bg-brand-2" },
  { key: "logi_shipments", label: LOGI_COLUMN_LABEL.shipments, header: "bg-info-bg", dot: "bg-info" },
  { key: "logi_received", label: LOGI_COLUMN_LABEL.received, header: "bg-low-bg", dot: "bg-low" },
];

/** Who sees which board: roles.ts (Priyanka AedSmartx, Arti Logistics, Shreya Fulfillment; Ashish, Shikha, Sumit, Admin all four). */
const BOARD_LABEL: Record<BoardKind, string> = { training: "Training", sales: "Sales", fire: "Fire Safety", aed: "AedSmartx", fulfil: "Fulfillment", logistics: "Logistics" };

// As many columns as fit at MIN_COL_W (enough for the column name); the rest slide in with ◀ ▶,
// the arrow keys or a swipe. A wide screen shows every column.
const MIN_COL_W = 184;
const GAP_PX = 8; // gap-2
const MIN_COL_H = 280;

/** How many columns fit in the board's width, and which one is first on screen. */
function useColumnWindow(total: number) {
  const viewRef = useRef<HTMLDivElement>(null);
  const [perView, setPerView] = useState(Math.min(7, total));
  const [offset, setOffset] = useState(0);
  // Never below 0: right after switching boards, perView can briefly be larger than the new column count.
  const maxOffset = Math.max(0, total - perView);

  useLayoutEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const measure = () => setPerView(Math.max(1, Math.min(total, Math.floor((el.clientWidth + GAP_PX) / (MIN_COL_W + GAP_PX)))));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [total]);
  useEffect(() => setOffset((o) => Math.max(0, Math.min(o, maxOffset))), [maxOffset]);

  const move = useCallback((step: number) => setOffset((o) => Math.max(0, Math.min(maxOffset, o + step))), [maxOffset]);

  // ← / → move the board, unless someone is typing or a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true]") || document.querySelector("[role=dialog], [role=alertdialog]")) return;
      e.preventDefault();
      move(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  // Horizontal swipe on touch screens; vertical swipes keep scrolling the column.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = touch.current;
      touch.current = null;
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    },
  };
  return { viewRef, perView, offset, maxOffset, move, swipe };
}

/** Column height that makes the board end at the bottom of the window, whatever the header wraps to. */
function useFitHeight() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [colH, setColH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const fit = () => {
      const body = page.querySelector<HTMLElement>("[data-col-body]");
      const main = page.parentElement;
      if (!body || !main) return;
      // Space the layout keeps below the page (bottom tab bar on small screens), net of the page's own margin.
      const reserve = parseFloat(getComputedStyle(main).paddingBottom) + parseFloat(getComputedStyle(page).marginBottom);
      const bottom = page.getBoundingClientRect().bottom + window.scrollY;
      const next = Math.max(MIN_COL_H, Math.floor(body.clientHeight + window.innerHeight - reserve - bottom));
      setColH((h) => (h === next ? h : next));
    };
    fit();
    const late = setTimeout(fit, 600); // after the page's entry animation
    const ro = new ResizeObserver(fit);
    ro.observe(page);
    window.addEventListener("resize", fit);
    return () => {
      clearTimeout(late);
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  return { pageRef, colH };
}

const dateLong = (s: string) => fmtDate(s, { day: "numeric", month: "short", year: "numeric" });

/* ---------------- Zoho pipeline data: usePipeline / useAedInvoices (useBoards.ts, shared with the calendar) ---------------- */

/** Which board is showing, for members with more than one — remembered per browser. */
function useBoardChoice(allowed: BoardKind[]): [BoardKind, (b: BoardKind) => void] {
  const [picked, setPicked] = useState<BoardKind | null>(null);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("th.board") as BoardKind | null;
      setPicked(saved ?? (localStorage.getItem("th.aedBoard") === "1" ? "aed" : null)); // older browsers remembered only the AED switch
    } catch {}
  }, []);
  const set = (b: BoardKind) => {
    setPicked(b);
    if (allowed.length < 2) return; // one board by itself: the Follow-ups page's choice stays
    try {
      localStorage.setItem("th.board", b);
    } catch {}
  };
  // Only boards this member may open; otherwise their first one.
  return [picked && allowed.includes(picked) ? picked : allowed[0], set];
}

/* ---------------- Cards: one box per customer, their documents inside ---------------- */

const flagged = (c: CardView) => c.flaggedWith.length > 0;
/** AedSmartx: delivered and waiting for a training date. */
const isReady = (c: CardView) => Boolean(c.aed && !c.logiAed && c.delivered && !c.schedule && !c.notRequired && !c.outreach?.inProcess);

/**
 * Logistics board borders. AED Delivered Status: blue once Priyanka moved it on, else green delivered / yellow not.
 * Packages: green Packaging in Process, yellow On hold. Shipments: green Dispatched, yellow On hold. Received by Client:
 * green reached, yellow expected. Otherwise plain (red tint when flagged).
 */
function logiBorder(c: CardView): string {
  if (c.logiAed) return `border-2 ${c.logiAed.moved ? "border-info" : c.delivered ? "border-low" : "border-medium"}`;
  const l = c.logistics!;
  const s = l.step;
  if (s === "pack_process" || s === "ship_dispatched" || s === "received") return "border-2 border-low";
  if (s === "pack_hold" || s === "ship_hold" || s === "expected") return "border-2 border-medium";
  // Not merged yet: green when its partner is there (merge it), yellow while waiting for payment / certificates.
  if (l.column === "stl" || (l.column === "payment" && !l.merged)) return `border-2 ${flagged(c) ? "border-low" : "border-medium"}`;
  return `border hover:border-line-strong ${flagged(c) ? "border-high/40" : "border-line"}`;
}

/** One line under a Logistics card: where it stands. */
function logiStatus(c: CardView): { text: string; tone: string } | undefined {
  const l = c.logistics!;
  if (c.logiAed) return c.logiAed.hidden ? { text: "Hidden", tone: "text-faint" } : undefined;
  switch (l.column) {
    case "stl": return flagged(c) ? { text: "Please Merge to Payment", tone: "text-low" } : { text: "Awaiting Payment", tone: "text-medium" };
    case "payment": return !l.merged ? (flagged(c) ? { text: "Certificates Received, Merge Required", tone: "text-low" } : { text: "Waiting for Certificates", tone: "text-medium" }) : { text: "Ready for packaging?", tone: "text-ink-2" };
    case "packages": return l.step === "pack_process" ? { text: "Packaging in Process", tone: "text-low" } : l.step === "pack_hold" ? { text: "On hold", tone: "text-medium" } : { text: "To be packed", tone: "text-ink-2" };
    case "shipments": return l.step === "ship_dispatched" ? { text: "Dispatched", tone: "text-low" } : l.step === "ship_hold" ? { text: "On hold", tone: "text-medium" } : { text: "Ready to dispatch", tone: "text-ink-2" };
    case "received": return l.step === "received" ? { text: "Reached the client", tone: "text-low" } : { text: `Expected ${l.expected ? dateLong(l.expected) : "—"}`, tone: "text-medium" };
    default: return undefined;
  }
}

/**
 * Fulfillment board borders: Training Completed plain; Gratitude Email Sent blue; Certificates Generated green while
 * In process, yellow On hold; Sent to Logistics green.
 */
function fulfilBorder(c: CardView): string {
  const f = c.fulfillment!;
  if (f.stage === "completed") return "border hover:border-line-strong border-line";
  if (f.stage === "gratitude") return "border-2 border-info";
  if (f.stage === "generated" && f.certStatus === "hold") return "border-2 border-medium";
  return "border-2 border-low";
}

/** What a Fulfillment card says under its training. */
function ItemShell({ card, onClick, children }: { card: CardView; onClick: () => void; children: React.ReactNode }) {
  // Invoices / payments: red overdue, blue due, green paid. Training scheduled: green = date, red = to be decided.
  const due = card.aed ? undefined : cardDue(card);
  // AedSmartx: not required = purple; scheduled = the training date's colour; before that green once delivered, else yellow.
  // Contacted (In process): blue.
  const border = card.logistics ? logiBorder(card) : card.fulfillment ? fulfilBorder(card) : card.notRequired ? "border-2 border-purple" : card.aed && card.schedule ? `border-2 ${SCHEDULE_TONE[card.schedule.status].border}`
    : card.outreach?.inProcess ? "border-2 border-info" : card.aed ?`border-2 ${card.delivered ? "border-low" : "border-medium"}` : due ? `border-2 ${DUE_TONE[due.tone].border}` : card.schedule ? `border-2 ${SCHEDULE_TONE[card.schedule.status].border}` : `border hover:border-line-strong ${flagged(card) ? "border-high/40" : "border-line"}`;
  return (
    <button
      onClick={onClick}
      className={`relative block w-full rounded-lg bg-surface px-2.5 py-2 text-left text-[12px] text-muted transition hover:shadow-card ${border} ${card.deleted || card.logiAed?.hidden ? "opacity-50" : ""}`}
    >
      {/* Fulfillment: a reply to the gratitude email came in — until it's opened in Zoho Mail (or the list is added). */}
      {/* AedSmartx: a reply to Priyanka's onboarding email, until it's opened in Zoho Mail. */}
      {(card.fulfillment?.star || card.outreach?.star) && (
        <span className="pulse-dot absolute left-1/2 top-1 grid size-[18px] -translate-x-1/2 place-items-center rounded-full bg-medium text-[11px] leading-none text-white" title={card.outreach?.star ? "New reply to the onboarding email" : "New reply to the gratitude email"} aria-label="New reply">★</span>
      )}
      {children}
    </button>
  );
}

function LeadItem({ card, onClick }: { card: CardView; onClick: () => void }) {
  return (
    <ItemShell card={card} onClick={onClick}>
      <div className="flex items-start justify-between gap-2">
        <span>{card.customerSince ? `Created ${dateLong(card.customerSince)}` : "Lead"}</span>
        {flagged(card) && <FlagBadge />}
        {card.deleted && <DeletedTag />}
      </div>
      <div className="mt-0.5 truncate text-ink-2">{card.phones[0]?.value ?? <span className="text-high">No contact number</span>}</div>
      {card.emails[0] && <div className="truncate">{card.emails[0].value}</div>}
      {(card.type || card.sector) && (
        <div className="flex flex-wrap gap-1 pt-1">
          {card.type && <span className="rounded bg-surface-2 px-1.5 py-px text-[11px] text-ink-2">{card.type}</span>}
          {card.sector && <span className="rounded bg-surface-2 px-1.5 py-px text-[11px] text-ink-2">{card.sector}</span>}
        </div>
      )}
    </ItemShell>
  );
}

/** A customer added by hand to Potential training: when the training might happen. */
function PotentialItem({ card, onClick }: { card: CardView; onClick: () => void }) {
  const expected = card.potential?.expected;
  return (
    <ItemShell card={card} onClick={onClick}>
      <div className="flex items-start justify-between gap-2">
        <span>
          Expected <span className={`num font-semibold ${expected ? "text-ink" : "text-faint"}`}>{expected ? fmtMonth(expected) : "not set"}</span>
        </span>
        {flagged(card) && <FlagBadge />}
        {card.deleted && <DeletedTag />}
      </div>
      <div className="mt-0.5 truncate text-ink-2">{card.phones[0]?.value ?? <span className="text-high">No contact number</span>}</div>
      {card.potential && <div className="truncate text-[11px]">Added by {card.potential.addedBy.split(" ")[0]}</div>}
    </ItemShell>
  );
}

const docTotal = (c: CardView) => c.invoice?.total ?? c.pi?.total ?? c.quote?.total;

/** A quotation, PI, invoice or payment: number, training (or, on the Sales board, its amount), date. */
function DocItem({ card, onClick }: { card: CardView; onClick: () => void }) {
  const pay = card.payment;
  // AedSmartx cards show delivery instead of payment status; Fulfillment cards show where the certificates are.
  const due = card.aed || card.fulfillment || card.logistics ? undefined : cardDue(card);
  const f = card.fulfillment;
  const logi = card.logistics ? logiStatus(card) : undefined;
  return (
    <ItemShell card={card} onClick={onClick}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold text-ink">{card.docNumber}</span>
        {flagged(card) && <FlagBadge />}
        {card.deleted && <DeletedTag />}
      </div>
      {pay && (card.payments?.length ?? 0) > 1 ? (
        // An invoice paid in instalments, merged: the total and how many payments, latest date.
        <div className="mt-0.5">
          <span className="num font-semibold text-low">{fmtINR(card.payments!.reduce((s, p) => s + p.amount, 0))}</span> · {card.payments!.length} payments
          <div className="truncate">Last {dateLong(card.payments!.at(-1)!.date)} · {card.dealInvoices ? `${card.dealInvoices.length} invoices` : `Invoice ${pay.invoiceNumber}`}</div>
        </div>
      ) : pay && (
        <div className="mt-0.5">
          <span className="num font-semibold text-low">{fmtINR(pay.amount)}</span> · {dateLong(pay.date)}
          <div className="truncate">Invoice {pay.invoiceNumber}</div>
        </div>
      )}
      {isSaleCard(card.id) ? (
        // Sales board: the document's amount (incl. GST) where a training card shows its training.
        // A quotation's / PI's status in Zoho (owner, 30 Oct: "which is sent or declined or draft"); invoices show paid / due below.
        !pay && <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5">
          {docTotal(card) !== undefined && <span className="num font-semibold text-ink-2">{fmtINR(docTotal(card)!)}</span>}
          {(() => { const s = card.kind === "quote" || card.kind === "pi" ? docStatus((card.pi ?? card.quote)?.status) : null; return s && <span className={`rounded px-1 text-[10.5px] font-bold ${s.tone}`}>{s.label}</span>; })()}
        </div>
      ) : <div className="mt-0.5 line-clamp-2">{card.training.map((t) => t.name).join(", ")}</div>}
      {card.schedule ? (
        <>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className={`num font-semibold ${card.schedule.status === "tbd" ? "text-high" : "text-ink"}`}>{scheduleText(card.schedule)}</span>
          {card.schedule.completed ? (
            (!due || card.aed) && <span className="rounded bg-low px-1 text-[10.5px] font-bold text-white">Completed</span>
          ) : (
            card.schedule.status !== "tbd" && <span className={`rounded px-1 text-[10.5px] font-bold ${SCHEDULE_TONE[card.schedule.status].chip}`}>{SCHEDULE_TONE[card.schedule.status].label}</span>
          )}
        </div>
        {card.schedule.trainers.length > 0 && <div className="mt-0.5 truncate text-[11px] text-ink-2">{card.schedule.trainers.map((t) => t.split(" ")[0]).join(", ")}</div>}
        {(f || card.logistics) && card.certLocation && <div className="mt-0.5 truncate text-[11px] text-ink-2">Location: <span className="font-semibold">{card.certLocation}</span></div>}
        {card.piSkipped && card.kind === "quote" && <div className="mt-0.5 text-[11px] font-semibold text-medium">PI needed</div>}
        </>
      ) : (
        !pay && card.docDate && <div className="num text-ink-2">{dateLong(card.docDate)}</div>
      )}
      {card.notRequired && (
        <div className="mt-1">
          <span className="rounded bg-purple-bg px-1 text-[10.5px] font-bold uppercase tracking-wide text-purple">Training not required</span>
          {(card.reseller || card.resale) && <span className="ml-1 text-[11px] text-ink-2">{card.reseller ? "Reseller" : "For resale"}</span>}
        </div>
      )}
      {due && <div className="mt-1"><DueChip due={due} /></div>}
      {card.outreach?.inProcess && !card.notRequired && !card.schedule ? <ContactedLines o={card.outreach} /> : card.aed && !card.notRequired && !card.schedule && (
        <div className="mt-1">
          <span className={`rounded px-1 text-[10.5px] font-bold uppercase tracking-wide ${card.delivered ? "bg-low-bg text-low" : "bg-medium-bg text-medium"}`}>
            {card.delivered ? (card.logiAed ? "Delivered" : "Ready for Scheduling") : "Not delivered yet"}
          </span>
        </div>
      )}
      {card.readyToSchedule && <div className="mt-1 text-[11px] font-semibold text-low">Ready to schedule</div>}
      {logi && <div className={`mt-1 text-[11.5px] font-semibold ${logi.tone}`}>{logi.text}</div>}
      {f && <div className="mt-1.5"><StatePill f={f} /></div>}
    </ItemShell>
  );
}

/**
 * Fulfillment board card: every training here is completed, so no "Completed" chip — the document and its training day,
 * the training, people · trainers · alias, then where the certificates stand.
 */
function FulfilItem({ card, onClick }: { card: CardView; onClick: () => void }) {
  const f = card.fulfillment!;
  const s = card.schedule;
  const people = peopleOf(card);
  const who = [people ? `${people} people` : "", s?.trainers.map((t) => t.split(" ")[0]).join(", ") ?? ""].filter(Boolean).join(" · ");
  return (
    <ItemShell card={card} onClick={onClick}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-semibold text-ink">{card.docNumber}</span>
        {s && <span className="num shrink-0 font-semibold text-ink-2">{scheduleText(s)}</span>}
      </div>
      <div className="mt-0.5 truncate" title={card.training.map((t) => t.name).join(", ")}>{card.training.map((t) => t.name).join(", ")}</div>
      {(who || card.certLocation) && (
        <div className="mt-0.5 truncate text-[11.5px] text-ink-2" title={card.certLocation ? `Certificate location: ${card.certLocation}` : undefined}>
          {who}{who && card.certLocation ? " · " : ""}{card.certLocation && <>Location <span className="font-semibold">{card.certLocation}</span></>}
        </div>
      )}
      <div className="mt-1.5"><StatePill f={f} /></div>
    </ItemShell>
  );
}

/** Contacted card: how many calls and emails, and when the last of each was — to the minute. */
function ContactedLines({ o }: { o: NonNullable<CardView["outreach"]> }) {
  const call = o.calls.at(-1);
  const mail = o.sent.at(-1);
  return (
    <div className="mt-1 space-y-px text-[11px]">
      <div className={call ? "text-ink-2" : "text-faint"}>
        {call ? <><b className="num font-semibold text-info">{o.calls.length}</b> call{o.calls.length === 1 ? "" : "s"} · <span className="num">{fmtStamp(call.at)}</span></> : "Not called yet"}
      </div>
      <div className={mail ? "text-ink-2" : "text-faint"}>
        {mail ? <><b className="num font-semibold text-info">{o.sent.length}</b> email{o.sent.length === 1 ? "" : "s"} · <span className="num">{fmtStamp(mail.at)}</span></> : "No email yet"}
      </div>
    </div>
  );
}

const DeletedTag = () => <span className="shrink-0 rounded bg-high-bg px-1 text-[10.5px] font-medium text-high">Deleted</span>;

function CustomerBox({ cards, onOpen }: { cards: CardView[]; onOpen: (c: CardView) => void }) {
  const any = cards.some(flagged);
  return (
    <div className={`rounded-xl border bg-surface p-2 shadow-card ${any ? "border-high/40" : "border-line"}`}>
      <div className="flex items-start justify-between gap-2 px-1 pb-1.5 pt-0.5">
        <div className="line-clamp-2 min-w-0 text-[13px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]" title={cards[0].name}>{cards[0].name}</div>
        {cards.length > 1 && <span className="shrink-0 rounded-full bg-surface-2 px-1.5 text-[11px] num text-muted">{cards.length}</span>}
      </div>
      <div className="space-y-1.5 rounded-lg bg-surface-2/70 p-1.5">
        {cards.map((c) =>
          c.kind === "lead" ? <LeadItem key={c.id} card={c} onClick={() => onOpen(c)} />
          : c.kind === "potential" ? <PotentialItem key={c.id} card={c} onClick={() => onOpen(c)} />
          : c.fulfillment && !c.logistics ? <FulfilItem key={c.id} card={c} onClick={() => onOpen(c)} />
          : <DocItem key={c.id} card={c} onClick={() => onOpen(c)} />,
        )}
      </div>
    </div>
  );
}

/* ---------------- Column: scrolls on its own; renders more boxes as you scroll ---------------- */

const BATCH = 40;

function Column({ stage, cards, onOpen, onAdd, loading, filtered }: { stage: (typeof STAGES)[number]; cards: CardView[]; onOpen: (c: CardView) => void; onAdd?: () => void; loading: boolean; filtered: boolean }) {
  const [shown, setShown] = useState(BATCH);
  const [flaggedFirst, setFlaggedFirst] = useState(false);
  // AedSmartx: "R" shows only the cards that are Ready for Scheduling (delivered, not scheduled yet).
  const [readyOnly, setReadyOnly] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setShown(BATCH), [cards.length, flaggedFirst, readyOnly]);

  // One box per customer, in the column's order (newest first); flagged boxes on top when asked.
  const groups = useMemo(() => {
    const byCustomer = new Map<string, CardView[]>();
    for (const c of cards) byCustomer.set(c.customerId, [...(byCustomer.get(c.customerId) ?? []), c]);
    const list = [...byCustomer.values()];
    const pick = readyOnly ? list.map((g) => g.filter(isReady)).filter((g) => g.length) : list;
    return flaggedFirst ? [...pick.filter((g) => g.some(flagged)), ...pick.filter((g) => !g.some(flagged))] : pick;
  }, [cards, flaggedFirst, readyOnly]);
  const flaggedCount = cards.filter(flagged).length;
  const readyCount = cards.filter(isReady).length;
  useEffect(() => { if (!readyCount) setReadyOnly(false); }, [readyCount]);

  const onScroll = () => {
    const el = ref.current;
    if (el && el.scrollTop + el.clientHeight > el.scrollHeight - 400 && shown < groups.length) setShown((n) => n + BATCH);
  };
  return (
    <div className="flex min-w-0 flex-col rounded-xl bg-surface-2/60">
      {/* Fixed two-line height: a long name wraps instead of being cut off on narrow columns. */}
      <div className={`flex min-h-[52px] items-center justify-between gap-1.5 rounded-t-xl px-3 py-1.5 ${stage.header}`}>
        <span className="inline-flex min-w-0 items-center gap-2">
          <span className={`size-2 shrink-0 rounded-full ${stage.dot}`} aria-hidden />
          <span data-col-name className="line-clamp-2 text-[13px] font-semibold leading-tight text-ink">{stage.label}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          {readyCount > 0 && (
            <button
              onClick={() => { setReadyOnly((v) => !v); ref.current?.scrollTo({ top: 0 }); }}
              aria-pressed={readyOnly}
              title={readyOnly ? "Show all cards" : "Show only cards ready for scheduling"}
              className={`inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-[11px] font-bold transition ${readyOnly ? "bg-low text-white" : "bg-low-bg text-low hover:brightness-95"}`}
            >
              R <span className="num font-semibold">{readyCount}</span>
            </button>
          )}
          {flaggedCount > 0 && (
            <button
              onClick={() => { setFlaggedFirst((v) => !v); ref.current?.scrollTo({ top: 0 }); }}
              aria-pressed={flaggedFirst}
              title={flaggedFirst ? "Back to newest first" : "Show flagged first"}
              className={`inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-[11px] font-bold transition ${flaggedFirst ? "bg-high text-white" : "bg-high-bg text-high hover:brightness-95"}`}
            >
              F <span className="num font-semibold">{flaggedCount}</span>
            </button>
          )}
          <span className="rounded-full bg-surface px-1.5 text-[12px] num text-muted">{cards.length}</span>
          {onAdd && (
            <button onClick={onAdd} aria-label={`Add to ${stage.label}`} title={`Add a customer to ${stage.label}`} className="grid size-6 place-items-center rounded-md bg-brand text-brand-ink shadow-card hover:brightness-110">
              <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M10 4.5v11M4.5 10h11" /></svg>
            </button>
          )}
        </span>
      </div>
      <div ref={ref} onScroll={onScroll} className={`no-scrollbar overflow-y-auto p-2 ${cards.length ? "space-y-2" : "flex"}`} data-col-body style={{ height: "var(--fu-col-h)" }}>
        {cards.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-line text-center text-[12px] text-faint">
            {loading && ["lead", "quotation", "performa", "invoiced", "paid", "lost", "aed_invoices", "logi_aed", "logi_stl", "logi_paid", "s_lead", "s_quote", "s_pi", "s_invoice", "s_paid"].includes(stage.key) ? "Syncing with Zoho Books…" : filtered ? "No cards in these dates" : stage.key === "potential" ? "Add customers who might train later with +" : "No cards"}
          </div>
        ) : (
          groups.slice(0, shown).map((g) => <CustomerBox key={g[0].customerId} cards={g} onOpen={onOpen} />)
        )}
      </div>
    </div>
  );
}

/**
 * Sales board: "Merge all flagged" (owner, 30 Oct: "these are so many, just give me a merge all button") — every merge
 * the flags allow (sales.ts mergeAllSteps), after a check of how many of each; Undo right after takes them all back,
 * and each one can still be reverted in Changes. Admin, Ashish, Shikha, Sumit and Nikita.
 */
function MergeAll({ cards, member }: { cards: Map<string, CardView>; member: Member }) {
  const { addCardEvents, revertCardEvent, toast } = useStore();
  const [plan, setPlan] = useState<ReturnType<typeof mergeAllSteps> | null>(null);
  const flagged = useMemo(() => [...cards.values()].some((c) => !c.mergedInto && !c.deleted && c.flaggedWith.length), [cards]);
  if (!flagged && !plan) return null;
  const counts = new Map<string, number>();
  for (const [f, t] of plan ?? []) { const k = `${KIND_LABEL[f.kind]} → ${KIND_LABEL[t.kind]}`; counts.set(k, (counts.get(k) ?? 0) + 1); }
  const run = () => {
    const evs = addCardEvents(plan!.map(([f, t]) => ({ cardIds: [f.id, t.id], kind: "merge" as const, mode: "all" as const, before: cardLabel(f), value: cardLabel(t), by: member.name })));
    setPlan(null);
    toast({ text: `Merged ${evs.length.toLocaleString("en-IN")} flagged cards on the Sales board`, actionLabel: "Undo", onAction: () => revertCardEvent(evs.map((e) => e.id), member.name) });
  };
  return (
    <>
      <button className={`${btn.ghost} !h-9 text-[13px]`} onClick={() => setPlan(mergeAllSteps(cards))} title="Merge every flagged card into the card it belongs with">Merge all flagged</button>
      <Modal open={Boolean(plan)} onClose={() => setPlan(null)} title="Merge all flagged cards?">
        {plan && (plan.length ? (
          <div className="space-y-3 text-[14px] text-ink-2">
            <p>{plan.length.toLocaleString("en-IN")} merges on the Sales board, each into the card it&apos;s flagged with — the same as Review &amp; merge&apos;s main button, card by card:</p>
            <ul className="space-y-0.5">{[...counts].map(([k, n]) => <li key={k} className="flex justify-between gap-4"><span>{k}</span><span className="num font-semibold text-ink">{n.toLocaleString("en-IN")}</span></li>)}</ul>
            <p className="text-[13px] text-muted">Zoho isn&apos;t changed. Undo right after takes them all back; any one can be reverted later in its card&apos;s Changes.</p>
            <div className="flex justify-end gap-2 pt-1">
              <button className={btn.ghost} onClick={() => setPlan(null)}>Cancel</button>
              <button className={btn.primary} onClick={run}>Merge {plan.length.toLocaleString("en-IN")}</button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-[14px] text-ink-2">
            <p>Nothing can be merged right now — the flagged cards are waiting on something (a part-paid invoice, or a reference to add in Zoho Books). Open one to see why.</p>
            <div className="flex justify-end"><button className={btn.primary} onClick={() => setPlan(null)}>OK</button></div>
          </div>
        ))}
      </Modal>
    </>
  );
}

/** ◀ / ▶ — slides the board one column left or right. */
function SlideButton({ dir, disabled, onClick }: { dir: "left" | "right"; disabled: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "left" ? "Show columns to the left" : "Show columns to the right"}
      title={dir === "left" ? "Previous column" : "Next column"}
      className="grid size-7 place-items-center rounded-md border border-line bg-surface text-ink-2 transition hover:border-line-strong hover:text-ink disabled:cursor-default disabled:opacity-35 disabled:hover:border-line disabled:hover:text-ink-2"
    >
      <svg viewBox="0 0 10 10" className="size-2.5" fill="currentColor" aria-hidden>
        {dir === "left" ? <path d="M7.5 1 2 5l5.5 4z" /> : <path d="M2.5 1 8 5 2.5 9z" />}
      </svg>
    </button>
  );
}

/** "Clear logs" (Admin only): wipe the Changes log for everything, one customer, or one deal cycle — PIN confirmed. */
type ClearTarget = { key: string; label: string; sub?: string; ids: string[]; count: number };

/** Works on the board that's open: its cards only, so clearing an AedSmartx card leaves the training card's log alone. */
function ClearLogs({ member, cards, boardName }: { member: Member; cards: Map<string, CardView>; boardName: string }) {
  const { cardEvents, clearCardEvents, toast } = useStore();
  const [open, setOpen] = useState(false);
  // Opens on one deal cycle — "Everything" is a deliberate choice, and needs "Confirm" typed.
  const [scope, setScope] = useState<"all" | "customer" | "cycle">("cycle");
  const [confirmText, setConfirmText] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => { setOpen(false); setPin(""); setError(""); setQuery(""); setPicked(null); setScope("cycle"); setConfirmText(""); }, []);
  const confirmed = scope !== "all" || confirmText.trim().toLowerCase() === "confirm";

  // Cards added to Potential training are never cleared, so they don't count.
  const clearable = useMemo(() => cardEvents.filter((e) => e.kind !== "add_potential"), [cardEvents]);
  const countFor = (ids: string[]) => {
    const set = new Set(ids);
    return clearable.filter((e) => e.cardIds.some((id) => set.has(id))).length;
  };

  // Customers with entries in the log: every card of theirs (lead, potential, documents).
  const customers = useMemo((): ClearTarget[] => {
    if (!open) return [];
    const ids = new Map<string, string[]>();
    for (const c of cards.values()) ids.set(c.customerId, [...(ids.get(c.customerId) ?? []), c.id]);
    const withLog = new Set(clearable.flatMap((e) => e.cardIds.map((id) => cards.get(id)?.customerId)).filter((x): x is string => !!x));
    return [...withLog]
      .map((cid) => {
        // AedSmartx: customer-wide entries (reseller, contacts, calls) are logged on aedcustomer:<id> too.
        const own = [...(ids.get(cid) ?? []), ...((ids.get(cid) ?? []).some((id) => id.startsWith("aed:")) ? [`aedcustomer:${cid}`] : [])];
        const name = cards.get(`lead:${cid}`)?.name ?? cards.get(own[0])?.name ?? cid;
        return { key: cid, label: name, ids: own, count: countFor(own) };
      })
      .filter((t) => t.count > 0)
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [open, cards, clearable]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deal cycles with entries: the documents merged into one chain (quote → PI → invoice → payment), found from any of them.
  const cycles = useMemo((): ClearTarget[] => {
    if (!open) return [];
    const top = (c: CardView) => {
      let x = c;
      while (x.mergedInto && cards.get(x.mergedInto)) x = cards.get(x.mergedInto)!;
      return x;
    };
    const holders = new Map<string, CardView>();
    for (const e of clearable) for (const id of e.cardIds) {
      const c = cards.get(id);
      if (c && !isCustomerCard(c.kind)) holders.set(top(c).id, top(c));
    }
    return [...holders.values()]
      .map((h) => {
        // Documents only: the customer's lead/potential card keeps its own edits.
        const docs = h.historyIds.map((id) => cards.get(id)).filter((c): c is CardView => !!c && !isCustomerCard(c.kind)).sort((a, b) => STAGE_RANK[a.kind] - STAGE_RANK[b.kind]);
        const ids = docs.map((c) => c.id);
        return { key: h.id, label: docs.map((c) => c.docNumber).join(" → "), sub: h.name, ids, count: countFor(ids) };
      })
      .filter((t) => t.count > 0)
      .sort((a, b) => a.sub!.localeCompare(b.sub!) || a.label.localeCompare(b.label));
  }, [open, cards, clearable]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = scope === "customer" ? customers : scope === "cycle" ? cycles : [];
  const needle = query.trim().toLowerCase();
  const shown = needle ? list.filter((t) => `${t.label} ${t.sub ?? ""}`.toLowerCase().includes(needle)) : list;
  const target = list.find((t) => t.key === picked);
  const total = scope === "all" ? clearable.length : target?.count ?? 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin || busy || total === 0 || !confirmed) return;
    setBusy(true);
    setError("");
    const res = await clearCardEvents(pin, member.name, scope === "all" ? undefined : target!.ids, confirmText);
    setBusy(false);
    if (!res.ok) return void (setError(res.error ?? "Couldn't clear the logs"), setPin(""));
    const what = scope === "all" ? "Logs cleared" : scope === "customer" ? `Logs cleared for ${target!.label}` : `Logs cleared for ${target!.label}`;
    close();
    toast({ text: `${what} — ${res.cleared ?? 0} changes removed` });
  };

  return (
    <>
      <button className={`${btn.danger} !h-8 !px-3`} onClick={() => setOpen(true)} title="Clear the change log (admin, PIN required)">
        <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden><rect x="4.5" y="9" width="11" height="8" rx="1.5" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" /></svg>
        Clear logs
      </button>
      <Modal open={open} onClose={close} title="Clear logs" wide>
        <form onSubmit={submit}>
          <Segmented
            value={scope}
            onChange={(v) => { setScope(v); setPicked(null); setQuery(""); setError(""); setConfirmText(""); }}
            options={[{ value: "all", label: "Everything" }, { value: "customer", label: "One customer" }, { value: "cycle", label: "One deal cycle" }]}
          />
          {scope === "all" ? (
            <>
              <p className="mt-4 rounded-lg border border-high/40 bg-high-bg px-3 py-2 text-[13.5px] text-high">
                Removes all <b>{clearable.length}</b> entries in the Changes log for <b>everyone, on every board</b> — every edit, merge, deletion, training date and step. Cards go back to exactly what Zoho Books shows; customers added to Potential training stay.
              </p>
              <label className="mt-3 block">
                <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Type <b className="text-high">Confirm</b> to clear all logs</span>
                <input className={`${inputCls} !h-9 text-[13px]`} value={confirmText} onChange={(e) => { setConfirmText(e.target.value); setError(""); }} autoComplete="off" spellCheck={false} placeholder="Confirm" autoFocus />
              </label>
            </>
          ) : (
            <div className="mt-4">
              <p className="mb-2 text-[13px] text-muted">
                {scope === "customer"
                  ? `Removes every change on this customer's cards on the ${boardName} board${boardName === "Training" ? " — lead, quotations, PIs, invoices and payments" : ""}.`
                  : boardName === "Training"
                    ? "Removes every change on one deal's documents (quotation → PI → invoice → payment): merges, training dates, edits. The documents go back to separate cards as Zoho shows them; the lead's own edits stay."
                    : `Removes every change on one ${boardName} card (its steps, notes, edits) — the other boards' changes stay.`}
              </p>
              <input
                className={`${inputCls} !h-9 text-[13px]`}
                placeholder={scope === "customer" ? `Search ${customers.length} customer${customers.length === 1 ? "" : "s"} with changes` : `Search ${cycles.length} deal cycle${cycles.length === 1 ? "" : "s"} — customer, quote, PI or invoice no.`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
              <ul className="no-scrollbar mt-2 max-h-[240px] overflow-y-auto rounded-xl border border-line">
                {shown.length === 0 && <li className="px-3 py-3 text-[13px] text-muted">{list.length ? "No match." : "Nothing in the log yet."}</li>}
                {shown.map((t) => (
                  <li key={t.key} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => { setPicked(t.key); setError(""); }}
                      className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-surface-2 ${picked === t.key ? "bg-high-bg" : ""}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold text-ink">{t.label}</span>
                        {t.sub && <span className="block truncate text-[12px] text-muted">{t.sub}</span>}
                      </span>
                      <span className="shrink-0 rounded-full bg-surface-2 px-2 text-[12px] num text-muted">{t.count} change{t.count === 1 ? "" : "s"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <label className="mt-4 block">
            <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Admin PIN</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              className={`${inputCls} num tracking-[0.3em]`}
              value={pin}
              onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setError(""); }}
            />
          </label>
          {error && <p className="mt-2 text-[13px] font-medium text-high">{error}</p>}
          <div className="mt-5 flex items-center justify-end gap-2">
            {scope !== "all" && <span className="mr-auto text-[13px] text-muted">{target ? <>Clears <b>{target.count}</b> change{target.count === 1 ? "" : "s"}</> : "Pick one above"}</span>}
            <button type="button" className={btn.ghost} onClick={close}>Cancel</button>
            <button type="submit" className={`${btn.primary} !bg-high !text-white`} disabled={!pin || busy || total === 0 || !confirmed}>{busy ? "Clearing…" : scope === "all" ? "Clear all logs" : "Clear logs"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/* ---------------- Board ---------------- */

function Board({ member, onSignOut, initialQuery, initialOpen, only, tabs }: { member: Member; onSignOut: () => void; initialQuery: string; initialOpen?: string | null; only?: BoardKind; tabs?: React.ReactNode }) {
  const { cardEvents, recordCardEvents } = useStore();
  const pipeline = usePipeline();
  const { data } = pipeline;
  // `only`: one board shown by itself (Logistics Follow-ups' second tab, owner 30 Nov).
  // Logistics lives on Logistics Follow-ups now (owner, 30 Nov: "we can remove it from here"), except for whoever has only that board (Arti).
  const mine = boardsFor(member);
  const allowed = only ? mine.filter((b) => b === only) : mine.length > 1 ? mine.filter((b) => b !== "logistics") : mine;
  const [boardKind, setBoardKind] = useBoardChoice(allowed);
  const aedMode = boardKind === "aed";
  const fulfilMode = boardKind === "fulfil";
  const logiMode = boardKind === "logistics";
  // The Fire Safety board is the Sales board for the deals with Fire Safety items (owner, 3 Nov) — same cards, popup, tools.
  const fireMode = boardKind === "fire";
  const salesMode = boardKind === "sales" || fireMode;
  const aed = useAedInvoices(aedMode || logiMode);
  const sales = useSalesData(salesMode);
  // Loading state and sync errors follow the board that's showing (Fulfillment is built from the training data;
  // Logistics from both).
  const loading = aedMode ? aed.loading : logiMode ? aed.loading || pipeline.loading : salesMode ? (sales.loading && !sales.data) || pipeline.loading : pipeline.loading;
  const sync = aedMode ? aed.data : logiMode && aed.data?.error ? aed.data : salesMode ? sales.data : data;
  const stages = aedMode ? AED_STAGES : fulfilMode ? FULFIL_COLUMNS : logiMode ? LOGI_COLUMNS : salesMode ? (fireMode ? SALES_STAGES.filter((s) => s.key !== "s_lead") : SALES_STAGES) : STAGES;
  const [q, setQ] = useState(initialQuery);
  // Sales / Fire: "Overdue" shows only the overdue invoices, most overdue first, whatever the dates (owner, 10 Nov). The date
  // filter is set aside, not cleared, so turning it off brings the board back as it was.
  const [overdueOnly, setOverdueOnly] = useState(false);
  const overdueMode = salesMode && overdueOnly;
  // The board keeps all its columns in Overdue mode (owner, 2 Dec: "should look normal, only shows overdue cards"): the
  // overdue invoices sit in Invoice sent, the other columns are empty.
  const shownStages = stages;
  const [showDeleted, setShowDeleted] = useState(false);
  // Logistics: "Unhide cards" shows the AED cards Arti hid, so one can be opened and brought back.
  const [showHidden, setShowHidden] = useState(false);
  // The Sales board opens on this week (owner, 3 Nov: "by default it should show this week"); × shows everything. The
  // other boards start unfiltered (the Training board must show next week's trainings), each keeping its own choice.
  const [boardFilter, setBoardFilter] = useState<DateFilterValue | null>(null);
  const [salesFilter, setSalesFilter] = useState<DateFilterValue | null>(() => thisWeek());
  const dateFilter = salesMode ? salesFilter : boardFilter;
  const setDateFilter = salesMode ? setSalesFilter : setBoardFilter;
  const [open, setOpen] = useState<{ id: string; merge: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const { viewRef, perView, offset, maxOffset, move, swipe } = useColumnWindow(stages.length);
  const { pageRef, colH } = useFitHeight();

  // Aliases, contact numbers and emails go by the customer's name: one added on any card, on any board, shows on every
  // card under that name.
  const { aliases, contacts } = useMemo(() => {
    const [leads, quotes, pis, invoices, payments, aedInv] = [data?.leads ?? [], data?.quotes ?? [], data?.pis ?? [], data?.invoices ?? [], data?.payments ?? [], aed.data?.invoices ?? []];
    const customerOf = cardCustomers(leads, quotes, pis, invoices, payments, aedInv, cardEvents);
    const nameOf = customerNameKeys(leads, quotes, pis, invoices, payments, aedInv);
    return { aliases: customerAliases(cardEvents, customerOf, nameOf), contacts: customerContacts(cardEvents, customerOf, nameOf) };
  }, [data, aed.data, cardEvents]);
  const board = useMemo(() => buildBoard(data?.leads ?? [], data?.quotes ?? [], data?.pis ?? [], data?.invoices ?? [], data?.payments ?? [], cardEvents, aliases, contacts), [data, cardEvents, aliases, contacts]);
  const aedBoard = useMemo(() => (aedMode || logiMode ? buildAedBoard(data?.leads ?? [], aed.data?.invoices ?? [], cardEvents, aliases, contacts) : null), [aedMode, logiMode, data, aed.data, cardEvents, aliases, contacts]);
  const fulBoard = useMemo(() => (fulfilMode || logiMode ? buildFulfillmentBoard(board, cardEvents) : null), [fulfilMode, logiMode, board, cardEvents]);
  const logiBoard = useMemo(() => (logiMode && fulBoard && aedBoard ? buildLogisticsBoard(board, fulBoard, aedBoard, cardEvents) : null), [logiMode, board, fulBoard, aedBoard, cardEvents]);
  // Sales: the customers (Potential Customers) from the Training board's copy, the documents from the Sales copy.
  // The Fire Safety deals (sales.ts fireDeals): on the Fire Safety board, and off the Sales board.
  const fireSet = useMemo(() => (sales.data ? fireDeals(sales.data.quotes, sales.data.pis, sales.data.invoices, sales.data.payments, cardEvents, sales.data.fire ?? []) : new Set<string>()), [sales.data, cardEvents]);
  const salesBoard = useMemo(() => {
    if (!salesMode || !sales.data) return null;
    const d = splitForBoard(fireMode ? "fire" : "sales", fireSet, data?.leads ?? [], sales.data.quotes, sales.data.pis, sales.data.invoices, sales.data.payments, cardEvents);
    return buildSalesBoard(d.leads, d.quotes, d.pis, d.invoices, d.payments, cardEvents, aliases, contacts);
  }, [salesMode, fireMode, fireSet, data, sales.data, cardEvents, aliases, contacts]);
  const options = { typeOptions: data?.typeOptions ?? [], sectorOptions: data?.sectorOptions ?? [], orgId: data?.orgId };

  // A merged quote/PI that disappeared from Zoho moves its cards apart — log why, once.
  // Only trust a complete, error-free Zoho snapshot so a failed sync never looks like a deletion — and only for merges
  // made before that snapshot was synced (an older copy simply doesn't know the newer documents yet).
  useEffect(() => {
    if (!data || data.source !== "zoho" || data.error || !data.leads.length) return;
    recordCardEvents(zohoNotices(cardEvents, board.exists, board.cards, data.syncedAt));
  }, [data, board, cardEvents, recordCardEvents]);

  const needle = q.trim().toLowerCase();
  const visible = (c: CardView) => (showDeleted || !c.deleted) && (!needle || c.search.includes(needle)) && matchesDateFilter(c, dateFilter);
  const leads = useMemo(() => board.leadCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const quotes = useMemo(() => board.quoteCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const pis = useMemo(() => board.piCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const scheduled = useMemo(() => board.scheduledCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const completed = useMemo(() => board.completedCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const invoiced = useMemo(() => board.invoiceCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const paid = useMemo(() => board.paymentCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const lost = useMemo(() => board.lostCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const potential = useMemo(() => board.potentialCards.filter(visible), [board, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const aedCols = useMemo(() => {
    if (!aedBoard) return { aed_invoices: [], aed_contacted: [], aed_training: [], aed_completed: [], aed_not_required: [] };
    return {
      aed_invoices: aedBoard.invoiceCards.filter(visible),
      aed_contacted: aedBoard.contactedCards.filter(visible),
      aed_training: aedBoard.scheduledCards.filter(visible),
      aed_completed: aedBoard.completedCards.filter(visible),
      aed_not_required: aedBoard.notRequiredCards.filter(visible),
    };
  }, [aedBoard, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const fulCols = useMemo(() => {
    if (!fulBoard) return { ful_completed: [], ful_gratitude: [], ful_generated: [], ful_logistics: [] };
    return {
      ful_completed: fulBoard.completedCards.filter(visible),
      ful_gratitude: fulBoard.gratitudeCards.filter(visible),
      ful_generated: fulBoard.generatedCards.filter(visible),
      ful_logistics: fulBoard.logisticsCards.filter(visible),
    };
  }, [fulBoard, needle, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const logiCols = useMemo(() => {
    if (!logiBoard) return { logi_aed: [], logi_stl: [], logi_paid: [], logi_packages: [], logi_shipments: [], logi_received: [] };
    return {
      logi_aed: logiBoard.aedCards.filter((c) => (showHidden || !c.logiAed?.hidden) && visible(c)),
      logi_stl: logiBoard.stlCards.filter(visible),
      logi_paid: logiBoard.paymentCards.filter(visible),
      logi_packages: logiBoard.packageCards.filter(visible),
      logi_shipments: logiBoard.shipmentCards.filter(visible),
      logi_received: logiBoard.receivedCards.filter(visible),
    };
  }, [logiBoard, needle, dateFilter, showHidden]); // eslint-disable-line react-hooks/exhaustive-deps
  const overdue = useMemo(() => (salesBoard ? overdueCards(salesBoard.invoiceCards) : null), [salesBoard]);
  const salesCols = useMemo(() => {
    if (!salesBoard) return { s_lead: [], s_quote: [], s_pi: [], s_invoice: [], s_paid: [], s_lost: [] };
    if (overdueMode && overdue) {
      const s_invoice = overdue.cards.filter((c) => !needle || c.search.includes(needle));
      return { s_lead: [], s_quote: [], s_pi: [], s_invoice, s_paid: [], s_lost: [] };
    }
    return {
      s_lead: salesBoard.leadCards.filter(visible), s_quote: salesBoard.quoteCards.filter(visible), s_pi: salesBoard.piCards.filter(visible),
      s_invoice: salesBoard.invoiceCards.filter(visible), s_paid: salesBoard.paymentCards.filter(visible), s_lost: salesBoard.lostCards.filter(visible),
    };
  }, [salesBoard, overdue, overdueMode, needle, showDeleted, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const hiddenCount = logiBoard ? logiBoard.aedCards.filter((c) => c.logiAed?.hidden).length : 0;
  const byStage: Record<Stage, CardView[]> = { lead: leads, quotation: quotes, performa: pis, training: scheduled, training_completed: completed, invoiced, paid, lost, potential, ...aedCols, ...fulCols, ...logiCols, ...salesCols };
  const deletedCount = [...(salesMode ? salesBoard?.cards ?? new Map<string, CardView>() : board.cards).values()].filter((c) => c.deleted).length;
  const switchBoard = (b: BoardKind) => { setBoardKind(b); setOpen(null); setOverdueOnly(false); };

  // Opened from a link (the calendar, a reminder, the Progress tracker's to-dos): that card, on its own board, once the
  // board has it. An AED card is on AedSmartx, or on Logistics for whoever only has that board (Arti).
  const wantOpen = useRef(initialOpen ?? null);
  useEffect(() => {
    const id = wantOpen.current;
    if (!id) return;
    // A Sales / Fire card: the Sales board first, which loads their data; then the right one of the two (9 Nov: before, a link did nothing until it had loaded).
    const homes: BoardKind[] = isSaleCard(id) ? [sales.data && fireSet.has(id) ? "fire" : "sales"] : id.startsWith("aed:") ? ["aed", "logistics"] : id.startsWith("fulfil:") ? ["fulfil"] : /^logi(pay)?:/.test(id) ? ["logistics"] : ["training"];
    const kind = homes.find((k) => allowed.includes(k));
    // A Logistics card from a link (Progress tracker to-dos): it opens on the Logistics Follow-ups page.
    if (!kind && !only && homes.includes("logistics") && mine.includes("logistics")) return void window.location.assign(`/logistics-follow-ups?open=${encodeURIComponent(id)}`);
    if (!kind) return void (wantOpen.current = null);
    if (boardKind !== kind) return setBoardKind(kind);
    const cards = kind === "aed" ? aedBoard?.cards : kind === "fulfil" ? fulBoard?.cards : kind === "logistics" ? logiBoard?.cards : kind === "sales" || kind === "fire" ? salesBoard?.cards : board.cards;
    if (cards?.has(id)) {
      wantOpen.current = null;
      setOpen({ id, merge: false });
    }
  }, [boardKind, board, aedBoard, fulBoard, logiBoard, salesBoard, fireSet]); // eslint-disable-line react-hooks/exhaustive-deps

  // A flagged card opens the side-by-side merge view; anything else opens its details.
  const openCard = (c: CardView) => setOpen({ id: c.id, merge: c.flaggedWith.length > 0 });
  const current = open ? (aedMode ? aedBoard?.cards : fulfilMode ? fulBoard?.cards : logiMode ? logiBoard?.cards : salesMode ? salesBoard?.cards : board.cards)?.get(open.id) : undefined;
  const candidates = current && open?.merge && (boardKind === "training" || salesMode) ? mergeCandidates(current.id, salesMode ? salesBoard!.cards : board.cards) : [];
  const mergeGroup = candidates.length > 1 ? candidates : null;

  return (
    <div ref={pageRef} className="fu-page" style={colH ? ({ "--fu-col-h": `${colH}px` } as React.CSSProperties) : undefined}>
      {/* One board on another page: no title or count line (the columns carry the counts); tabs and Clear logs go in the toolbar. */}
      {!only && <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {!only && <h1 className="text-[20px] font-semibold leading-tight tracking-tight">{aedMode ? "AedSmartx Training" : fulfilMode ? "Fulfillment" : logiMode ? "Logistics" : fireMode ? "Fire Safety" : salesMode ? "Sales" : "Follow-ups"}</h1>}
          <p className="text-[12.5px] text-muted">
            {salesMode ? (
              <>
                {overdueMode && overdue ? <>{salesCols.s_invoice.length} overdue invoices · {fmtINR(overdue.owed, true)} owed in all · most overdue first</> : <>
                {!fireMode && <>{salesCols.s_lead.length.toLocaleString("en-IN")} potential customers · </>}{salesCols.s_quote.length} quotations · {salesCols.s_pi.length} performa invoices · {salesCols.s_invoice.length} invoices · {salesCols.s_paid.length} payments · {salesCols.s_lost.length} lost</>}
                {sales.data?.windowStart && <> · {fireMode ? "deals with Fire Safety items" : "everything but training and Fire Safety"}, since {fmtDate(sales.data.windowStart, { day: "numeric", month: "short", year: "numeric" })}</>}
                {sales.data?.pending ? <> · payments of {sales.data.pending} paid invoices still being read from Zoho</> : null}
              </>
            ) : logiMode ? (
              <>
                {logiCols.logi_aed.length} AED invoices · {logiCols.logi_stl.length} sent to logistics · {logiCols.logi_paid.length} payment received · {logiCols.logi_packages.length} packages · {logiCols.logi_shipments.length} shipments · {logiCols.logi_received.length} received
              </>
            ) : fulfilMode ? (
              <>
                {fulCols.ful_completed.length} training completed · {fulCols.ful_gratitude.length} gratitude email sent · {fulCols.ful_generated.length} certificates generated · {fulCols.ful_logistics.length} sent to logistics
                {" "}· completed trainings from the training board
              </>
            ) : aedMode ? (
              <>
                {aedCols.aed_invoices.length} invoices · {aedCols.aed_contacted.length} contacted · {aedCols.aed_training.length} scheduled · {aedCols.aed_completed.length} completed · {aedCols.aed_not_required.length} not required
                {aed.data?.windowStart && <> · AED invoices since {fmtDate(aed.data.windowStart, { day: "numeric", month: "short", year: "numeric" })}</>}
              </>
            ) : <>
            {leads.length.toLocaleString("en-IN")} potential leads · {quotes.length} quotations · {pis.length} performa invoices · {scheduled.length} scheduled · {completed.length} completed · {invoiced.length} invoices · {paid.length} payments · {lost.length} lost · {potential.length} potential
            {data?.windowStart && <> · documents since {fmtDate(data.windowStart, { day: "numeric", month: "short", year: "numeric" })}</>}
            </>}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isAdmin(member) && <ClearLogs member={member} boardName={BOARD_LABEL[boardKind]} cards={(aedMode ? aedBoard?.cards : fulfilMode ? fulBoard?.cards : logiMode ? logiBoard?.cards : salesMode ? salesBoard?.cards : undefined) ?? board.cards} />}
          {/* The same top-right tools as every page (owner, 23 Nov: Sync now, the palette, Sign out). */}
          <span className={only ? "hidden" : "hidden items-center gap-2 lg:inline-flex"}>
          <HeaderTools />
          <span className="inline-flex items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-1.5 text-[13px] shadow-card">
            <Avatar name={member.name} />
            <span className="font-medium text-ink">{member.name}</span>
            <button className={btn.quiet} onClick={onSignOut}>Sign out</button>
          </span>
          </span>
        </div>
      </div>}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          {tabs}
          <div className="relative w-full sm:w-72">
            <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="9" cy="9" r="5.5" /><path d="M13.5 13.5 17 17" strokeLinecap="round" /></svg>
            <input className={`${inputCls} !h-9 pl-8 text-[13px]`} placeholder="Search name, alias, phone, email, quote no." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {(boardKind === "training" || salesMode) && deletedCount > 0 && (
            <label className="inline-flex items-center gap-2 text-[13px] text-muted">
              <input type="checkbox" className="size-3.5 accent-[var(--brand)]" checked={showDeleted} onChange={(e) => setShowDeleted(e.target.checked)} />
              Show deleted ({deletedCount})
            </label>
          )}
          {logiMode && hiddenCount > 0 && (
            <label className="inline-flex items-center gap-2 text-[13px] text-muted" title="Show the AED cards that were hidden — open one to bring it back">
              <input type="checkbox" className="size-3.5 accent-[var(--brand)]" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
              Unhide cards ({hiddenCount})
            </label>
          )}
          {!overdueMode && <DateFilterButton value={dateFilter} onChange={setDateFilter} />}
          {salesMode && overdue && (
            <button type="button" onClick={() => setOverdueOnly((v) => !v)} aria-pressed={overdueMode}
              title={overdueMode ? "Back to the whole board and its dates" : "Only the invoices past their due date and not paid in full, most overdue first, whatever the dates"}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium ${overdueMode ? "border-high bg-high-bg text-high" : "border-line bg-surface text-ink-2 hover:border-line-strong"}`}>
              <span className="size-2 rounded-full bg-high" aria-hidden />
              Overdue · {overdue.cards.length.toLocaleString("en-IN")} · {fmtINR(overdue.owed, true)}
              {overdueMode && <span aria-hidden className="ml-0.5 text-[15px] leading-none">×</span>}
            </button>
          )}
          {salesMode && salesBoard && hasFullAccess(member) && <MergeAll cards={salesBoard.cards} member={member} />}
          <div className="ml-auto flex min-w-0 max-w-full items-center gap-2 text-[12px] text-muted">
            {/* Sync now, last and next sync live in the sidebar (every page); the board only flags a problem. */}
            {sync?.error && <span className="text-high">Zoho sync issue: {sync.error}</span>}
            {only && isAdmin(member) && <ClearLogs member={member} boardName={BOARD_LABEL[boardKind]} cards={(aedMode ? aedBoard?.cards : fulfilMode ? fulBoard?.cards : logiMode ? logiBoard?.cards : salesMode ? salesBoard?.cards : undefined) ?? board.cards} />}
            <span className="inline-flex items-center gap-1">
              <SlideButton dir="left" disabled={offset === 0} onClick={() => move(-1)} />
              <SlideButton dir="right" disabled={offset >= maxOffset} onClick={() => move(1)} />
            </span>
            {allowed.length > 1 && (
              <span className="no-scrollbar inline-flex min-w-0 items-center gap-1.5 overflow-x-auto">
                <span className="text-[12px] text-muted">Board</span>
                <Segmented value={boardKind} onChange={switchBoard} options={allowed.map((b) => ({ value: b, label: BOARD_LABEL[b] }))} />
              </span>
            )}
          </div>
        </div>
        {/* perView columns fill the width; the track slides one column (width + gap) per step. */}
        <div className="p-3">
          <div ref={viewRef} className="overflow-clip" {...swipe}>
            <div
              className="grid grid-flow-col gap-2 transition-transform duration-300 ease-out motion-reduce:transition-none"
              style={{
                gridAutoColumns: `calc((100% - ${perView - 1} * ${GAP_PX}px) / ${perView})`,
                transform: `translateX(calc(-${offset} * ((100% - ${perView - 1} * ${GAP_PX}px) / ${perView} + ${GAP_PX}px)))`,
              }}
            >
              {shownStages.map((s, i) => (
                <div key={s.key} className="grid min-w-0" inert={i < offset || i >= offset + perView}>
                  <Column stage={s} cards={byStage[s.key]} onOpen={openCard} onAdd={s.key === "potential" && data ? () => setAdding(true) : undefined} loading={loading && !sync} filtered={Boolean(dateFilter) && !overdueMode} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {adding && <AddPotentialModal cards={board.cards} member={member} onClose={() => setAdding(false)} />}
      {current && aedMode && <AedCardModal card={current} cards={aedBoard!.cards} member={member} options={options} onClose={() => setOpen(null)} />}
      {current && logiMode && current.logiAed && <LogiAedModal card={current} cards={logiBoard!.cards} member={member} options={options} onClose={() => setOpen(null)} />}
      {current && logiMode && !current.logiAed && (
        <LogisticsModal card={current} cards={logiBoard!.cards} trainingCards={board.cards} member={member} options={options} onClose={() => setOpen(null)} onSwitch={(id) => setOpen({ id, merge: false })} />
      )}
      {current && fulfilMode && <FulfillmentModal card={current} cards={fulBoard!.cards} trainingCards={board.cards} member={member} options={options} onClose={() => setOpen(null)} />}
      {current && salesMode && mergeGroup && (
        <MergeModal key={`merge:${current.id}`} group={mergeGroup} initialId={current.id} cards={salesBoard!.cards} member={member} options={options}
          onClose={() => setOpen(null)} onOpen={(id) => setOpen({ id, merge: false })} />
      )}
      {current && salesMode && !mergeGroup && (
        <SalesModal card={current} cards={salesBoard!.cards} member={member} options={options} onClose={() => setOpen(null)} onReviewMerge={() => setOpen({ id: current.id, merge: true })} />
      )}
      {current && boardKind === "training" && mergeGroup && (
        <MergeModal
          key={`merge:${current.id}`}
          group={mergeGroup}
          initialId={current.id}
          cards={board.cards}
          member={member}
          options={options}
          onClose={() => setOpen(null)}
          onOpen={(id) => setOpen({ id, merge: false })}
        />
      )}
      {current && boardKind === "training" && !mergeGroup && (
        <CardModal
          card={current}
          cards={board.cards}
          member={member}
          options={options}
          onClose={() => setOpen(null)}
          onReviewMerge={() => setOpen({ id: current.id, merge: true })}
        />
      )}
    </div>
  );
}

/* ---------------- Page: pick a member first, every time Follow-ups opens ---------------- */

export function FollowUpBoard({ initialQuery = "", initialOpen, only, tabs }: { initialQuery?: string; initialOpen?: string | null; only?: BoardKind; tabs?: React.ReactNode }) {
  // The app shell shows the sign-in screen until someone is signed in.
  const { member, signOut } = useSession();
  if (!member) return null;
  if (only && !boardsFor(member).includes(only)) return null;
  return <Board member={member} onSignOut={signOut} initialQuery={initialQuery} initialOpen={initialOpen} only={only} tabs={tabs} />;
}

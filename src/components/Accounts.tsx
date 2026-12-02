"use client";

import { useEffect, useMemo, useState } from "react";
import type { AccCustomer, AccInvoice, Finance, Marks } from "@/lib/accountsRules";
import { fmtDate, fmtINR } from "@/lib/dates";
import { btn, inputCls } from "./ui";
import { GAP_PX, SlideButton, useColumnWindow, useFitHeight } from "./columnWindow";

/*
 * Accounts → Overdue invoices (owner, 2 Dec): a column per customer with overdue invoices (the customer with the newest
 * invoice first, newest invoice on top), sliding like the Follow-ups board. Each invoice: billed and overdue amounts,
 * delivered / completed and when (SureShip's delivery date when it has one), submitted, emailed, expected payment date.
 * Each customer: their finance person. Saved as it's ticked / picked (api/accounts, lib/accounts.ts).
 */

const COL_W = 272;
const day = (s: string) => fmtDate(s, { day: "numeric", month: "short", year: "numeric" });
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const lateBy = (due: string) => (due ? Math.max(0, Math.round((Date.parse(today()) - Date.parse(due)) / 86_400_000)) : 0);

type Res = { customers: AccCustomer[]; error?: string };

export function Accounts() {
  const [res, setRes] = useState<Res | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/accounts").then((r) => r.json()).then((j: Res) => setRes(j)).catch(() => setRes({ customers: [], error: "Couldn't reach the server" }));
  }, []);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (res?.customers ?? []).filter((c) => !k || c.name.toLowerCase().includes(k) || c.invoices.some((i) => i.number.toLowerCase().includes(k)) || Boolean(c.finance && `${c.finance.name} ${c.finance.email} ${c.finance.phone}`.toLowerCase().includes(k)));
  }, [res, q]);
  const { viewRef, perView, offset, maxOffset, move, swipe } = useColumnWindow(shown.length, COL_W);
  const { pageRef, colH } = useFitHeight();
  const count = shown.reduce((n, c) => n + c.invoices.length, 0), owed = shown.reduce((n, c) => n + c.owed, 0);

  const patchInvoice = (customerId: string, id: string, p: Partial<AccInvoice>) =>
    setRes((r) => r && { ...r, customers: r.customers.map((c) => (c.id !== customerId ? c : { ...c, invoices: c.invoices.map((i) => (i.id === id ? { ...i, ...p } : i)) })) });
  /** Saves at once; puts it back as it was when the server says no. */
  const mark = async (c: AccCustomer, i: AccInvoice, marks: Marks) => {
    const before: Partial<AccInvoice> = Object.fromEntries(Object.keys(marks).map((k) => [k, i[k as keyof AccInvoice]]));
    const local: Partial<AccInvoice> = { ...marks, ...("doneOn" in marks ? { fromSureship: false, doneOn: marks.doneOn || undefined } : {}), ...("epd" in marks ? { epd: marks.epd || undefined } : {}) };
    patchInvoice(c.id, i.id, local);
    setError("");
    const r = await fetch("/api/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invoiceId: i.id, marks }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach the server" }));
    if (r.error) { patchInvoice(c.id, i.id, { ...before, fromSureship: i.fromSureship }); setError(`${i.number}: ${r.error}`); }
  };
  const saveFinance = async (c: AccCustomer, f: Finance): Promise<string | null> => {
    const r = await fetch("/api/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ customerId: c.id, finance: f }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach the server" }));
    if (r.error) return r.error;
    setRes((x) => x && { ...x, customers: x.customers.map((y) => (y.id === c.id ? { ...y, finance: r.finance ?? undefined } : y)) });
    return null;
  };

  return (
    <div ref={pageRef} className="fu-page" style={colH ? ({ "--fu-col-h": `${colH}px` } as React.CSSProperties) : undefined}>
      <div className="rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <input className={`${inputCls} !h-9 min-w-0 max-w-xs flex-1 text-[14px]`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer, invoice, finance person" aria-label="Search overdue invoices" />
          {res && !res.error && <span className="text-[13px] text-muted"><b className="font-semibold text-high">{count.toLocaleString("en-IN")} overdue</b> · {fmtINR(owed, true)} · {shown.length} customers</span>}
          {error && <span className="text-[13px] font-medium text-high">{error}</span>}
          <span className="ml-auto inline-flex items-center gap-1">
            <SlideButton dir="left" disabled={offset === 0} onClick={() => move(-1)} />
            <SlideButton dir="right" disabled={offset >= maxOffset} onClick={() => move(1)} />
          </span>
        </div>
        <div className="p-3">
          {!res ? <p className="px-2 py-10 text-center text-[14px] text-muted" data-col-body>Reading the invoices…</p>
            : res.error ? <p className="px-2 py-10 text-center text-[14px] text-high" data-col-body>{res.error}</p>
            : !shown.length ? <p className="px-2 py-10 text-center text-[14px] text-muted" data-col-body>{q ? "Nothing matches." : "No overdue invoices."}</p>
            : (
              <div ref={viewRef} className="overflow-clip" {...swipe}>
                <div className="grid grid-flow-col gap-2 transition-transform duration-300 ease-out motion-reduce:transition-none"
                  style={{ gridAutoColumns: `calc((100% - ${perView - 1} * ${GAP_PX}px) / ${perView})`, transform: `translateX(calc(-${offset} * ((100% - ${perView - 1} * ${GAP_PX}px) / ${perView} + ${GAP_PX}px)))` }}>
                  {shown.map((c, n) => (
                    <div key={c.id} className="grid min-w-0" inert={n < offset || n >= offset + perView}>
                      <Column c={c} onMark={(i, m) => mark(c, i, m)} onFinance={(f) => saveFinance(c, f)} />
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}

function Column({ c, onMark, onFinance }: { c: AccCustomer; onMark: (i: AccInvoice, m: Marks) => void; onFinance: (f: Finance) => Promise<string | null> }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl bg-surface-2/60">
      <div className="rounded-t-xl border-b border-line px-3 py-2">
        <p data-col-name className="line-clamp-2 text-[13.5px] font-semibold leading-tight text-ink" title={c.name}>{c.name}</p>
        <p className="mt-0.5 text-[12.5px] text-muted"><b className="num font-semibold text-high">{fmtINR(c.owed)}</b> overdue · {c.invoices.length} {c.invoices.length === 1 ? "invoice" : "invoices"}</p>
        <FinanceLine f={c.finance} onSave={onFinance} />
      </div>
      <div className="no-scrollbar space-y-2 overflow-y-auto p-2" data-col-body style={{ height: "var(--fu-col-h)" }}>
        {c.invoices.map((i) => <Card key={i.id} i={i} onMark={(m) => onMark(i, m)} />)}
      </div>
    </div>
  );
}

/** The customer's finance person: one line, or a small form to add / change it. */
function FinanceLine({ f, onSave }: { f?: Finance; onSave: (f: Finance) => Promise<string | null> }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState<Finance>({ name: "", phone: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const open = () => { setV(f ?? { name: "", phone: "", email: "" }); setErr(""); setEdit(true); };
  const save = async () => { setBusy(true); const e = await onSave(v); setBusy(false); if (e) setErr(e); else setEdit(false); };
  if (!edit) return f ? (
    <button type="button" onClick={open} className="mt-1 block w-full min-w-0 rounded-md text-left text-[12.5px] text-ink-2 hover:bg-surface" title="Finance person: click to change">
      <span className="block truncate font-medium text-ink">{f.name || "Finance person"}</span>
      {(f.phone || f.email) && <span className="block truncate text-muted">{[f.phone, f.email].filter(Boolean).join(" · ")}</span>}
    </button>
  ) : <button type="button" onClick={open} className="mt-1 text-[12.5px] font-semibold text-brand hover:underline">+ Finance person</button>;
  const field = (k: keyof Finance, label: string, type = "text") => (
    <input className={`${inputCls} !h-7 text-[12.5px]`} type={type} value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} placeholder={label} aria-label={label} />
  );
  return (
    <div className="mt-1.5 space-y-1">
      {field("name", "Full name")}
      {field("phone", "Contact number", "tel")}
      {field("email", "Email address", "email")}
      {err && <p className="text-[12px] text-high">{err}</p>}
      <div className="flex justify-end gap-1">
        <button type="button" className="h-7 rounded-md px-2 text-[12.5px] text-muted hover:text-ink" onClick={() => setEdit(false)}>Cancel</button>
        <button type="button" className={`${btn.primary} !h-7 !px-3 !text-[12.5px]`} onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}

function Card({ i, onMark }: { i: AccInvoice; onMark: (m: Marks) => void }) {
  const late = lateBy(i.due);
  const done = i.kind === "service" ? "Completed" : "Delivered";
  const date = `${inputCls} !h-7 !w-[8.6rem] !px-2 text-[12.5px]`;
  const tick = (k: "submitted" | "emailed", label: string) => (
    <label className="inline-flex cursor-pointer items-center gap-1.5"><input type="checkbox" className="accent-[var(--brand)]" checked={i[k]} onChange={(e) => onMark({ [k]: e.target.checked })} />{label}</label>
  );
  return (
    <div className="rounded-lg border border-line bg-surface p-2.5 text-[12.5px] text-ink-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="num truncate text-[13.5px] font-semibold text-ink">{i.number}</span>
        {late > 0 && <span className="shrink-0 rounded-full bg-high-bg px-2 py-0.5 text-[11.5px] font-semibold text-high" title={`Due ${day(i.due)}`}>{late} d late</span>}
      </div>
      <p className="text-muted">{day(i.date)}</p>
      <div className="mt-1.5 grid grid-cols-2 gap-1">
        <span><span className="block text-[11.5px] text-muted">Billed</span><b className="num font-semibold text-ink">{fmtINR(i.total)}</b></span>
        <span><span className="block text-[11.5px] text-muted">Overdue</span><b className="num font-semibold text-high">{fmtINR(i.balance)}</b></span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-ink"><input type="checkbox" className="accent-[var(--brand)]" checked={i.delivered} onChange={(e) => onMark({ delivered: e.target.checked })} />{done}</label>
        <input type="date" className={date} value={i.doneOn ?? ""} onChange={(e) => onMark({ doneOn: e.target.value, ...(e.target.value && !i.delivered ? { delivered: true } : {}) })} aria-label={`${done} on`} title={i.fromSureship ? "Delivery date from SureShip" : `${done} on`} />
        {i.fromSureship && <span className="text-[11.5px] text-muted">SureShip</span>}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">{tick("submitted", "Submitted")}{tick("emailed", "Emailed")}</div>
      <label className="mt-1.5 flex items-center gap-2"><span className="text-muted" title="Expected payment date">EPD</span><input type="date" className={date} value={i.epd ?? ""} onChange={(e) => onMark({ epd: e.target.value })} aria-label="Expected payment date" /></label>
    </div>
  );
}

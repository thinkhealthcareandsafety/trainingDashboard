"use client";

import { useEffect, useMemo, useState } from "react";
import type { AccCustomer, AccInvoice, Finance, Marks } from "@/lib/accountsRules";
import { fmtDate, fmtINR } from "@/lib/dates";
import { Modal, btn, inputCls } from "./ui";

/*
 * Accounts → Overdue invoices (owner, 2 Dec): a block per customer with overdue invoices, top to bottom (owner: "top to
 * bottom cards would look better"; the customer with the newest invoice first), their invoice numbers side by side, newest
 * first; clicking one opens its details (owner: "just invoice numbers first, clicking … should open a modal"). Each invoice: billed and overdue amounts,
 * delivered / completed and when (SureShip's delivery date when it has one), submitted, emailed, expected payment date.
 * Each customer: their finance person. Saved as it's ticked / picked (api/accounts, lib/accounts.ts).
 */

const day = (s: string) => fmtDate(s, { day: "numeric", month: "short", year: "numeric" });
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const lateBy = (due: string) => (due ? Math.max(0, Math.round((Date.parse(today()) - Date.parse(due)) / 86_400_000)) : 0);

type Res = { customers: AccCustomer[]; error?: string };

export function Accounts() {
  const [res, setRes] = useState<Res | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<{ c: string; i: string } | null>(null);
  useEffect(() => {
    fetch("/api/accounts").then((r) => r.json()).then((j: Res) => setRes(j)).catch(() => setRes({ customers: [], error: "Couldn't reach the server" }));
  }, []);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (res?.customers ?? []).filter((c) => !k || c.name.toLowerCase().includes(k) || c.invoices.some((i) => i.number.toLowerCase().includes(k)) || Boolean(c.finance && `${c.finance.name} ${c.finance.email} ${c.finance.phone}`.toLowerCase().includes(k)));
  }, [res, q]);
  const openC = open ? res?.customers.find((c) => c.id === open.c) : undefined;
  const openI = openC?.invoices.find((i) => i.id === open?.i);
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputCls} !h-9 min-w-0 max-w-xs flex-1 text-[14px]`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer, invoice, finance person" aria-label="Search overdue invoices" />
        {res && !res.error && <span className="text-[14px] text-muted"><b className="font-semibold text-ink">{count.toLocaleString("en-IN")} overdue</b> · {fmtINR(owed, true)} · {shown.length} customers</span>}
        {error && <span className="text-[13px] font-medium text-high">{error}</span>}
      </div>
      {!res ? <p className="py-10 text-center text-[14px] text-muted">Reading the invoices…</p>
        : res.error ? <p className="py-10 text-center text-[14px] text-high">{res.error}</p>
        : !shown.length ? <p className="py-10 text-center text-[14px] text-muted">{q ? "Nothing matches." : "No overdue invoices."}</p>
        : shown.map((c) => <Customer key={c.id} c={c} onOpen={(i) => setOpen({ c: c.id, i: i.id })} onFinance={(f) => saveFinance(c, f)} />)}
      {openC && openI && <Details c={openC} i={openI} error={error} onMark={(m) => mark(openC, openI, m)} onFinance={(f) => saveFinance(openC, f)} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Customer({ c, onOpen, onFinance }: { c: AccCustomer; onOpen: (i: AccInvoice) => void; onFinance: (f: Finance) => Promise<string | null> }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="truncate text-[16px] font-semibold text-ink" title={c.name}>{c.name}</h2>
          <p className="text-[13.5px] text-muted"><b className="num font-semibold text-ink">{fmtINR(c.owed)}</b> overdue · {c.invoices.length} {c.invoices.length === 1 ? "invoice" : "invoices"}</p>
        </div>
        <div className="w-full max-w-xs sm:w-auto"><FinanceLine f={c.finance} onSave={onFinance} /></div>
      </div>
      <div className="mt-2 grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(11rem,1fr))]">
        {c.invoices.map((i) => <Chip key={i.id} i={i} onClick={() => onOpen(i)} />)}
      </div>
    </section>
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
    <button type="button" onClick={open} className="block w-full min-w-0 rounded-md px-1 text-left text-[12.5px] text-ink-2 hover:bg-surface-2" title="Finance person: click to change">
      <span className="block truncate font-medium text-ink">{f.name || "Finance person"}</span>
      {(f.phone || f.email) && <span className="block truncate text-muted">{[f.phone, f.email].filter(Boolean).join(" · ")}</span>}
    </button>
  ) : <button type="button" onClick={open} className="text-[12.5px] font-semibold text-brand hover:underline">+ Finance person</button>;
  const field = (k: keyof Finance, label: string, type = "text") => (
    <input className={`${inputCls} !h-7 text-[12.5px]`} type={type} value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} placeholder={label} aria-label={label} />
  );
  return (
    <div className="space-y-1">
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

/** An invoice number to click: how late it is, and a dot each for delivered, submitted and emailed. */
function Chip({ i, onClick }: { i: AccInvoice; onClick: () => void }) {
  const late = lateBy(i.due);
  const dot = (on: boolean, label: string) => <span className={`size-2 rounded-full ${on ? "bg-low" : "bg-line-strong"}`} title={`${label}: ${on ? "yes" : "not yet"}`} />;
  return (
    <button type="button" onClick={onClick} className="press rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-left hover:border-line-strong hover:bg-surface-2">
      <span className="num block truncate text-[15.5px] font-semibold text-ink">{i.number}</span>
      <span className="mt-1 flex items-center justify-between gap-2">
        <span className={`text-[13px] ${late > 60 ? "font-semibold text-medium" : "text-ink-2"}`}>{late ? `${late} d late` : day(i.date)}</span>
        <span className="inline-flex items-center gap-1" aria-hidden>{dot(i.delivered, i.kind === "service" ? "Completed" : "Delivered")}{dot(i.submitted, "Submitted")}{dot(i.emailed, "Emailed")}</span>
      </span>
    </button>
  );
}

/**
 * One invoice's details, in a window (owner, 2 Dec): who and what first (customer, finance contact, invoice number and
 * date, due date), then the money (billed, paid, remaining), then what's been done and the expected payment date, which
 * shows the due date until one is picked.
 */
function Details({ c, i, error, onMark, onFinance, onClose }: { c: AccCustomer; i: AccInvoice; error: string; onMark: (m: Marks) => void; onFinance: (f: Finance) => Promise<string | null>; onClose: () => void }) {
  const late = lateBy(i.due);
  const done = i.kind === "service" ? "Completed" : "Delivered";
  const date = `${inputCls} !h-9 !w-44 text-[14px]`;
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-start gap-3 py-2">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 text-[14px] text-ink">{value}</dd>
    </div>
  );
  const money = (label: string, v: number, tone = "text-ink") => (
    <div className="min-w-0 rounded-xl bg-surface-2 px-3 py-2.5"><p className="truncate text-[12px] text-muted">{label}</p><p className={`num truncate text-[16px] font-semibold ${tone}`}>{fmtINR(v)}</p></div>
  );
  const ask = (k: "submitted" | "emailed", question: string) => (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-[14px] text-ink">
      <span>{question} <span className="text-muted">Check if yes.</span></span>
      <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand)]" checked={i[k]} onChange={(e) => onMark({ [k]: e.target.checked })} />
    </label>
  );
  const section = "text-[12px] font-semibold uppercase tracking-wide text-muted";
  return (
    <Modal open onClose={onClose} title="Invoice details" wide>
      <dl className="divide-y divide-line rounded-xl border border-line px-3">
        {row("Customer name", <span className="font-semibold">{c.name}</span>)}
        {row("Finance contact", <FinanceLine f={c.finance} onSave={onFinance} />)}
        {row("Invoice number", <span className="num font-semibold">{i.number}</span>)}
        {row("Invoice date", day(i.date))}
        {row("Due date", <>{i.due ? day(i.due) : "—"}{late > 0 && <span className="ml-2 rounded-full bg-medium-bg px-2 py-0.5 text-[12.5px] font-semibold text-medium">{late} days late</span>}</>)}
      </dl>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {money("Billed", i.total)}
        {money("Payment done", Math.max(0, i.total - i.balance), "text-low")}
        {money("Remaining payment", i.balance, "text-medium")}
      </div>
      <p className={`${section} mt-4`}>Status</p>
      <div className="mt-1.5 divide-y divide-line rounded-xl border border-line px-3">
        <div className="flex flex-wrap items-center justify-between gap-2 py-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-ink"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={i.delivered} onChange={(e) => onMark({ delivered: e.target.checked })} />{done}</label>
          <input type="date" className={date} value={i.doneOn ?? ""} onChange={(e) => onMark({ doneOn: e.target.value, ...(e.target.value && !i.delivered ? { delivered: true } : {}) })} aria-label={`${done} on`} title={i.fromSureship ? "Delivery date from SureShip" : `${done} on`} />
        </div>
        {ask("submitted", "Is the invoice submitted?")}
        {ask("emailed", "Is the invoice emailed?")}
        <div className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="text-[14px] text-ink">Expected payment date <span className="text-muted">{i.epd ? "" : "(the due date until you pick one)"}</span></span>
          <input type="date" className={date} value={i.epd ?? i.due ?? ""} onChange={(e) => onMark({ epd: e.target.value })} aria-label="Expected payment date" />
        </div>
      </div>
      {error && <p className="mt-2 text-[13px] text-high">{error}</p>}
      <p className="mt-3 text-[12px] text-muted">Saved as you change it.</p>
    </Modal>
  );
}

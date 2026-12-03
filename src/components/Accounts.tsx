"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AGE_BUCKETS, type AccCustomer, type AccInvoice, type AgeKey, type Finance, type FinanceChoices, type Marks, type Note, type OverdueSummary, type SortKey, bucketOf, daysLate, filterCustomers, overdueSummary, sortCustomers } from "@/lib/accountsRules";
import { fmtDate, fmtINR } from "@/lib/dates";
import { zohoUrl } from "@/lib/zohoLinks";
import { Modal, Segmented, btn, inputCls } from "./ui";
import { FinanceSelect, loadFinanceChoices } from "./FinancePicker";
import { loadMain } from "@/lib/pageFirst";

/*
 * Accounts → Overdue invoices (owner, 2 Dec), made for chasing payments: search, one summary line and a sort (newest /
 * biggest due / most late); a block per customer, top to bottom, with their finance person (Call / Email) and their invoice
 * tiles (amount due, days late, "Not submitted" / "Not emailed" when so). A tile opens the invoice's window: details,
 * billed / paid / remaining, status (delivered or completed, submitted, emailed, expected payment date), Invoice PDF,
 * Open in Zoho Books, notes; ‹ › or the arrow keys go through the customer's invoices. Saved as it's changed
 * (api/accounts, lib/accounts.ts).
 * On top (owner, 3 Dec: "a proper UI nice looking dashboard", after the first figures were taken out on 2 Dec): the
 * overdue total and counts, how late the money is (an age bar whose pieces filter the page) and what's expected to come
 * in this week (also a filter). The figures follow the filters; "of ₹…" keeps the whole in view.
 */

const day = (s: string) => fmtDate(s, { day: "numeric", month: "short", year: "numeric" });
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const lateBy = (due: string) => daysLate(due, today());
const short = (s: string) => fmtDate(s, { day: "numeric", month: "short" });
const AGE_VAR: Record<AgeKey, number> = { "0-30": 1, "31-60": 2, "61-90": 3, "90+": 4 };
const ageLabel = (k: AgeKey) => AGE_BUCKETS.find((b) => b.key === k)!.label;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const SORT_KEY = "th.accounts.sort";
const SORTS: { value: SortKey; label: string }[] = [{ value: "newest", label: "Newest" }, { value: "due", label: "Biggest due" }, { value: "late", label: "Most late" }];

type Res = { customers: AccCustomer[]; error?: string };
const isZohoId = (id: string) => /^\d{6,25}$/.test(id);
/**
 * The customer's finance person (owner, 3 Dec): the one on their newest invoice's PI, else their Finance contact in Zoho
 * once read, else the one we used last. An invoice without its own shows this one.
 */
const withZoho = (c: AccCustomer, z?: FinanceChoices): AccCustomer => {
  const fromInvoice = c.invoices.find((i) => i.finance)?.finance;
  return { ...c, finance: fromInvoice ?? (z ? z.pick ?? z.choices[0] : c.finance) };
};
const FROM = { here: "set here", pi: "from its PI" } as const;
const post = (body: unknown) => fetch("/api/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach the server" }));

export function Accounts() {
  const [res, setRes] = useState<Res | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<{ c: string; i: string } | null>(null);
  const [zoho, setZoho] = useState<Record<string, FinanceChoices>>({});
  const [bucket, setBucket] = useState<AgeKey | null>(null);
  const [week, setWeek] = useState(false);
  useEffect(() => {
    try { const s = localStorage.getItem(SORT_KEY); if (s === "due" || s === "late") setSort(s); } catch {}
    // A copy got ready ahead (pageFirst) shows at once, then the newest quietly.
    let asked = "";
    loadMain<Res>("/api/accounts", (j, fresh) => {
      if (fresh && j.error) { setRes((had) => (had && !had.error ? had : j)); return; }
      setRes(j);
      // Then each customer's Finance contacts from Zoho (the invoices don't wait for it).
      const ids = (j.customers ?? []).map((c) => c.id).filter(isZohoId);
      const key = ids.join(",");
      if (ids.length && key !== asked) { asked = key; loadFinanceChoices(ids).then(setZoho).catch(() => {}); }
    }, () => setRes((had) => had ?? { customers: [], error: "Couldn't reach the server" }));
  }, []);
  const customers = useMemo(() => (res?.customers ?? []).map((c) => withZoho(c, zoho[c.id])), [res, zoho]);
  const pickSort = (s: SortKey) => { setSort(s); try { localStorage.setItem(SORT_KEY, s); } catch {} };

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    const list = filterCustomers(customers, { bucket, week, today: today() }).flatMap((c) => {
      const has = (f?: Finance) => Boolean(f && `${f.name} ${f.email} ${f.phone}`.toLowerCase().includes(k));
      const hit = !k || c.name.toLowerCase().includes(k) || has(c.finance);
      const invoices = hit ? c.invoices : c.invoices.filter((i) => i.number.toLowerCase().includes(k) || has(i.finance));
      return invoices.length ? [{ ...c, invoices, owed: invoices.reduce((n, i) => n + i.balance, 0) }] : [];
    });
    return sortCustomers(list, sort);
  }, [customers, q, sort, bucket, week]);
  const all = useMemo(() => overdueSummary(customers, today()), [customers]);
  const view = useMemo(() => overdueSummary(shown, today()), [shown]);
  const filtered = Boolean(bucket || week || q.trim());
  const openC = open ? customers.find((c) => c.id === open.c) : undefined;
  const openI = openC?.invoices.find((i) => i.id === open?.i);

  const patchInvoice = (customerId: string, id: string, p: Partial<AccInvoice>) =>
    setRes((r) => r && { ...r, customers: r.customers.map((c) => (c.id !== customerId ? c : { ...c, invoices: c.invoices.map((i) => (i.id === id ? { ...i, ...p } : i)) })) });
  /** Saves at once; puts it back as it was when the server says no. */
  const mark = async (c: AccCustomer, i: AccInvoice, marks: Marks) => {
    const before: Partial<AccInvoice> = Object.fromEntries(Object.keys(marks).map((k) => [k, i[k as keyof AccInvoice]]));
    const local: Partial<AccInvoice> = { ...marks, ...("doneOn" in marks ? { fromSureship: false, doneOn: marks.doneOn || undefined } : {}), ...("epd" in marks ? { epd: marks.epd || undefined } : {}) };
    patchInvoice(c.id, i.id, local);
    setError("");
    const r = await post({ invoiceId: i.id, marks });
    if (r.error) { patchInvoice(c.id, i.id, { ...before, fromSureship: i.fromSureship }); setError(`${i.number}: ${r.error}`); }
  };
  const addNote = async (c: AccCustomer, i: AccInvoice, text: string): Promise<string | null> => {
    const r = await post({ invoiceId: i.id, note: text });
    if (r.error) return r.error;
    patchInvoice(c.id, i.id, { notes: r.notes as Note[] });
    return null;
  };
  /** Saved here and as a contact person on the customer in Zoho (designation Finance); the one used last is the default. */
  const saveFinance = async (c: AccCustomer, f: Finance): Promise<string | null> => {
    const r = await post({ customerId: c.id, finance: f });
    if (r.error) return r.error;
    setRes((x) => x && { ...x, customers: x.customers.map((y) => (y.id === c.id ? { ...y, finance: r.finance ?? undefined, earlier: r.earlier?.length ? r.earlier : undefined } : y)) });
    setError(r.zohoError ? `${c.name}: saved here, but Zoho didn't add the contact (${r.zohoError})` : "");
    if (isZohoId(c.id)) loadFinanceChoices([c.id], true).then((m) => setZoho((z) => ({ ...z, ...m }))).catch(() => {});
    return null;
  };

  /** One invoice's finance person, typed or picked in its window: kept on that invoice, and added to the customer in Zoho. */
  const saveInvoiceFinance = async (c: AccCustomer, i: AccInvoice, f: Finance): Promise<string | null> => {
    const r = await post({ invoiceId: i.id, finance: f });
    if (r.error) return r.error;
    patchInvoice(c.id, i.id, { finance: r.finance ?? undefined, financeFrom: r.finance ? "here" : undefined });
    setError(r.zohoError ? `${i.number}: saved here, but Zoho didn't add the contact (${r.zohoError})` : "");
    if (isZohoId(c.id)) loadFinanceChoices([c.id], true).then((m) => setZoho((z) => ({ ...z, ...m }))).catch(() => {});
    return null;
  };

  return (
    <div className="space-y-4">
      {res && !res.error && all.invoices > 0 && (
        <>
          <SummaryStrip s={view} all={all} filtered={filtered} />
          <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-[15px] font-semibold text-ink">How late the money is</h2>
              {(bucket || week) && (
                <p className="text-[14px] text-ink-2">
                  Showing {[bucket && ageLabel(bucket).toLowerCase(), week && "expected this week"].filter(Boolean).join(" · ")}
                  {" · "}<button type="button" className="font-semibold text-brand hover:underline" onClick={() => { setBucket(null); setWeek(false); }}>Clear</button>
                </p>
              )}
            </div>
            <AgeBar s={all} bucket={bucket} onPick={(k) => setBucket((b) => (b === k ? null : k))} />
            {all.week.count > 0 && <WeekLine s={all} on={week} onToggle={() => setWeek((w) => !w)} />}
          </section>
        </>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <input className={`${inputCls} !h-10 min-w-0 basis-full text-[15px] sm:max-w-sm sm:flex-1 sm:basis-auto`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer, invoice, finance person" aria-label="Search overdue invoices" />
        <span className="ml-auto inline-flex items-center gap-2 text-[13.5px] text-muted">Sort <Segmented size="md" value={sort} onChange={pickSort} options={SORTS} /></span>
      </div>
      {error && <p className="text-[14px] font-medium text-high">{error}</p>}
      {!res ? <p className="py-10 text-center text-[15px] text-muted">Reading the invoices…</p>
        : res.error ? <p className="py-10 text-center text-[15px] text-high">{res.error}</p>
        : !shown.length ? <p className="py-10 text-center text-[15px] text-muted">{filtered ? "Nothing matches." : "No overdue invoices."}</p>
        : shown.map((c) => <Customer key={c.id} c={c} onOpen={(i) => setOpen({ c: c.id, i: i.id })} onFinance={(f) => saveFinance(c, f)} />)}
      {openC && openI && (
        <Details key={openI.id} c={openC} i={openI} error={error} onMark={(m) => mark(openC, openI, m)} onNote={(t) => addNote(openC, openI, t)}
          onFinance={(f) => saveInvoiceFinance(openC, openI, f)} onGo={(id) => setOpen({ c: openC.id, i: id })} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

function Customer({ c, onOpen, onFinance }: { c: AccCustomer; onOpen: (i: AccInvoice) => void; onFinance: (f: Finance) => Promise<string | null> }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[18px] font-semibold tracking-tight text-ink" title={c.name}>{c.name}</h2>
          <p className="mt-0.5 text-[14.5px] text-ink-2"><b className="num text-[16px] font-semibold text-ink">{fmtINR(c.owed)}</b> due · {plural(c.invoices.length, "invoice")}</p>
          <MiniAge c={c} />
          <div className="mt-3"><FinanceLine customerId={c.id} customer={c.name} f={c.finance} onSave={onFinance} /></div>
        </div>
      </div>
      <div className="mt-4 grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(13rem,1fr))]">
        {c.invoices.map((i) => <Chip key={i.id} i={i} fallback={c.finance} onClick={() => onOpen(i)} />)}
      </div>
    </section>
  );
}

const linkCls = "rounded-md px-1.5 py-0.5 text-[13.5px] font-semibold text-brand hover:bg-brand-soft";

/**
 * The customer's finance person, with one-tap Call / Email; Change (or + Finance person) opens the Finance person dropdown:
 * their Finance contacts in Zoho, or + Add new (owner, 3 Dec). Saving also adds a new one to the customer in Zoho.
 */
function FinanceLine({ customerId, customer, f, from, onSave, inline = false }: { customerId: string; customer?: string; f?: Finance; from?: string; onSave: (f: Finance) => Promise<string | null>; inline?: boolean }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState<Finance | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const open = () => { setV(f ?? null); setErr(""); setEdit(true); };
  const close = useCallback(() => setEdit(false), []);
  const save = async () => { if (!v) return; setBusy(true); const e = await onSave({ name: v.name.trim(), phone: v.phone.trim(), email: v.email.trim() }); setBusy(false); if (e) setErr(e); else setEdit(false); };
  const form = (
    <div className="space-y-3">
      <FinanceSelect customerId={isZohoId(customerId) ? customerId : undefined} value={f ?? null} onChange={setV} onPI="now" />
      {err && <p className="text-[13.5px] text-high">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={btn.quiet} onClick={close}>Cancel</button>
        <button type="button" className={btn.primary} onClick={save} disabled={busy || !v?.name.trim()}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
  // On the cards (owner, 3 Dec: "a button and a popup instead of ruining the card space"): the choice opens in a window.
  // In the invoice window it stays in place (a window over a window would close both on Esc).
  if (edit && inline) return <div className="sm:w-80">{form}</div>;
  const popup = edit && (
    <Modal open onClose={close} title={f ? "Change finance person" : "Add finance person"}>
      {customer && <p className="-mt-1 mb-3 truncate text-[14px] text-muted" title={customer}>{customer}</p>}
      {form}
    </Modal>
  );
  return f ? (
    <>
    {popup}
    <div className="min-w-0 text-[14px]">
      <p className="truncate text-ink"><span className="text-muted">Finance: </span><span className="font-medium">{f.name || "—"}</span>{from && <span className="text-[13px] text-muted"> · {from}</span>}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-1">
        {f.phone && <a className={linkCls} href={`tel:${f.phone.replace(/[^\d+]/g, "")}`} title={f.phone}>Call {f.phone}</a>}
        {f.email && <a className={`${linkCls} max-w-full truncate`} href={`mailto:${f.email}`} title={f.email}>Email</a>}
        <button type="button" className="rounded-md px-1.5 py-0.5 text-[13.5px] text-muted hover:text-ink" onClick={open}>Change</button>
      </p>
    </div>
    </>
  ) : (
    <>
      {popup}
      <button type="button" onClick={open} className={`${btn.ghost} !h-8 !px-3.5 !text-[13.5px]`}>
        <span aria-hidden className="text-[15px] leading-none">+</span> Add finance person
      </button>
    </>
  );
}

/** The figures on top: the overdue total (the one big number), invoices, customers, the oldest. */
function SummaryStrip({ s, all, filtered }: { s: OverdueSummary; all: OverdueSummary; filtered: boolean }) {
  const tile = "min-w-0 rounded-2xl border border-line bg-surface px-3 py-3 sm:px-4 sm:py-3.5";
  const label = "text-[13.5px] font-medium text-muted";
  const small = (name: string, value: React.ReactNode, tone = "text-ink") => (
    <div className={tile}><p className={label}>{name}</p><p className={`mt-1 truncate text-[22px] font-bold leading-none tracking-tight sm:text-[30px] ${tone}`}>{value}</p></div>
  );
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <div className={`${tile} col-span-3 lg:col-span-1`}>
        <p className={label}>Overdue</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
          <span className="text-[48px] font-bold leading-none tracking-tight text-ink">{fmtINR(s.owed, true)}</span>
          {filtered && s.owed !== all.owed && <span className="text-[15px] text-muted">of {fmtINR(all.owed, true)}</span>}
        </p>
      </div>
      {small("Invoices", s.invoices.toLocaleString("en-IN"))}
      {small("Customers", s.customers.toLocaleString("en-IN"))}
      {small("Oldest", s.invoices ? <>{s.oldestDays}<span className="ml-1 text-[14px] font-semibold sm:text-[17px]">days</span></> : "—", s.oldestDays > 60 ? "text-medium" : "text-ink")}
    </div>
  );
}

/**
 * How late the money is: one bar split by days late (0–30, 31–60, 61–90, over 90), each piece as wide as its share of
 * the amount, light to dark amber (no red: late, not an error). A piece (or its name below) filters the page; again clears.
 */
function AgeBar({ s, bucket, onPick }: { s: OverdueSummary; bucket: AgeKey | null; onPick: (k: AgeKey) => void }) {
  const total = s.buckets.reduce((n, b) => n + b.owed, 0) || 1;
  const pct = (v: number) => Math.round((v / total) * 100);
  const name = (b: OverdueSummary["buckets"][number]) => `${ageLabel(b.key)}: ${fmtINR(b.owed)}, ${plural(b.count, "invoice")}, ${pct(b.owed)}%`;
  return (
    <div className="mt-3">
      <div className="flex h-7 w-full gap-[2px]" role="group" aria-label="Overdue amount by days late">
        {s.buckets.filter((b) => b.owed > 0).map((b) => {
          const n = AGE_VAR[b.key], share = pct(b.owed), dim = bucket && bucket !== b.key;
          return (
            <button key={b.key} type="button" onClick={() => onPick(b.key)} aria-pressed={bucket === b.key} aria-label={name(b)} title={name(b)}
              className={`min-w-[6px] rounded-[4px] px-2 text-left text-[12.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${dim ? "opacity-35" : ""} ${bucket === b.key ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : ""}`}
              style={{ flexGrow: b.owed, flexBasis: 0, background: `var(--age-${n})`, color: `var(--age-on-${n})` }}>
              {share >= 9 ? `${share}%` : ""}
            </button>
          );
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {s.buckets.map((b) => (
          <button key={b.key} type="button" disabled={!b.count} onClick={() => onPick(b.key)} aria-pressed={bucket === b.key}
            className={`rounded-xl px-2.5 py-2 text-left transition hover:bg-surface-2 disabled:cursor-default disabled:hover:bg-transparent ${bucket === b.key ? "bg-surface-2 ring-1 ring-line-strong" : ""} ${bucket && bucket !== b.key ? "opacity-60" : ""}`}>
            <span className="flex items-center gap-2 text-[13.5px] text-ink-2"><span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: `var(--age-${AGE_VAR[b.key]})` }} />{ageLabel(b.key)}</span>
            <span className="mt-0.5 block text-[17px] font-semibold text-ink">{b.count ? fmtINR(b.owed, true) : "—"}</span>
            <span className="block text-[13px] text-muted">{b.count ? plural(b.count, "invoice") : "none"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** "Expected this week": invoices whose expected payment date is in the next 7 days; a filter. */
function WeekLine({ s, on, onToggle }: { s: OverdueSummary; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={on}
      className={`mt-3 flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[14.5px] transition ${on ? "border-brand bg-brand-soft text-ink" : "border-line text-ink-2 hover:border-line-strong hover:bg-surface-2"}`}>
      <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" /></svg>
      <span>Expected this week: <b className="font-semibold text-ink">{fmtINR(s.week.owed, true)}</b> from {plural(s.week.count, "invoice")}</span>
      <span className="ml-auto text-[13px] font-semibold text-brand">{on ? "Showing · tap to clear" : "Show"}</span>
    </button>
  );
}

/** A customer's own age split, thin, under their total. */
function MiniAge({ c }: { c: AccCustomer }) {
  const parts = AGE_BUCKETS.map((b) => ({ k: b.key, v: c.invoices.filter((i) => bucketOf(lateBy(i.due)) === b.key).reduce((n, i) => n + i.balance, 0) })).filter((x) => x.v > 0);
  if (!parts.length) return null;
  return (
    <div className="mt-2 flex h-2 w-full max-w-xs gap-[2px]" role="img" aria-label={parts.map((x) => `${ageLabel(x.k)} ${fmtINR(x.v)}`).join(", ")}>
      {parts.map((x) => <span key={x.k} className="rounded-full" style={{ flexGrow: x.v, flexBasis: 0, background: `var(--age-${AGE_VAR[x.k]})` }} title={`${ageLabel(x.k)}: ${fmtINR(x.v)}`} />)}
    </div>
  );
}

/** An invoice tile: number, amount still due, days late, and what's not done yet in plain words. */
function Chip({ i, fallback, onClick }: { i: AccInvoice; fallback?: Finance; onClick: () => void }) {
  const fin = i.finance ?? fallback;
  const late = lateBy(i.due);
  const tag = "rounded-full bg-surface px-2 py-0.5 text-[12px] font-medium text-ink-2 ring-1 ring-line";
  return (
    <button type="button" onClick={onClick} className="press group relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface-2/60 py-3 pl-4 pr-3 text-left transition hover:-translate-y-px hover:border-line-strong hover:bg-surface-2 hover:shadow-sm">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: `var(--age-${AGE_VAR[bucketOf(late)]})` }} />
      <span className="flex items-center justify-between gap-2">
        <span className="num truncate text-[15.5px] font-semibold text-ink">{i.number}</span>
        {Boolean(i.notes?.length) && <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-label={`${i.notes!.length} notes`}><path d="M3 3.5h10v7H7l-3 2.5v-2.5H3z" /></svg>}
      </span>
      <span className="mt-1 flex items-baseline justify-between gap-2">
        <span className="num text-[14.5px] font-semibold text-ink">{fmtINR(i.balance)}</span>
        <span className={`text-[13px] ${late > 60 ? "font-semibold text-medium" : "text-ink-2"}`}>{late ? `${late} days late` : `due ${day(i.due)}`}</span>
      </span>
      {fin?.name && <span className="mt-1 block truncate text-[13px] text-ink-2" title={[fin.name, fin.phone, fin.email].filter(Boolean).join(" · ")}>{fin.name}</span>}
      {i.epd && <span className="mt-0.5 block text-[13px] text-muted">Expected <b className="font-semibold text-ink-2">{short(i.epd)}</b></span>}
      {(!i.submitted || !i.emailed) && (
        <span className="mt-2 flex flex-wrap gap-1">{!i.submitted && <span className={tag}>Not submitted</span>}{!i.emailed && <span className={tag}>Not emailed</span>}</span>
      )}
    </button>
  );
}

/**
 * One invoice's window: who and what (customer, finance contact, number, dates), the money, the status, the PDF / Zoho
 * links and notes; ‹ › and the arrow keys go to the customer's other invoices.
 */
function Details({ c, i, error, onMark, onNote, onFinance, onGo, onClose }: {
  c: AccCustomer; i: AccInvoice; error: string; onMark: (m: Marks) => void; onNote: (text: string) => Promise<string | null>;
  onFinance: (f: Finance) => Promise<string | null>; onGo: (id: string) => void; onClose: () => void;
}) {
  const late = lateBy(i.due);
  const done = i.kind === "service" ? "Completed" : "Delivered";
  const at = c.invoices.findIndex((x) => x.id === i.id);
  const prev = c.invoices[at - 1], next = c.invoices[at + 1];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || (e.target as HTMLElement | null)?.closest("input, textarea, select")) return;
      const to = e.key === "ArrowLeft" ? prev : next;
      if (to) { e.preventDefault(); onGo(to.id); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next, onGo]);

  const [note, setNote] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteErr, setNoteErr] = useState("");
  const saveNote = async () => { setNoteBusy(true); setNoteErr(""); const e = await onNote(note); setNoteBusy(false); if (e) setNoteErr(e); else setNote(""); };

  const date = `${inputCls} !h-10 !w-48 text-[15px]`;
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] items-center gap-3 py-2.5">
      <dt className="text-[14.5px] text-muted">{label}</dt>
      <dd className="min-w-0 text-[16px] text-ink">{value}</dd>
    </div>
  );
  const money = (label: string, v: number, tone = "text-ink") => (
    <div className="min-w-0 rounded-xl bg-surface-2 px-3.5 py-3"><p className="truncate text-[13.5px] text-muted">{label}</p><p className={`num truncate text-[20px] font-semibold ${tone}`}>{fmtINR(v)}</p></div>
  );
  const ask = (k: "submitted" | "emailed", question: string) => (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-3 text-[15.5px] text-ink">
      <span>{question} <span className="text-muted">Check if yes.</span></span>
      <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand)]" checked={i[k]} onChange={(e) => onMark({ [k]: e.target.checked })} />
    </label>
  );
  const section = "mt-4 text-[13px] font-semibold uppercase tracking-wide text-muted";
  const step = "grid size-9 place-items-center rounded-full border border-line text-ink-2 hover:border-line-strong hover:text-ink disabled:opacity-35 disabled:hover:border-line";
  return (
    <Modal open onClose={onClose} title="Invoice details" wide>
      {c.invoices.length > 1 && (
        <div className="-mt-1 mb-3 flex items-center justify-between gap-2">
          <span className="text-[13.5px] text-muted">{at + 1} of {c.invoices.length} for this customer <span className="hidden sm:inline">· ← → to move</span></span>
          <span className="flex gap-1.5">
            <button type="button" className={step} disabled={!prev} onClick={() => prev && onGo(prev.id)} aria-label="Previous invoice">‹</button>
            <button type="button" className={step} disabled={!next} onClick={() => next && onGo(next.id)} aria-label="Next invoice">›</button>
          </span>
        </div>
      )}
      <dl className="divide-y divide-line rounded-xl border border-line px-3">
        {row("Customer name", <span className="font-semibold">{c.name}</span>)}
        {row("Finance contact", <FinanceLine customerId={c.id} f={i.finance ?? c.finance} from={i.financeFrom ? FROM[i.financeFrom] : c.finance ? "customer's usual" : undefined} onSave={onFinance} inline />)}
        {row("Invoice number", <span className="num font-semibold">{i.number}</span>)}
        {row("Invoice date", day(i.date))}
        {row("Due date", <>{i.due ? day(i.due) : "—"}{late > 0 && <span className="ml-2 rounded-full bg-medium-bg px-2.5 py-0.5 text-[13.5px] font-semibold text-medium">{late} days late</span>}</>)}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        {/* Opens the invoice in the browser's PDF viewer; download from there if needed (owner, 2 Dec). */}
        <a className={`${btn.ghost} !h-9`} href={`/api/invoice-converter?view=${i.id}&part=invoice`} target="_blank" rel="noreferrer">Preview invoice</a>
        <a className={`${btn.ghost} !h-9`} href={zohoUrl("invoice", i.id)} target="_blank" rel="noreferrer">Open in Zoho Books ↗</a>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {money("Billed", i.total)}
        {money("Payment done", Math.max(0, i.total - i.balance), "text-low")}
        {money("Remaining payment", i.balance, "text-medium")}
      </div>
      <p className={section}>Status</p>
      <div className="mt-1.5 divide-y divide-line rounded-xl border border-line px-3">
        <div className="flex flex-wrap items-center justify-between gap-2 py-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[15.5px] text-ink"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={i.delivered} onChange={(e) => onMark({ delivered: e.target.checked })} />{done}</label>
          <input type="date" className={date} value={i.doneOn ?? ""} onChange={(e) => onMark({ doneOn: e.target.value, ...(e.target.value && !i.delivered ? { delivered: true } : {}) })} aria-label={`${done} on`} title={i.fromSureship ? "Delivery date from SureShip" : `${done} on`} />
        </div>
        {ask("submitted", "Is the invoice submitted?")}
        {ask("emailed", "Is the invoice emailed?")}
        <div className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="text-[15.5px] text-ink">Expected payment date <span className="text-[14px] text-muted">{i.epd ? "" : "(the due date until you pick one)"}</span></span>
          <input type="date" className={date} value={i.epd ?? i.due ?? ""} onChange={(e) => onMark({ epd: e.target.value })} aria-label="Expected payment date" />
        </div>
      </div>
      {error && <p className="mt-2 text-[14px] text-high">{error}</p>}
      <p className={section}>Notes</p>
      <div className="mt-1.5 space-y-2">
        {[...(i.notes ?? [])].reverse().map((n, k) => (
          <div key={`${n.at}-${k}`} className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="whitespace-pre-wrap text-[15px] text-ink">{n.text}</p>
            <p className="mt-0.5 text-[12.5px] text-muted">{n.by} · {when(n.at)}</p>
          </div>
        ))}
        <textarea className={`${inputCls} !h-auto min-h-[4.5rem] py-2 text-[15px]`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="e.g. Spoke to their finance team, paying on 10 Dec" aria-label="New note" />
        {noteErr && <p className="text-[13.5px] text-high">{noteErr}</p>}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] text-muted">Changes above save by themselves.</span>
          <button type="button" className={`${btn.primary} !h-9`} onClick={saveNote} disabled={noteBusy || !note.trim()}>{noteBusy ? "Saving…" : "Add note"}</button>
        </div>
      </div>
    </Modal>
  );
}

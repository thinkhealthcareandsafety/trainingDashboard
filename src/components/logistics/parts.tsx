"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { OpenQuote, PoLineView, PoView, SsChoice } from "@/lib/poIntakeServer";
import type { QuoteHit } from "@/lib/poIntake";
import { PO_STEPS, matchingQuote, stockState } from "@/lib/poIntake";
import { zohoUrl } from "@/lib/zohoLinks";
import { useSession } from "@/lib/session";
import { isAdmin } from "@/lib/roles";
import { type CustomerFormRes, NewQuote } from "@/components/Quotations";

/*
 * Logistics Follow-ups: the parts the views share (OrdersView, OrderPane, WaitingForPo). The item table, quote / PI panel,
 * ship-to address, customer picker, po@ and SureShip connections, and a quotation still waiting for its PO.
 */

export type Sure = { connected: boolean; at?: string; error?: string; url: string; canConnect: boolean };
export type Item = { id: string; name: string; rate: number | null; onHand: number | null; service: boolean; gst: number | null };
export const API = "/api/logistics-po";
export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const day = (s?: string) => (s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
export const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const MAILBOX = "po@thinkhealth.in";

export async function post(body: Record<string, unknown>): Promise<Record<string, unknown> & { error?: string }> {
  const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { error: "No connection. Try again." };
  return r.json().catch(() => ({ error: "Something went wrong" }));
}

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0 animate-spin" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
export const Busy = ({ text }: { text: string }) => <span className="inline-flex items-center gap-1.5"><Spinner />{text}</span>;
export const btn = "press inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold disabled:opacity-60";
export const mainBtn = `${btn} bg-brand text-brand-ink hover:brightness-110`;
export const softBtn = `${btn} bg-surface text-ink shadow-card hover:bg-surface-2`;
export const field = "h-9 rounded-lg border border-line bg-surface px-3 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15";

/* ---------------- A quotation with no order yet ---------------- */

export type QuoteStage = "q_wait" | "q_lost" | "q_invoiced";
export const quoteStage = (q: OpenQuote): QuoteStage => (/declined|expired/.test(q.status) ? "q_lost" : /invoiced/.test(q.status) ? "q_invoiced" : "q_wait");

export const daysSince = (ymd: string) => Math.max(0, Math.floor((Date.now() - Date.parse(`${ymd}T00:00:00`)) / 86_400_000));
export function quotePill(q: OpenQuote): { label: string; cls: string } {
  const st = quoteStage(q);
  if (st === "q_lost") return { label: q.status === "expired" ? "Expired" : "Declined", cls: "bg-surface-2 text-muted" };
  if (st === "q_invoiced") return { label: "Invoiced, no PI", cls: "bg-low-bg text-low" };
  const d = daysSince(q.date);
  const label = `${q.status === "accepted" ? "Accepted · " : q.status === "draft" ? "Draft · " : ""}Waiting for PO${d >= 7 ? ` · ${d} d` : ""}`;
  return { label, cls: d >= 15 ? "bg-high-bg text-high" : d >= 7 ? "bg-medium-bg text-ink-2" : "bg-info-bg text-info" };
}

export function QuoteRowItem({ q, on, onOpen }: { q: OpenQuote; on: boolean; onOpen: () => void }) {
  const pill = quotePill(q);
  return (
    <li>
      <button type="button" onClick={onOpen} aria-current={on ? "true" : undefined} className={`block w-full border-b border-line/50 px-4 py-2.5 text-left ${on ? "bg-brand-soft" : "hover:bg-surface-2/70"}`}>
        <span className="flex items-baseline gap-2">
          <span className={`num min-w-0 flex-1 truncate text-[13.5px] font-semibold ${on ? "text-brand" : "text-ink"}`}>{q.number}</span>
          <span className="num shrink-0 text-[11.5px] text-muted">{day(q.date)}</span>
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span className={`min-w-0 truncate rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${pill.cls}`}>{pill.label}</span>
          <span className="num shrink-0 text-[11.5px] text-muted">{q.items.length ? `${q.items.length} item${q.items.length === 1 ? "" : "s"} · ` : ""}{inr(q.total)}</span>
        </span>
      </button>
    </li>
  );
}

/** The quotation, and — when the PO comes — the button that starts its order (with the PO file, or none for a verbal order). */
export function QuoteDetail({ q, canMake, onStarted }: { q: OpenQuote; canMake: boolean; onStarted: (id: string) => Promise<void> }) {
  const [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const pill = quotePill(q);
  const withFile = async (f: File) => {
    setBusy("file"); setErr("");
    const fd = new FormData(); fd.set("quoteId", q.id); fd.set("file", f);
    const r = await fetch(API, { method: "POST", body: fd }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { id?: string; error?: string } | null;
    setBusy("");
    if (!r?.ok || !j?.id) { setErr(j?.error ?? "Couldn't start the order."); return; }
    await onStarted(j.id);
  };
  const verbal = async () => {
    setBusy("verbal"); setErr("");
    const j = await post({ action: "fromQuote", estimateId: q.id });
    setBusy("");
    if (j.error || !j.id) { setErr(String(j.error ?? "Couldn't start the order.")); return; }
    await onStarted(String(j.id));
  };
  return (
    <article className="space-y-4 px-5 py-5 sm:px-6">
      <h2 className="text-[18px] font-semibold leading-snug text-ink">{q.customerName || "Customer not known"}</h2>
      <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
        <span className="text-[12.5px] font-medium text-muted">Quotation</span>
        <a href={zohoUrl("estimate", q.id)} target="_blank" rel="noreferrer" className="num font-semibold text-brand hover:underline">{q.number}</a>
        <span className="num text-[12.5px] text-muted">{day(q.date)} · {inr(q.total)} · {q.status}{q.salesperson ? ` · ${q.salesperson}` : ""}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${pill.cls}`}>{pill.label}</span>
      </div>
      <ol className="flex flex-wrap items-center gap-y-1.5 text-[12.5px] font-medium" aria-label="Where this quotation is">
        {["Quotation sent", "PO received", "PI", ...PO_STEPS.slice(1).map((x) => x.label), "SureShip"].map((label, n) => (
          <li key={label} className="flex items-center">
            {n > 0 && <span className="h-px w-3 bg-line" aria-hidden />}
            <span className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 ${n === 0 ? "bg-low-bg text-low" : n === 1 ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted"}`}>{n === 0 ? "✓ " : ""}{label}</span>
          </li>
        ))}
      </ol>
      <div className="border-t border-line/70" aria-hidden />
      <div className="space-y-1.5">
        <p className="text-[12.5px] font-medium text-muted">Items{q.items.length ? ` · ${q.items.length}` : ""}</p>
        {q.items.length ? (
          <ul className="space-y-0.5 text-[13.5px] text-ink">{q.items.map((i, n) => <li key={n}>{i.name}{i.qty ? <span className="num text-muted"> × {i.qty}</span> : null}</li>)}</ul>
        ) : <p className="text-[13px] text-muted">The items show once Zoho Analytics catches up (up to 6 hours). Open the quote in Zoho to see them now.</p>}
      </div>
      {canMake && quoteStage(q) !== "q_invoiced" && (
        <>
          <div className="border-t border-line/70" aria-hidden />
          <div className="space-y-2">
            <p className="text-[13.5px] text-ink-2">PO came for this quote? Start its order: then the PI, packing and shipping follow here.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy} className={mainBtn}>{busy === "file" ? <Busy text="Reading the PO…" /> : "PO received · add its file"}</button>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf,image/jpeg,image/png,.jpg,.jpeg,.png" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void withFile(f); }} />
              <button type="button" onClick={() => void verbal()} disabled={!!busy} className={softBtn}>{busy === "verbal" ? <Busy text="Starting…" /> : "PO received · verbal / no file"}</button>
            </div>
          </div>
        </>
      )}
      {err && <p className="rounded-xl bg-high-bg px-4 py-2.5 text-[13px] text-high">{err}</p>}
    </article>
  );
}

/* ---------------- po@ not connected ---------------- */

export function ConnectMailbox({ onDone }: { onDone: () => void }) {
  const { member } = useSession();
  const admin = member ? isAdmin(member) : false;
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(""), [cid, setCid] = useState(""), [secret, setSecret] = useState("");
  const [scopes, setScopes] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  useEffect(() => { if (open) void fetch(`/api/mail/connect?address=${encodeURIComponent(MAILBOX)}`).then((r) => r.json()).then((j: { scopes?: string }) => setScopes(j.scopes ?? "")).catch(() => {}); }, [open]);
  const go = async () => {
    setBusy(true); setMsg("");
    const r = await fetch("/api/mail/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: MAILBOX, code: code.trim(), clientId: cid.trim() || undefined, clientSecret: secret.trim() || undefined }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!r?.ok || j?.error) { setMsg(j?.error ?? "Couldn't connect."); return; }
    onDone();
  };
  return (
    <section className="card px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-[14px] text-ink-2"><span className="font-semibold text-ink">{MAILBOX} isn&apos;t connected yet.</span> {admin ? "Connect it once and every PDF sent there shows here as a PO." : "Ask Admin to connect it. Until then, add POs with “Add a PO PDF”."}</p>
        {admin && !open && <button type="button" onClick={() => setOpen(true)} className={mainBtn}>Connect {MAILBOX}</button>}
      </div>
      {open && (
        <div className="mt-3 space-y-2.5 text-[13px] text-ink-2">
          <p>In the Zoho API console (api-console.zoho.in), signed in as <b>{MAILBOX}</b> (or the mailbox it&apos;s an alias on): Self Client → Generate Code with these scopes, then paste the code here.</p>
          {scopes && <p className="break-all rounded-lg bg-surface-2 px-3 py-2 font-mono text-[12px] text-ink">{scopes}</p>}
          <div className="flex flex-wrap gap-2">
            <input className={`${field} w-64`} placeholder="One-time code" value={code} onChange={(e) => setCode(e.target.value)} />
            <input className={`${field} w-56`} placeholder="Client ID (blank = Books app's)" value={cid} onChange={(e) => setCid(e.target.value)} />
            <input className={`${field} w-56`} type="password" placeholder="Client secret" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />
            <button type="button" onClick={() => void go()} disabled={busy || !code.trim()} className={mainBtn}>{busy ? <Busy text="Connecting…" /> : "Connect"}</button>
            <button type="button" onClick={() => setOpen(false)} className={softBtn}>Cancel</button>
          </div>
          {msg && <p className="text-high">{msg}</p>}
        </div>
      )}
    </section>
  );
}

/* ---------------- A customer and their POs ---------------- */

export type Shared = { canMake: boolean; needItems: () => Promise<Item[]>; items: Item[] | null; onChange: () => Promise<void> | void };

/* ---------------- Where it ships (Confirm address) ---------------- */

export function ShipTo({ po }: { po: PoView }) {
  const [d, setD] = useState<{ from: "pi" | "customer"; lines: string[]; people: { name: string; phone: string; email: string }[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let gone = false;
    void fetch(`${API}?ship=${po._id}`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (gone) return; if (j.error) setErr(j.error); else setD(j); }).catch(() => { if (!gone) setErr("Couldn't read the address from Zoho."); });
    return () => { gone = true; };
  }, [po._id, po.pi?.id, po.customerId]);
  return (
    <div className="flex flex-wrap gap-2 text-[13.5px]">
      <span className="w-[86px] shrink-0 text-[12.5px] font-medium text-muted">Ship to</span>
      <div className="min-w-0 flex-1 rounded-xl bg-surface-2/60 px-3.5 py-2.5">
        {err ? <p className="text-high">{err}</p> : !d ? <Busy text="Reading the address from Zoho…" /> : (
          <>
            {d.lines.length ? d.lines.map((l, i) => <p key={i} className={i === 0 ? "font-semibold text-ink" : "text-ink-2"}>{l}</p>) : <p className="text-high">No address in Zoho. Add it there before shipping.</p>}
            <p className="mt-1 text-[12px] text-muted">{d.from === "pi" ? "The PI's ship-to address" : "The customer's address in Zoho (no PI address)"}. Check it with the customer, then tick Confirm address.</p>
            {d.people.length > 0 && <p className="mt-1.5 text-[12.5px] text-ink-2">Call: {d.people.map((p) => [p.name, p.phone, p.email].filter(Boolean).join(" · ")).join("  |  ")}</p>}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- Customer ---------------- */

/**
 * The PO's customer: typing finds them in our copy of Zoho and in Zoho Books itself; not there → "+ New customer" opens
 * Quotations' new-customer form (owner, 1 Dec), made in Zoho and put on this PO.
 */
export function CustomerRow({ po, canMake, onPick, onNew }: { po: PoView; canMake: boolean; onPick: (id: string) => Promise<unknown>; onNew: (n: Record<string, unknown>) => Promise<{ ok?: boolean; error?: string; customer?: { id: string; name: string } }> }) {
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ id: string; name: string; email?: string }[]>([]);
  const [looking, setLooking] = useState(false);
  const [form, setForm] = useState<CustomerFormRes | null>(null);
  const [making, setMaking] = useState(false);
  const made = useRef("");
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); setLooking(false); return; }
    let live = true;
    setLooking(true);
    const t = setTimeout(() => void fetch(`${API}?customers=${encodeURIComponent(q)}`).then((r) => r.json()).then((j: { customers?: { id: string; name: string; email?: string }[] }) => { if (live) setHits(j.customers ?? []); }).catch(() => {}).finally(() => { if (live) setLooking(false); }), 350);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const openNew = async () => {
    setMaking(true);
    if (!form) setForm(await fetch(`${API}?customerForm=1`).then((r) => r.json() as Promise<CustomerFormRes>).catch(() => null));
  };
  const locked = Boolean(po.quote || po.pi);
  const how = po.customerHow === "email" ? "from the sender's email" : po.customerHow === "domain" ? "from the sender's company email" : po.customerHow === "name" ? "from the name on the PO — check it" : po.customerHow === "gst" ? "by the GST number on the PO" : po.customerHow === "picked" ? (po.source.kind === "zoho" ? "" : "picked") : "";
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
      {!editing ? <>
        {po.customerName ? <h2 className="text-[18px] font-semibold leading-snug text-ink">{po.customerName}</h2> : <h2 className="text-[18px] font-semibold text-high">Customer not known yet</h2>}
        {how && <span className="text-[12.5px] text-muted">({how})</span>}
        {canMake && !locked && <button type="button" onClick={() => setEditing(true)} className="press rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-brand hover:bg-brand-soft">{po.customerName ? "Change" : "Pick the customer"}</button>}
      </> : (
        <div className="relative w-full max-w-md">
          <input autoFocus className={`${field} w-full`} placeholder="Type the customer's name" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }} />
          {q.trim().length >= 2 && (
            <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl bg-surface py-1 shadow-pop">
              {hits.map((h) => <li key={h.id}><button type="button" onClick={async () => { setEditing(false); setQ(""); await onPick(h.id); }} className="block w-full px-3 py-2 text-left text-[13.5px] text-ink hover:bg-surface-2">{h.name}{h.email && <span className="block truncate text-[12px] text-muted">{h.email}</span>}</button></li>)}
              {looking && <li className="px-3 py-2 text-[12.5px] text-muted"><Busy text="Looking in Zoho Books…" /></li>}
              {!looking && !hits.length && <li className="px-3 py-2 text-[12.5px] text-muted">Not in Zoho Books.</li>}
              <li className="border-t border-line/70"><button type="button" onClick={() => void openNew()} className="block w-full px-3 py-2 text-left text-[13.5px] font-semibold text-brand hover:bg-surface-2">+ New customer{q.trim() ? ` "${q.trim().slice(0, 40)}"` : ""}</button></li>
            </ul>
          )}
          <button type="button" onClick={() => setEditing(false)} className="mt-1 text-[12.5px] text-muted hover:text-ink">Cancel</button>
        </div>
      )}
      {making && form && (
        <NewQuote res={form} startTab="new" startName={q.trim()} kicker="This PO's customer" heading="Who sent this PO?" pickLabel="Use" createLabel="Create in Zoho"
          // A new one is already this PO's customer (made and put on it in one go): only the form closes.
          onPick={async (c) => { setMaking(false); setEditing(false); setQ(""); if (c.id !== made.current) await onPick(c.id); }}
          onCreate={async (n) => { const j = await onNew(n); made.current = j.customer?.id ?? ""; return j; }}
          onClose={() => setMaking(false)} />
      )}
    </div>
  );
}

/* ---------------- Items ---------------- */

export type Act = (what: string, body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;

/** The stock badge: SureShip's Manual stock count for this item (owner, 1 Dec). Clicking it picks / changes her item. */
function StockBadge({ l, onPick }: { l: PoLineView; onPick?: () => void }) {
  if (!l.itemId) return <span className="rounded-full bg-medium-bg px-2.5 py-0.5 text-[12px] font-semibold text-ink-2">New item?</span>;
  const s = stockState(l.qty, l.onHand, l.service);
  if (s.state === "service") return <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-[12px] font-semibold text-info">Service</span>;
  const [cls, text] = s.state === "ok" ? ["bg-low-bg text-low", `In stock · ${l.onHand}`]
    : s.state === "short" ? ["bg-medium-bg text-ink-2", `${l.onHand} in stock · order ${s.short}`]
    : s.state === "none" ? ["bg-high-bg text-high", "Not in stock"]
    : l.ssNone ? ["bg-surface-2 text-muted", "Not in SureShip"] : ["bg-brand-soft text-brand", "Pick in SureShip"];
  const title = l.ss ? `SureShip: ${l.ss.name}${l.ss.how === "guess" ? " (matched by name)" : ""} · click to change` : "Which of SureShip's stock items is this?";
  return <button type="button" onClick={onPick} title={title} className={`press num rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${cls}`}>{text}</button>;
}

// SureShip's whole stock sheet, fetched once per page (for the search).
let ssAll: Promise<SsChoice[]> | null = null;
const ssItems = () => (ssAll ??= fetch(`${API}?ssItems=1`).then((r) => r.json()).then((j: { items?: SsChoice[] }) => j.items ?? []).catch(() => { ssAll = null; return []; }));

/** Which of SureShip's stock items ours is: her best few first, a search over all of them, or "not kept there". */
function SsPicker({ l, onPick, onClose }: { l: PoLineView; onPick: (ssId: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [all, setAll] = useState<SsChoice[] | null>(null);
  useEffect(() => { void ssItems().then(setAll); }, []);
  const t = q.trim().toLowerCase();
  const list = t.length >= 2
    ? (all ?? []).filter((i) => t.split(/\s+/).every((w) => `${i.name} ${i.cat}`.toLowerCase().includes(w))).slice(0, 30)
    : l.ssTop ?? (all && l.ss ? all.filter((i) => i.id === l.ss!.id) : []);
  return (
    <div className="rounded-xl bg-surface-2/60 p-3">
      <div className="flex gap-2">
        <input autoFocus className={`${field} min-w-0 flex-1`} placeholder="Search SureShip's stock" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }} />
        <button type="button" onClick={onClose} className={softBtn}>Close</button>
      </div>
      {t.length >= 2 && !all ? <p className="mt-2 text-[12.5px] text-muted"><Busy text="Reading SureShip…" /></p> : list.length === 0 ? <p className="mt-2 text-[12.5px] text-muted">{t.length >= 2 ? "Nothing in SureShip has those words." : "No close one. Search."}</p> : (
        <ul className="mt-2 max-h-64 overflow-y-auto">
          {list.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => onPick(i.id)} className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface ${l.ss?.id === i.id ? "bg-surface" : ""}`}>
                <span className="min-w-0 flex-1 text-[13px] text-ink">{i.name} <span className="text-[12px] text-muted">· {i.cat}</span></span>
                <span className={`num shrink-0 text-[12px] font-semibold ${i.qty > 0 ? "text-low" : "text-high"}`}>{i.qty} in stock</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => onPick("")} className="press mt-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-muted hover:bg-surface hover:text-ink">Not kept in SureShip</button>
    </div>
  );
}

export function Lines({ po, canMake, needItems, items, act, busy }: { po: PoView; canMake: boolean; needItems: () => Promise<Item[]>; items: Item[] | null; act: Act; busy: string }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  // Folded by default (owner, 30 Nov: "the items should be collapsed, don't want to see everything in front").
  const [open, setOpen] = useState(false);
  const toOrder = po.lines.filter((l) => { const s = stockState(l.qty, l.onHand, l.service); return l.itemId && (s.state === "none" || s.state === "short"); });
  const fresh = po.lines.filter((l) => !l.itemId);
  const inStock = po.lines.filter((l) => l.itemId && ["ok", "service"].includes(stockState(l.qty, l.onHand, l.service).state));
  const unknown = po.lines.filter((l) => l.itemId && !l.ssNone && stockState(l.qty, l.onHand, l.service).state === "unknown");
  const total = po.lines.reduce((t, l) => t + (l.qty ?? 0) * (l.rate ?? l.unitRate ?? 0), 0);
  return (
    <div className="space-y-2 border-t border-line/70 pt-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="-mx-2 flex w-[calc(100%+16px)] flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg px-2 py-1 text-left hover:bg-surface-2/70">
        <span className="inline-flex w-[120px] shrink-0 items-center gap-1 text-[12.5px] font-semibold text-ink-2">
          <svg viewBox="0 0 16 16" width="12" height="12" className={`shrink-0 transition ${open ? "rotate-90" : ""}`} aria-hidden><path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Items · {po.lines.length}
        </span>
        {po.lines.length ? (
          <span className="text-[12.5px] text-muted">{total > 0 && <span className="num font-semibold text-ink-2">{inr(total)} before tax · </span>}{inStock.length} of {po.lines.length} in stock{toOrder.length ? ` · to order: ${toOrder.map((l) => l.itemName ?? l.text).join(", ").slice(0, 160)}` : ""}{fresh.length ? ` · ${fresh.length} not one of our items yet` : ""}{unknown.length ? ` · ${unknown.length} to pick in SureShip` : ""}</span>
        ) : <span className="text-[12.5px] text-muted">{po.look === "due" ? "Reading the scan…" : "No items could be read off this PDF. Open to add them."}</span>}
      </button>
      {open && po.lines.length > 0 && (
        <ul className="divide-y divide-line/60 rounded-xl border border-line/80">
          {po.lines.map((l) => <LineRow key={l.id} po={po} l={l} canMake={canMake} needItems={needItems} items={items} act={act} busy={busy} />)}
        </ul>
      )}
      {open && canMake && !po.pi && (adding ? (
        <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (!text.trim()) return; const ok = await act("add", { action: "line", text, qty: 1 }); if (ok) { setText(""); setAdding(false); } }}>
          <input autoFocus className={`${field} w-full max-w-md`} placeholder="What the item is, as on the PO" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" disabled={busy === "add"} className={mainBtn}>{busy === "add" ? <Busy text="Adding…" /> : "Add"}</button>
          <button type="button" onClick={() => setAdding(false)} className={softBtn}>Cancel</button>
        </form>
      ) : <button type="button" onClick={() => setAdding(true)} className="press rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-brand hover:bg-brand-soft">+ Add an item line</button>)}
    </div>
  );
}

function LineRow({ po, l, canMake, needItems, items, act, busy }: { po: PoView; l: PoLineView; canMake: boolean; needItems: () => Promise<Item[]>; items: Item[] | null; act: Act; busy: string }) {
  const [qty, setQty] = useState(l.qty == null ? "" : String(l.qty));
  const [rate, setRate] = useState(l.rate == null ? "" : String(l.rate));
  useEffect(() => { setQty(l.qty == null ? "" : String(l.qty)); setRate(l.rate == null ? "" : String(l.rate)); }, [l.qty, l.rate]);
  const [picking, setPicking] = useState(false);
  const [making, setMaking] = useState(false);
  const [ssOpen, setSsOpen] = useState(false);
  const locked = Boolean(po.pi);
  const save = (body: Record<string, unknown>) => act(`line:${l.id}`, { action: "line", lineId: l.id, ...body });
  return (
    <li className="space-y-2 px-3.5 py-3">
      <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-[96px_130px_minmax(0,1fr)] sm:items-center">
        <div className="col-span-2 min-w-0 sm:col-span-3">
          <p className="text-[13.5px] leading-snug text-ink">{l.text}</p>
        </div>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">Qty
          <input disabled={!canMake || locked} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} onBlur={() => { if (qty !== (l.qty == null ? "" : String(l.qty))) void save({ qty }); }} className={`${field} num h-8 w-full px-2`} />
        </label>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">₹
          <input disabled={!canMake || locked} inputMode="decimal" value={rate} placeholder={l.unitRate ? String(l.unitRate) : "rate"} onChange={(e) => setRate(e.target.value)} onBlur={() => { if (rate !== (l.rate == null ? "" : String(l.rate))) void save({ rate }); }} className={`${field} num h-8 w-full px-2`} title="The PO's rate (blank = our item's rate)" />
        </label>
        <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:col-span-1">
          {l.itemId ? (
            <span className="min-w-0 text-[13px] text-ink-2"><span className="font-semibold text-ink">{l.itemName ?? "Item"}</span>{!l.picked && l.score ? <span className="num text-[12px] text-muted"> · {Math.round(l.score * 100)}% alike</span> : null}</span>
          ) : null}
          <StockBadge l={l} onPick={l.itemId && !l.service ? () => { setSsOpen(!ssOpen); setPicking(false); setMaking(false); } : undefined} />
          {canMake && !locked && <>
            <button type="button" onClick={() => { void needItems(); setPicking(!picking); setMaking(false); }} className="press rounded-full px-2 py-0.5 text-[12.5px] font-semibold text-brand hover:bg-brand-soft">{l.itemId ? "Change" : "Match"}</button>
            {!l.itemId && <button type="button" onClick={() => { setMaking(!making); setPicking(false); }} className="press rounded-full px-2 py-0.5 text-[12.5px] font-semibold text-brand hover:bg-brand-soft">Make item</button>}
            <button type="button" onClick={() => { if (confirm("Take this line off the PO?")) void save({ remove: true }); }} aria-label="Remove line" title="Remove line" className="press grid size-6 place-items-center rounded-full text-muted hover:bg-high-bg hover:text-high">×</button>
          </>}
          {(busy === `line:${l.id}` || busy === `ss:${l.id}`) && <Spinner />}
        </div>
      </div>
      {ssOpen && <SsPicker l={l} onPick={async (ssId) => { setSsOpen(false); await act(`ss:${l.id}`, { action: "ssLink", itemId: l.itemId, ssId }); }} onClose={() => setSsOpen(false)} />}
      {picking && <ItemPicker text={l.text} items={items} onPick={async (itemId) => { setPicking(false); await save({ itemId }); }} onClose={() => setPicking(false)} />}
      {making && <MakeItem l={l} busy={busy === `make:${l.id}`} onMake={async (b) => { const ok = await act(`make:${l.id}`, { action: "createItem", lineId: l.id, ...b }); if (ok) setMaking(false); }} onClose={() => setMaking(false)} />}
    </li>
  );
}

function ItemPicker({ text, items, onPick, onClose }: { text: string; items: Item[] | null; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [sugg, setSugg] = useState<{ itemId: string; score: number }[] | null>(null);
  useEffect(() => { void fetch(`${API}?suggest=${encodeURIComponent(text)}`).then((r) => r.json()).then((j: { suggest?: { itemId: string; score: number }[] }) => setSugg(j.suggest ?? [])).catch(() => setSugg([])); }, [text]);
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const t = q.trim().toLowerCase();
  const list = t.length >= 2
    ? (items ?? []).filter((i) => t.split(/\s+/).every((w) => i.name.toLowerCase().includes(w))).slice(0, 30).map((i) => ({ i, score: undefined as number | undefined }))
    : (sugg ?? []).map((s) => ({ i: byId.get(s.itemId), score: s.score })).filter((x): x is { i: Item; score: number } => Boolean(x.i));
  return (
    <div className="rounded-xl bg-surface-2/60 p-3">
      <div className="flex gap-2">
        <input autoFocus className={`${field} min-w-0 flex-1`} placeholder="Search our items" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }} />
        <button type="button" onClick={onClose} className={softBtn}>Close</button>
      </div>
      {!items || (sugg === null && t.length < 2) ? <p className="mt-2 text-[12.5px] text-muted"><Busy text="Finding close items…" /></p> : list.length === 0 ? <p className="mt-2 text-[12.5px] text-muted">{t.length >= 2 ? "No item has those words." : "No close item. Search, or make a new one."}</p> : (
        <ul className="mt-2 max-h-64 overflow-y-auto">
          {list.map(({ i, score }) => (
            <li key={i.id}>
              <button type="button" onClick={() => onPick(i.id)} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface">
                <span className="min-w-0 flex-1 text-[13px] text-ink">{i.name}</span>
                {score !== undefined && <span className="num shrink-0 text-[12px] text-muted">{Math.round(score * 100)}%</span>}
                <span className="num shrink-0 text-[12px] text-muted">{i.rate != null ? inr(i.rate) : ""}</span>
                <span className={`num shrink-0 text-[12px] font-semibold ${i.service ? "text-info" : i.onHand == null ? "text-muted" : i.onHand > 0 ? "text-low" : "text-high"}`}>{i.service ? "Service" : i.onHand == null ? "stock ?" : `${i.onHand} in stock`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MakeItem({ l, busy, onMake, onClose }: { l: PoLineView; busy: boolean; onMake: (b: Record<string, unknown>) => void; onClose: () => void }) {
  const [name, setName] = useState(l.text.slice(0, 100));
  const [rate, setRate] = useState(l.rate == null ? "" : String(l.rate));
  const [gst, setGst] = useState("18");
  const [hsn, setHsn] = useState("");
  const [service, setService] = useState(false);
  return (
    <form className="space-y-2 rounded-xl bg-surface-2/60 p-3" onSubmit={(e) => { e.preventDefault(); onMake({ name, rate, gst, hsn, service }); }}>
      <p className="text-[12.5px] text-muted">A new item in Zoho Books, put on this line.</p>
      <div className="flex flex-wrap gap-2">
        <input className={`${field} min-w-[220px] flex-1`} placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        <input className={`${field} num w-28`} inputMode="decimal" placeholder="Rate ₹" value={rate} onChange={(e) => setRate(e.target.value)} />
        <select className={`${field} w-28`} value={gst} onChange={(e) => setGst(e.target.value)} aria-label="GST">
          {["0", "5", "18", "40"].map((g) => <option key={g} value={g}>GST {g}%</option>)}
        </select>
        <input className={`${field} num w-28`} inputMode="numeric" placeholder="HSN / SAC" value={hsn} onChange={(e) => setHsn(e.target.value)} />
        <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-2"><input type="checkbox" checked={service} onChange={(e) => setService(e.target.checked)} /> Service</label>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || name.trim().length < 3} className={mainBtn}>{busy ? <Busy text="Making…" /> : "Make the item"}</button>
        <button type="button" onClick={onClose} className={softBtn}>Cancel</button>
      </div>
    </form>
  );
}

/* ---------------- Quotation and PI ---------------- */

export function QuoteAndPi({ po, canMake, act, busy }: { po: PoView; canMake: boolean; act: Act; busy: string }) {
  const [quotes, setQuotes] = useState<QuoteHit[] | null>(null);
  const [pick, setPick] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const wantQuotes = canMake && !po.quote && !po.pi && Boolean(po.customerId);
  const linesKey = po.lines.map((l) => l.itemId ?? "").join(",");
  useEffect(() => {
    if (!wantQuotes) return;
    let gone = false;
    setLoading(true); setLoadErr("");
    void fetch(`${API}?quotes=${po._id}`, { cache: "no-store" }).then((r) => r.json()).then((j: { quotes?: QuoteHit[]; error?: string }) => {
      if (gone) return;
      setLoading(false);
      if (j.error) { setLoadErr(j.error); return; }
      setQuotes(j.quotes ?? []);
      // The quotation that clearly matches the PO is picked; none matching = make a new one (5 Dec, Jasmeet).
      setPick((p) => p || matchingQuote(j.quotes ?? [])?.id || "");
    }).catch(() => { if (!gone) { setLoading(false); setLoadErr("Couldn't read their quotations."); } });
    return () => { gone = true; };
  }, [wantQuotes, po._id, po.customerId, linesKey]);

  const label = "w-[86px] shrink-0 text-[12.5px] font-medium text-muted";
  if (po.pi) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
        <span className={label}>PI</span>
        <a href={zohoUrl("salesorder", po.pi.id)} target="_blank" rel="noreferrer" className="num font-semibold text-brand hover:underline">{po.pi.number}</a>
        <span className="text-[12.5px] text-muted">made by {po.pi.by} · {when(po.pi.at)}{po.quote ? <> · from <a href={zohoUrl("estimate", po.quote.id)} target="_blank" rel="noreferrer" className="hover:underline">{po.quote.number}</a></> : null}{po.pi.emailed ? <> · emailed to {po.pi.emailed.to.join(", ")} · {when(po.pi.emailed.at)}</> : null}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${po.pi.poAttached ? "bg-low-bg text-low" : "bg-medium-bg text-ink-2"}`}>{po.pi.poAttached ? "PO number and PDF on it" : "PO PDF not attached — add it in the Invoice Converter"}</span>
        {canMake && po.source.kind !== "zoho" && <div className="w-full sm:pl-[94px]"><PiEmail po={po} act={act} busy={busy} /></div>}
      </div>
    );
  }
  if (po.quote) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
          <span className={label}>Quotation</span>
          <a href={zohoUrl("estimate", po.quote.id)} target="_blank" rel="noreferrer" className="num font-semibold text-brand hover:underline">{po.quote.number}</a>
          <span className="text-[12.5px] text-muted">{po.quote.made ? `made from this PO${po.quote.sent ? " and emailed" : " (draft, not emailed)"}` : "picked as the quote this PO answers"} · {po.quote.by}</span>
          {canMake && <button type="button" onClick={() => void act("drop", { action: "dropQuote" })} disabled={!!busy} className="press rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-muted hover:bg-surface-2 hover:text-ink">{po.quote.made ? "Use another" : "Change"}</button>}
        </div>
        {canMake && (
          <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-[94px]">
            <button type="button" onClick={() => void act("pi", { action: "makePi" })} disabled={!!busy} className={mainBtn}>{busy === "pi" ? <Busy text="Making the PI…" /> : po.quote.made ? "Customer accepted · make the PI" : "Make the PI"}</button>
            <span className="text-[12.5px] text-muted">{po.lines.some((l) => { const s = stockState(l.qty, l.onHand, l.service).state; return s === "none" || s === "short"; }) ? "Some items aren't in stock: you can still make the PI." : ""}</span>
          </div>
        )}
      </div>
    );
  }
  if (!canMake) return <div className="flex items-center gap-2 text-[13.5px]"><span className={label}>Quotation</span><span className="text-muted">Not picked yet.</span></div>;
  if (!po.customerId) return <div className="flex items-center gap-2 text-[13.5px]"><span className={label}>Quotation</span><span className="text-muted">Pick the customer to see their quotations.</span></div>;
  const ready = po.lines.length > 0 && po.lines.every((l) => l.itemId);
  const hit = quotes ? matchingQuote(quotes) : null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-2 text-[13.5px]">
        <span className={label}>Quotation</span>
        <span className="text-[12.5px] text-muted">{loading ? <Busy text="Looking at their quotations…" /> : loadErr ? <span className="text-high">{loadErr}</span> : quotes && quotes.length ? (hit ? "This quotation of theirs matches the PO:" : "None of their quotations matches this PO, so make a new one from it (or pick one below if it's there):") : "No quotation for them in the last year, so make one from this PO."}</span>
      </div>
      {quotes && quotes.length > 0 && (
        <ul className="space-y-1 sm:pl-[94px]">
          {quotes.slice(0, 6).map((qt) => (
            <li key={qt.id}>
              <label className={`flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 ${pick === qt.id ? "bg-brand-soft" : "hover:bg-surface-2"}`}>
                <input type="radio" name={`q-${po._id}`} checked={pick === qt.id} onChange={() => setPick(qt.id)} />
                <a href={zohoUrl("estimate", qt.id)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="num text-[13.5px] font-semibold text-ink hover:underline">{qt.number}</a>
                <span className="num text-[12.5px] text-muted">{day(qt.date)} · {inr(qt.total)} · {qt.status}</span>
                <span className={`num rounded-full px-2 py-0.5 text-[12px] font-semibold ${qt.match >= 0.6 ? "bg-low-bg text-low" : qt.match >= 0.3 ? "bg-medium-bg text-ink-2" : "bg-surface-2 text-muted"}`}>{Math.round(qt.match * 100)}% match · {qt.found} of {qt.lines.length} items</span>
                <span className="w-full truncate pl-6 text-[12px] text-muted">{qt.lines.map((x) => `${x.name}${x.qty ? ` ×${x.qty}` : ""}`).join(" · ")}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 sm:pl-[94px]">
        {quotes && quotes.length > 0 && <button type="button" onClick={() => void act("pickQuote", { action: "pickQuote", estimateId: pick })} disabled={!pick || !!busy} className={pick ? mainBtn : softBtn}>{busy === "pickQuote" ? <Busy text="Saving…" /> : "This is the quotation"}</button>}
        <span className="text-[12.5px] text-muted">{quotes && quotes.length > 0 ? "or" : ""} we didn&apos;t quote:</span>
        <button type="button" onClick={() => void act("quote", { action: "makeQuote", send: false })} disabled={!ready || !!busy} className={pick ? softBtn : mainBtn} title={ready ? "A draft quotation in Zoho Books from this PO's items" : "Every line needs one of our items first"}>{busy === "quote" ? <Busy text="Making…" /> : "Make a new quotation from this PO"}</button>
        <button type="button" onClick={() => { if (confirm("Make the quotation and email it to the customer from Zoho Books?")) void act("quoteSend", { action: "makeQuote", send: true }); }} disabled={!ready || !!busy} className={softBtn}>{busy === "quoteSend" ? <Busy text="Sending…" /> : "Make and email it"}</button>
        {!ready && <span className="text-[12.5px] text-muted">{po.lines.length ? "Match or make an item for every line first." : "Add the items first."}</span>}
      </div>
    </div>
  );
}

/* ---------------- SureShip ---------------- */

export const shipWhen = (s?: string) => (s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", ...(s.length > 10 && !s.endsWith("T00:00:00.000Z") ? { hour: "numeric", minute: "2-digit" } : {}) }) : "");

/** SureShip's connection: when it was read, Refresh; Admin saves its login once. */
export function SureshipBar({ s, onDone }: { s: Sure; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(""), [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const save = async (body: Record<string, unknown>) => {
    setBusy(true); setMsg("");
    const j = await post(body);
    setBusy(false);
    if (j.error) { setMsg(String(j.error)); return; }
    setOpen(false); setPw(""); onDone();
  };
  if (!s.connected && !s.canConnect) return null;
  if (s.connected && !open) {
    const mins = s.at ? Math.max(0, Math.round((Date.now() - Date.parse(s.at)) / 60_000)) : null;
    return (
      <span className="inline-flex items-center gap-1" title={s.error ? `SureShip: ${s.error}` : "Shipment status from SureShip"}>
        <span className={`size-1.5 rounded-full ${s.error ? "bg-high" : "bg-low"}`} aria-hidden />
        <a href={s.url} target="_blank" rel="noreferrer" className="hover:text-ink hover:underline">SureShip</a> · {mins === null ? "not yet" : mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`}
        <button type="button" disabled={busy} onClick={() => void save({ action: "refreshShips" })} className="press rounded-full px-1.5 py-0.5 font-semibold text-brand hover:bg-brand-soft">{busy ? <Spinner size={11} /> : "Refresh"}</button>
        {s.canConnect && <button type="button" onClick={() => setOpen(true)} className="press rounded-full px-1 py-0.5 hover:text-ink" title="Change SureShip's login">⋯</button>}
        {msg && <span className="text-high">{msg}</span>}
      </span>
    );
  }
  return (
    <section className="card px-5 py-4">
      <p className="text-[14px] text-ink-2"><span className="font-semibold text-ink">{s.connected ? "Change SureShip's login." : "SureShip isn't connected yet."}</span> Its login stays on the server; the page then shows each order's shipment status.</p>
      {!open && !s.connected ? <button type="button" onClick={() => setOpen(true)} className={`${mainBtn} mt-3`}>Connect SureShip</button> : (
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void save({ action: "sureship", email, password: pw }); }}>
          <input className={`${field} w-64`} type="email" placeholder="SureShip login email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          <input className={`${field} w-56`} type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
          <button type="submit" disabled={busy || !email || !pw} className={mainBtn}>{busy ? <Busy text="Signing in…" /> : "Connect"}</button>
          {s.connected && <button type="button" onClick={() => setOpen(false)} className={softBtn}>Cancel</button>}
        </form>
      )}
      {msg && <p className="mt-2 text-[13px] text-high">{msg}</p>}
    </section>
  );
}

/* ---------------- An emailed PO, in full (5 Dec, Jasmeet: "every detail in that PO and the PO attached") ---------------- */

type PoMail = { from: string; subject: string; at: string; text: string };

/** The email it came in, every detail read off it, and the file itself on the page. */
export function PoInFull({ po }: { po: PoView }) {
  const r = po.ai?.state === "done" ? po.ai.read : undefined;
  const [mail, setMail] = useState<PoMail | null>(null);
  const [mailErr, setMailErr] = useState("");
  const [showMail, setShowMail] = useState(false);
  const [showFile, setShowFile] = useState(!po.pi);
  useEffect(() => {
    if (!showMail || mail || po.source.kind !== "mail") return;
    let gone = false;
    void fetch(API + "?email=" + po._id, { cache: "no-store" }).then((x) => x.json()).then((j: { email?: PoMail | null; error?: string }) => {
      if (gone) return;
      if (j.error) setMailErr(j.error); else setMail(j.email ?? null);
    }).catch(() => { if (!gone) setMailErr("Couldn't read the email."); });
    return () => { gone = true; };
  }, [showMail, mail, po._id, po.source.kind]);
  const src = po.source;
  const isImage = po.mime === "image/jpeg" || po.mime === "image/png";
  const label = "w-[86px] shrink-0 text-[12.5px] font-medium text-muted";
  return (
    <div className="space-y-2 text-[13px]">
      {src.kind === "mail" && (
        <div className="space-y-1">
          <p className="flex flex-wrap items-baseline gap-x-2"><span className={label}>Email</span><span className="font-semibold text-ink">{src.subject || "(no subject)"}</span><span className="text-muted">from {src.from} · {when(src.at)}</span>
            <button type="button" onClick={() => setShowMail(!showMail)} aria-expanded={showMail} className="text-[12.5px] font-semibold text-brand hover:underline">{showMail ? "Hide its text" : "Read its text"}</button></p>
          {showMail && <div className="whitespace-pre-wrap rounded-lg bg-surface-2/70 px-3 py-2 text-[12.5px] text-ink-2 sm:ml-[94px]">{mailErr ? <span className="text-high">{mailErr}</span> : mail ? (mail.text || "The email has no text of its own.") : <Busy text="Reading the email…" />}</div>}
        </div>
      )}
      {r && (
        <div className="space-y-1">
          {(r.poNumber || r.poDate) && <p className="flex flex-wrap gap-x-2"><span className={label}>On the PO</span><span className="text-ink">{[r.poNumber && "No. " + r.poNumber, r.poDate && "dated " + r.poDate].filter(Boolean).join(", ")}</span></p>}
          {r.buyer.address && <p className="flex gap-x-2"><span className={label}>Address</span><span className="min-w-0 whitespace-pre-wrap text-ink-2">{r.buyer.address}</span></p>}
          {r.lines.length > 0 && (
            <div className="overflow-x-auto sm:ml-[94px]">
              <table className="w-full text-[12.5px]">
                <thead><tr className="text-left text-muted"><th className="py-1 pr-3 font-medium">On the PO</th><th className="py-1 pr-3 text-right font-medium">Qty</th><th className="py-1 pr-3 text-right font-medium">Rate</th><th className="py-1 text-right font-medium">Amount</th></tr></thead>
                <tbody>
                  {r.lines.map((l, i) => (
                    <tr key={i} className="border-t border-line/60 align-top">
                      <td className="py-1 pr-3 text-ink">{l.description}</td>
                      <td className="num py-1 pr-3 text-right text-ink-2">{l.qty ?? "—"}{l.unit ? " " + l.unit : ""}</td>
                      <td className="num py-1 pr-3 text-right text-ink-2">{l.rate !== null ? inr(l.rate) : "—"}</td>
                      <td className="num py-1 text-right text-ink-2">{l.amount !== null ? inr(l.amount) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {src.kind !== "zoho" && (
        <div className="space-y-1">
          <p className="flex flex-wrap items-baseline gap-x-2"><span className={label}>PO file</span><span className="min-w-0 truncate text-ink-2">{po.hasPdf ? po.fileName : src.kind === "mail" ? "The order is written in the email itself" : "No PO file added yet"}</span>
            {po.hasPdf && <button type="button" onClick={() => setShowFile(!showFile)} aria-expanded={showFile} className="text-[12.5px] font-semibold text-brand hover:underline">{showFile ? "Hide" : "Show here"}</button>}
            {(po.hasPdf || src.kind === "mail") && <a href={po.hasPdf ? API + "?pdf=" + po._id : API + "?text=" + po._id} target="_blank" rel="noreferrer" className="text-[12.5px] font-semibold text-brand hover:underline">Open in a new tab ↗</a>}</p>
          {po.hasPdf && showFile && (isImage
            ? <img src={API + "?pdf=" + po._id} alt={"The PO: " + po.fileName} className="max-h-[70vh] w-full rounded-lg bg-surface-2 object-contain" />
            : <iframe src={API + "?pdf=" + po._id} title={"The PO: " + po.fileName} className="h-[70vh] w-full rounded-lg border border-line bg-surface-2" />)}
        </div>
      )}
    </div>
  );
}

/** How the customer was found, in words. */
export function foundBy(po: PoView): string {
  const g = po.ai?.state === "done" ? po.ai.read?.buyer.gstin : "";
  if (po.customerHow === "gst") return "The GST number on the PO" + (g ? " (" + g + ")" : "") + " matches " + po.customerName + " in Zoho.";
  if (po.customerHow === "email") return "Found by the sender's email. Check it's " + po.customerName + ".";
  if (po.customerHow === "domain") return "Found by the sender's company email address. Check it's " + po.customerName + ".";
  return "Found by the name on the PO. Check it's " + po.customerName + ".";
}

/** The PI email (5 Dec, Jasmeet: "then send PI"): to whoever sent the PO, Cc sales@; checked and changed before it goes. */
export function PiEmail({ po, act, busy, main = false }: { po: PoView; act: Act; busy: string; main?: boolean }) {
  type Draft = { to: string[]; cc: string[]; subject: string; text: string; contacts: { name: string; email: string }[]; live: boolean };
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Draft | null>(null);
  const [to, setTo] = useState(""), [cc, setCc] = useState(""), [subject, setSubject] = useState(""), [text, setText] = useState("");
  const [err, setErr] = useState("");
  const load = async () => {
    setOpen(true); setErr("");
    const j = (await fetch(API + "?piEmail=" + po._id, { cache: "no-store" }).then((x) => x.json()).catch(() => ({ error: "Couldn't load the email." }))) as Draft & { error?: string };
    if (j.error) { setErr(j.error); return; }
    setD(j); setTo(j.to.join(", ")); setCc(j.cc.join(", ")); setSubject(j.subject); setText(j.text);
  };
  if (!po.pi) return null;
  if (!open) {
    return <button type="button" onClick={() => void load()} className={main ? mainBtn : softBtn}>{po.pi.emailed ? "Email the PI again" : "Email the PI to the customer"}</button>;
  }
  const add = (email: string) => { const now = to.split(/[,;\s]+/).filter(Boolean); if (!now.includes(email)) setTo([...now, email].join(", ")); };
  return (
    // Its own full row when open (5 Dec test: beside "PI … is made." it was squeezed into a narrow column).
    <div className="w-full basis-full space-y-2 rounded-xl bg-surface px-3 py-3 shadow-card">
      {err && <p className="text-[12.5px] text-high">{err}</p>}
      {!d && !err && <Busy text="Getting the email ready…" />}
      {d && (
        <>
          <label className="block text-[12.5px] text-muted">To<input className={field + " mt-1 w-full"} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          {d.contacts.length > 0 && <p className="flex flex-wrap gap-1.5 text-[12px]">{d.contacts.map((c) => <button key={c.email} type="button" onClick={() => add(c.email)} className="press rounded-full bg-surface-2 px-2.5 py-0.5 text-ink-2 hover:text-ink">+ {c.name || c.email}</button>)}</p>}
          <label className="block text-[12.5px] text-muted">Cc<input className={field + " mt-1 w-full"} value={cc} onChange={(e) => setCc(e.target.value)} /></label>
          <label className="block text-[12.5px] text-muted">Subject<input className={field + " mt-1 w-full"} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
          <label className="block text-[12.5px] text-muted">Text<textarea className="mt-1 h-48 w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15" value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!!busy || !d.live} onClick={() => void act("emailPi", { action: "emailPi", to, cc, subject, text }).then((j) => { if (j) setOpen(false); })} className={mainBtn}>{busy === "emailPi" ? <Busy text="Sending…" /> : "Send the PI"}</button>
            <button type="button" onClick={() => setOpen(false)} className={softBtn}>Cancel</button>
            <span className="text-[12px] text-muted">{d.live ? "Zoho Books sends it with the PI's PDF." : "Only the live site sends email."}</span>
          </div>
        </>
      )}
    </div>
  );
}

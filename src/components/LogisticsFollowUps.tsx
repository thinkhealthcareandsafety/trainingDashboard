"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PoLineView, PoView } from "@/lib/poIntakeServer";
import type { QuoteHit, ShipLite } from "@/lib/poIntake";
import { AFTER_STEPS, PO_STEPS, orderShipState, shipState, stockNote, stockState, waitTone, waitingDays, type PoStep } from "@/lib/poIntake";
import { zohoUrl } from "@/lib/zohoLinks";
import { useSession } from "@/lib/session";
import { isAdmin } from "@/lib/roles";
import { Skeleton } from "./ui";

/*
 * Logistics Follow-ups (owner, 30 Nov). Every purchase order that came to po@thinkhealth.in (or was added by hand),
 * grouped by customer like the Invoice Converter. Each PO: its items (read off the PDF, matched to our items, with stock),
 * then either the customer's quotation it answers (case 1) or a quotation made from it (case 2), then the PI with the
 * PO number and PDF on it, then the story until delivery: Check stock → Start packing → Create label → Confirm address →
 * Call shipment company → Shipment sent → Shipment updates → Thank you / feedback.
 */

type Sure = { connected: boolean; at?: string; error?: string; url: string; canConnect: boolean };
type Data = { pos: PoView[]; mail: { connected: boolean; at?: string; error?: string }; sureship: Sure; canMake: boolean };
/** Where an order stands on the page: our step, then SureShip's say (needs attention / delivered / on its way). */
type Stage = PoStep | "sureship" | "attention" | "delivered";
function stageOf(p: PoView): Stage {
  const o = orderShipState(p.ships);
  if (o?.state === "attention") return "attention";
  if (o?.state === "done") return "delivered";
  if (o || p.step === "done") return "sureship";
  return p.step;
}
type Item = { id: string; name: string; rate: number | null; onHand: number | null; service: boolean; gst: number | null };
const API = "/api/logistics-po";
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const day = (s?: string) => (s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const MAILBOX = "po@thinkhealth.in";

async function post(body: Record<string, unknown>): Promise<Record<string, unknown> & { error?: string }> {
  const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { error: "No connection. Try again." };
  return r.json().catch(() => ({ error: "Something went wrong" }));
}

function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0 animate-spin" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
const Busy = ({ text }: { text: string }) => <span className="inline-flex items-center gap-1.5"><Spinner />{text}</span>;
const btn = "press inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold disabled:opacity-60";
const mainBtn = `${btn} bg-brand text-brand-ink hover:brightness-110`;
const softBtn = `${btn} bg-surface text-ink shadow-card hover:bg-surface-2`;
const field = "h-9 rounded-lg border border-line bg-surface px-3 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15";

export function LogisticsFollowUps({ tabs }: { tabs?: React.ReactNode } = {}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [stepFilter, setStepFilter] = useState<Stage | "">("");
  const [hidden, setHidden] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const onPage = useRef(true);
  useEffect(() => () => { onPage.current = false; }, []);

  const load = useCallback(async (look = true) => {
    const r = await fetch(`${API}?${hidden ? "hidden=1&" : ""}${look ? "" : "look=0"}`, { cache: "no-store" }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as (Data & { error?: string }) | null;
    if (!r?.ok || !j || j.error) { setError(j?.error ?? "Couldn't load the POs."); return; }
    setError("");
    setData(j);
  }, [hidden]);
  useEffect(() => { void load(); }, [load]);
  const needItems = useCallback(async () => {
    if (items) return items;
    const j = (await (await fetch(`${API}?items=1`, { cache: "no-store" })).json().catch(() => ({}))) as { items?: Item[] };
    setItems(j.items ?? []);
    return j.items ?? [];
  }, [items]);

  // Scans: their first page is read here, in this browser, one at a time (the PO is then read again on the server).
  const read = useRef(new Set<string>());
  useEffect(() => {
    const due = (data?.pos ?? []).filter((p) => p.look === "due" && p.hasPdf && !read.current.has(p._id));
    if (!due.length) return;
    let stop = false;
    void (async () => {
      const { readFirstPage, readPicture, stopReading } = await import("@/lib/pageRead");
      for (const p of due) {
        if (stop || !onPage.current) break;
        read.current.add(p._id);
        setNote(`Reading the scanned PO ${p.fileName}… keep this page open.`);
        try {
          const r = await fetch(`${API}?pdf=${p._id}`);
          const type = r.headers.get("content-type") ?? "";
          const blob = await r.blob();
          const text = await (type.startsWith("image/") ? readPicture(blob) : readFirstPage(new Uint8Array(await blob.arrayBuffer()))).catch(() => null);
          await post({ action: "picture", id: p._id, text });
        } catch { /* tried again next time the page opens */ }
      }
      stopReading();
      setNote("");
      if (!stop && onPage.current) await load(false);
    })();
    return () => { stop = true; };
  }, [data, load]);

  const checkNow = async () => {
    setChecking(true); setNote("");
    const j = await post({ action: "checkMail" });
    setChecking(false);
    if (j.error) { setError(String(j.error)); return; }
    setNote(j.looked === false ? `${MAILBOX} isn't connected yet.` : Number(j.added) ? `${j.added} new PO${Number(j.added) === 1 ? "" : "s"} from ${MAILBOX}.` : `Nothing new in ${MAILBOX}.`);
    await load(false);
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const upload = async (f: File) => {
    setUploading(true);
    const fd = new FormData(); fd.set("file", f);
    const r = await fetch(API, { method: "POST", body: fd }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { error?: string } | null;
    setUploading(false);
    if (!r?.ok || j?.error) { setError(j?.error ?? "Couldn't add the PO."); return; }
    await load(false);
  };

  const s = q.trim().toLowerCase();
  const shown = useMemo(() => (data?.pos ?? []).filter((p) => (!stepFilter || stageOf(p) === stepFilter)
    && (!s || [p.customerName, p.poNumber, p.fileName, p.quote?.number, p.pi?.number, p.source.kind === "mail" ? `${p.source.from} ${p.source.subject}` : "", ...p.lines.map((l) => `${l.text} ${l.itemName ?? ""}`)].join(" ").toLowerCase().includes(s))), [data, stepFilter, s]);
  const groups = useMemo(() => {
    const m = new Map<string, { key: string; name: string; pos: PoView[] }>();
    for (const p of shown) {
      const key = p.customerId ?? "?";
      if (!m.has(key)) m.set(key, { key, name: p.customerName ?? "Customer not known yet", pos: [] });
      m.get(key)!.pos.push(p);
    }
    return [...m.values()].sort((a, b) => (a.key === "?" ? -1 : b.key === "?" ? 1 : b.pos[0].createdAt.localeCompare(a.pos[0].createdAt)));
  }, [shown]);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of data?.pos ?? []) { const st = stageOf(p); c.set(st, (c.get(st) ?? 0) + 1); }
    return c;
  }, [data]);

  // The PO open on the right (lg) / full screen (phone). Remembered while the page is open.
  const [openId, setOpenId] = useState<string | null>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  const flat = useMemo(() => groups.flatMap((g) => g.pos), [groups]);
  const current = flat.find((p) => p._id === openId) ?? (wide ? flat[0] : undefined);
  // The two panes fill the screen below the toolbar; each scrolls by itself.
  const paneRef = useRef<HTMLDivElement>(null);
  const [paneH, setPaneH] = useState<number | null>(null);
  useEffect(() => {
    if (!wide) { setPaneH(null); return; }
    const fit = () => { const el = paneRef.current; if (el) setPaneH(Math.max(420, Math.round(window.innerHeight - el.getBoundingClientRect().top - 16))); };
    fit();
    window.addEventListener("resize", fit);
    const t = setTimeout(fit, 300);
    return () => { window.removeEventListener("resize", fit); clearTimeout(t); };
  }, [wide, data, error, note]);

  const ago = (iso?: string) => { if (!iso) return ""; const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  const chips = data ? ([["", "All", data.pos.length], ...PO_STEPS.filter((x) => x.key !== "received" || counts.get("received")).map((x) => [x.key, x.label, counts.get(x.key) ?? 0]), ["sureship", AFTER_STEPS, counts.get("sureship") ?? 0], ["attention", "Needs attention", counts.get("attention") ?? 0], ["delivered", "Delivered", counts.get("delivered") ?? 0]] as [string, string, number][]) : [];

  return (
    <div className="space-y-3">
      {/* One row: tabs, search, Add a PO; on the right where the POs and shipments come from. */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs}
        <input className="h-10 w-full min-w-0 rounded-full border border-line bg-surface px-4 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 sm:w-64" placeholder="Search customer, PO or item" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        {data?.canMake && <>
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="press h-10 shrink-0 rounded-full bg-surface px-4 text-[13px] font-semibold text-ink shadow-card hover:bg-surface-2 disabled:opacity-60" title="A PO that came another way (WhatsApp, hand delivery): PDF or photo">{uploading ? <Busy text="Reading…" /> : "+ Add a PO"}</button>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf,image/jpeg,image/png,.jpg,.jpeg,.png" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
        </>}
        <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
          {data?.mail.connected && (
            <span className="inline-flex items-center gap-1" title={`New POs are read from ${MAILBOX}`}>
              <span className="size-1.5 rounded-full bg-low" aria-hidden />po@ · {ago(data.mail.at) || "not yet"}
              <button type="button" onClick={() => void checkNow()} disabled={checking} className="press rounded-full px-1.5 py-0.5 font-semibold text-brand hover:bg-brand-soft" title={`Look for new POs in ${MAILBOX} now`}>{checking ? <Spinner size={11} /> : "Check"}</button>
            </span>
          )}
          {data && <SureshipBar s={data.sureship} onDone={() => load(false)} />}
          <button type="button" aria-pressed={hidden} onClick={() => setHidden(!hidden)} className={`press rounded-full px-1.5 py-0.5 ${hidden ? "font-semibold text-brand" : "hover:text-ink"}`}>{hidden ? "Hide removed" : "Removed"}</button>
        </div>
      </div>
      {note && <p className="text-[12.5px] text-muted" role="status">{note}</p>}
      {data && !data.mail.connected && <ConnectMailbox onDone={() => void load()} />}
      {data?.mail.error && <p className="rounded-xl bg-medium-bg px-4 py-2.5 text-[13px] text-ink-2">{MAILBOX}: {data.mail.error}</p>}
      {error && <p className="rounded-xl bg-high-bg px-4 py-2.5 text-[13px] text-high">{error}</p>}
      {data && data.pos.length > 0 && (!current || wide) && (
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="group" aria-label="Show POs at">
          {chips.map(([k, label, n]) => (
            <button key={k} type="button" aria-pressed={stepFilter === k} onClick={() => setStepFilter(k as Stage | "")} className={`num h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold ${stepFilter === k ? "bg-brand-soft text-brand ring-1 ring-brand/40" : k === "attention" && n > 0 ? "bg-high-bg text-high" : "bg-surface text-ink-2 shadow-card hover:bg-surface-2"} ${n === 0 && stepFilter !== k ? "hidden sm:inline-flex sm:items-center sm:opacity-45" : ""}`}>{label} · {n}</button>
          ))}
        </div>
      )}
      {!data ? <Skeleton className="h-[420px]" /> : flat.length === 0 ? (
        <p className="card p-6 text-[14px] text-muted">{s || stepFilter ? "Nothing matches." : data.mail.connected ? `No POs yet. New PDFs sent to ${MAILBOX} show here.` : `No POs yet. Once ${MAILBOX} is connected, PDFs sent there show here; or add one with "Add a PO".`}</p>
      ) : (
        <div ref={paneRef} className="lg:grid lg:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] lg:gap-4" style={paneH ? { height: paneH } : undefined}>
          {(wide || !current) && (
            <nav className="card no-scrollbar overflow-y-auto lg:h-full" aria-label="POs">
              {groups.map((g) => (
                <div key={g.key}>
                  <p className="sticky top-0 z-10 truncate border-b border-line/70 bg-surface/95 px-4 py-2 text-[11.5px] font-semibold uppercase tracking-wide text-muted backdrop-blur" title={g.name}>{g.name}</p>
                  <ul>
                    {g.pos.map((p) => <PoRow key={p._id} po={p} on={current?._id === p._id} onOpen={() => setOpenId(p._id)} />)}
                  </ul>
                </div>
              ))}
            </nav>
          )}
          {current && (
            <section className="card no-scrollbar overflow-y-auto lg:h-full" aria-label="The PO">
              {!wide && <button type="button" onClick={() => setOpenId(null)} className="press m-3 mb-0 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-brand hover:bg-brand-soft">← All POs</button>}
              <PoCard key={current._id} po={current} canMake={data.canMake} needItems={needItems} items={items} onChange={() => load(false)} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** Where an order stands, in a few words and a colour (the list's rows). */
function stagePill(p: PoView): { label: string; cls: string } {
  const st = stageOf(p);
  if (st === "attention") return { label: `Needs attention: ${orderShipState(p.ships)?.why ?? ""}`, cls: "bg-high-bg text-high" };
  if (st === "delivered") return { label: "Delivered", cls: "bg-low-bg text-low" };
  if (st === "sureship") return { label: "With SureShip", cls: "bg-info-bg text-info" };
  const tone = waitTone(waitingDays(p.steps));
  const label = PO_STEPS.find((x) => x.key === st)?.label ?? st;
  return { label: `${label}${tone ? ` · ${waitingDays(p.steps)} d` : ""}`, cls: tone === "red" ? "bg-high-bg text-high" : tone === "amber" ? "bg-medium-bg text-ink-2" : "bg-surface-2 text-ink-2" };
}

function PoRow({ po, on, onOpen }: { po: PoView; on: boolean; onOpen: () => void }) {
  const pill = stagePill(po);
  const total = po.lines.reduce((t, l) => t + (l.qty ?? 0) * (l.rate ?? l.unitRate ?? 0), 0);
  return (
    <li>
      <button type="button" onClick={onOpen} aria-current={on ? "true" : undefined} className={`block w-full border-b border-line/50 px-4 py-2.5 text-left ${on ? "bg-brand-soft" : "hover:bg-surface-2/70"}`}>
        <span className="flex items-baseline gap-2">
          <span className={`num min-w-0 flex-1 truncate text-[13.5px] font-semibold ${on ? "text-brand" : "text-ink"}`}>{po.poNumber ? `PO ${po.poNumber}` : po.fileName}</span>
          <span className="num shrink-0 text-[11.5px] text-muted">{day(po.poDate ?? po.createdAt.slice(0, 10))}</span>
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span className={`min-w-0 truncate rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${pill.cls}`}>{pill.label}</span>
          <span className="num shrink-0 text-[11.5px] text-muted">{po.lines.length} item{po.lines.length === 1 ? "" : "s"}{total > 0 ? ` · ${inr(total)}` : ""}</span>
          {po.pi ? <span className="num shrink-0 text-[11.5px] font-medium text-low">PI</span> : po.quote ? <span className="num shrink-0 text-[11.5px] font-medium text-info">Quote</span> : null}
        </span>
      </button>
    </li>
  );
}

/* ---------------- po@ not connected ---------------- */

function ConnectMailbox({ onDone }: { onDone: () => void }) {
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

type Shared = { canMake: boolean; needItems: () => Promise<Item[]>; items: Item[] | null; onChange: () => Promise<void> | void };

/* ---------------- One PO ---------------- */

function PoCard({ po, canMake, needItems, items, onChange }: { po: PoView } & Shared) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const act = async (what: string, body: Record<string, unknown>) => {
    setBusy(what); setErr("");
    const j = await post({ id: po._id, ...body });
    setBusy("");
    if (j.error) { setErr(String(j.error)); return null; }
    await onChange();
    return j;
  };
  const [poNo, setPoNo] = useState(po.poNumber);
  useEffect(() => setPoNo(po.poNumber), [po.poNumber]);
  const src = po.source;
  return (
    <article className="space-y-4 px-5 py-5 sm:px-6">
      <CustomerRow po={po} canMake={canMake} onPick={(customerId) => act("customer", { action: "customer", customerId })} />

      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-medium text-muted">PO</span>
            {canMake ? (
              <input value={poNo} onChange={(e) => setPoNo(e.target.value)} onBlur={() => { if (poNo.trim() !== po.poNumber) void act("po", { action: "poNumber", value: poNo }); }} placeholder="PO number" aria-label="PO number"
                className="num h-8 w-[220px] max-w-full rounded-lg border border-transparent bg-transparent px-2 text-[15px] font-semibold text-ink hover:border-line focus:border-brand focus:bg-surface focus:outline-none" />
            ) : <span className="num text-[15px] font-semibold text-ink">{po.poNumber || "No number read"}</span>}
            {po.poDate && <span className="num text-[13px] text-muted">dated {day(po.poDate)}</span>}
            {po.look === "due" && <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-[12px] font-semibold text-info">Scan, reading…</span>}
            {po.hidden && <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-muted">Removed</span>}
          </div>
          <p className="mt-0.5 text-[12.5px] text-muted">
            <a href={po.hasPdf ? `${API}?pdf=${po._id}` : `${API}?text=${po._id}`} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">{po.fileName}</a>
            {src.kind === "mail" ? <> · from {src.from} · {when(src.at)}{src.subject ? <> · “{src.subject.slice(0, 80)}”</> : null}</> : <> · added by {src.by} · {when(po.createdAt)}</>}
          </p>
        </div>
        {canMake && (
          <div className="flex shrink-0 gap-1.5">
            <button type="button" onClick={() => void act("reread", { action: "reread" })} disabled={!!busy} className="press h-8 rounded-full px-3 text-[12.5px] font-medium text-muted hover:bg-surface-2 hover:text-ink" title="Read the items off the PDF again (your picks stay)">{busy === "reread" ? <Busy text="Reading…" /> : "Read again"}</button>
            <button type="button" onClick={() => { if (po.hidden || confirm("Remove this PO from the list? (Show removed brings it back.)")) void act("hide", { action: "hide", hide: !po.hidden }); }} disabled={!!busy} className="press h-8 rounded-full px-3 text-[12.5px] font-medium text-muted hover:bg-high-bg hover:text-high">{po.hidden ? "Bring back" : "Remove"}</button>
          </div>
        )}
      </div>

      <Story po={po} busy={busy} onStep={(step, undo, note) => void act(`step:${step}`, { action: "step", step, undo, note })} />

      {po.step === "address" && po.customerId && <ShipTo po={po} />}

      {po.ships.length > 0 && <Shipments ships={po.ships} />}

      <div className="border-t border-line/70" aria-hidden />

      <Lines po={po} canMake={canMake} needItems={needItems} items={items} act={act} busy={busy} />

      <div className="border-t border-line/70" aria-hidden />

      <QuoteAndPi po={po} canMake={canMake} act={act} busy={busy} />

      {err && <p className="rounded-xl bg-high-bg px-4 py-2.5 text-[13px] text-high">{err}</p>}
    </article>
  );
}

/* ---------------- The story ---------------- */

function Story({ po, busy, onStep }: { po: PoView; busy: string; onStep: (s: PoStep, undo: boolean, note?: string) => void }) {
  const doneKeys = PO_STEPS.filter((s) => po.steps[s.key]).map((s) => s.key);
  const last = doneKeys[doneKeys.length - 1];
  const [noting, setNoting] = useState<PoStep | null>(null);
  const [note, setNote] = useState("");
  const wait = waitingDays(po.steps);
  const tone = po.step === "done" ? "" : waitTone(wait);
  const open = (k: PoStep) => { setNoting(k); setNote(k === "stock" ? stockNote(po.lines) : ""); };
  const notes = PO_STEPS.filter((s) => po.steps[s.key]?.note);
  return (
    <div className="space-y-2">
      <ol className="flex flex-wrap items-center gap-y-1.5" aria-label="Where this PO is">
        {PO_STEPS.map((s, n) => {
          const mark = po.steps[s.key];
          const current = po.step === s.key;
          return (
            <li key={s.key} className="flex shrink-0 items-center gap-1">
              {n > 0 && <span className={`h-px w-3 ${mark ? "bg-low" : "bg-line"}`} aria-hidden />}
              {current ? (
                <button type="button" onClick={() => open(s.key)} disabled={!!busy} aria-expanded={noting === s.key}
                  className={`press inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12.5px] font-semibold text-brand-ink hover:brightness-110 disabled:opacity-60 ${tone === "red" ? "bg-high" : tone === "amber" ? "bg-medium" : "bg-brand"}`}
                  title={tone ? `Waiting ${wait} days on this step` : "Mark this step done"}>
                  {busy === `step:${s.key}` ? <Spinner size={12} /> : <span className="size-1.5 rounded-full bg-brand-ink" aria-hidden />}{s.label} · done?{tone ? ` · ${wait} days` : ""}
                </button>
              ) : (
                <span className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12.5px] font-medium ${mark ? "bg-low-bg text-low" : "bg-surface-2 text-muted"}`} title={mark ? `${mark.by} · ${when(mark.at)}${mark.note ? ` · ${mark.note}` : ""}` : undefined}>
                  {mark && <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 8.6 6.4 12 13 4.6" /></svg>}
                  {s.label}
                  {mark && s.key === last && s.key !== "received" && <button type="button" onClick={() => onStep(s.key, true)} disabled={!!busy} className="ml-0.5 rounded-full px-1 text-[11.5px] font-semibold underline-offset-2 hover:underline" title="Undo this step">undo</button>}
                </span>
              )}
            </li>
          );
        })}
        <li className="flex shrink-0 items-center gap-1">
          <span className={`h-px w-3 ${po.step === "done" || po.ships.length ? "bg-low" : "bg-line"}`} aria-hidden />
          {(() => {
            const o = orderShipState(po.ships);
            const cls = o?.state === "done" ? "bg-low-bg text-low" : o?.state === "attention" ? "bg-high-bg text-high" : o ? "bg-info-bg text-info" : po.step === "done" ? "bg-info-bg text-info" : "bg-surface-2 text-muted";
            return <span className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12.5px] font-semibold ${cls}`} title="Shipment sent, updates to the customer and thank you / feedback happen in SureShip">
              SureShip · {o ? (o.state === "done" ? "Delivered" : o.state === "attention" ? `Needs attention: ${o.why}` : `On its way (${o.why})`) : "shipment, updates, thank you"}
            </span>;
          })()}
        </li>
      </ol>
      {noting && po.step === noting && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); onStep(noting, false, note); setNoting(null); }}>
          <input autoFocus className={`${field} min-w-0 flex-1 sm:max-w-xl`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300}
            placeholder={noting === "packing" ? "Note (optional): boxes, weight…" : noting === "courier" ? "Note (optional): which courier, pickup time…" : "Note (optional)"} onKeyDown={(e) => { if (e.key === "Escape") setNoting(null); }} />
          <button type="submit" className={mainBtn}>Done: {PO_STEPS.find((x) => x.key === noting)?.label}</button>
          <button type="button" onClick={() => setNoting(null)} className={softBtn}>Cancel</button>
        </form>
      )}
      {notes.length > 0 && (
        <ul className="space-y-0.5 text-[12.5px] text-muted">
          {notes.map((s) => <li key={s.key}><span className="font-medium text-ink-2">{s.label}:</span> {po.steps[s.key]!.note} <span className="text-faint">· {po.steps[s.key]!.by}</span></li>)}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Where it ships (Confirm address) ---------------- */

function ShipTo({ po }: { po: PoView }) {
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

function CustomerRow({ po, canMake, onPick }: { po: PoView; canMake: boolean; onPick: (id: string) => Promise<unknown> }) {
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => void fetch(`${API}?customers=${encodeURIComponent(q)}`).then((r) => r.json()).then((j: { customers?: { id: string; name: string }[] }) => setHits(j.customers ?? [])).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [q]);
  const locked = Boolean(po.quote || po.pi);
  const how = po.customerHow === "email" ? "from the sender's email" : po.customerHow === "domain" ? "from the sender's company email" : po.customerHow === "name" ? "from the name on the PO — check it" : po.customerHow === "picked" ? "picked" : "";
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
      {!editing ? <>
        {po.customerName ? <h2 className="text-[18px] font-semibold leading-snug text-ink">{po.customerName}</h2> : <h2 className="text-[18px] font-semibold text-high">Customer not known yet</h2>}
        {how && <span className="text-[12.5px] text-muted">({how})</span>}
        {canMake && !locked && <button type="button" onClick={() => setEditing(true)} className="press rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-brand hover:bg-brand-soft">{po.customerName ? "Change" : "Pick the customer"}</button>}
      </> : (
        <div className="relative w-full max-w-md">
          <input autoFocus className={`${field} w-full`} placeholder="Type the customer's name" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }} />
          {hits.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl bg-surface py-1 shadow-pop">
              {hits.map((h) => <li key={h.id}><button type="button" onClick={async () => { setEditing(false); setQ(""); await onPick(h.id); }} className="block w-full px-3 py-2 text-left text-[13.5px] text-ink hover:bg-surface-2">{h.name}</button></li>)}
            </ul>
          )}
          <button type="button" onClick={() => setEditing(false)} className="mt-1 text-[12.5px] text-muted hover:text-ink">Cancel</button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Items ---------------- */

type Act = (what: string, body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;

function StockBadge({ l }: { l: PoLineView }) {
  if (!l.itemId) return <span className="rounded-full bg-medium-bg px-2.5 py-0.5 text-[12px] font-semibold text-ink-2">New item?</span>;
  const s = stockState(l.qty, l.onHand, l.service);
  if (s.state === "service") return <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-[12px] font-semibold text-info">Service</span>;
  if (s.state === "ok") return <span className="num rounded-full bg-low-bg px-2.5 py-0.5 text-[12px] font-semibold text-low">In stock · {l.onHand}</span>;
  if (s.state === "short") return <span className="num rounded-full bg-medium-bg px-2.5 py-0.5 text-[12px] font-semibold text-ink-2">{l.onHand} in stock · order {s.short}</span>;
  if (s.state === "none") return <span className="rounded-full bg-high-bg px-2.5 py-0.5 text-[12px] font-semibold text-high">Not in stock</span>;
  return <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-muted">Stock unknown</span>;
}

function Lines({ po, canMake, needItems, items, act, busy }: { po: PoView; canMake: boolean; needItems: () => Promise<Item[]>; items: Item[] | null; act: Act; busy: string }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const toOrder = po.lines.filter((l) => { const s = stockState(l.qty, l.onHand, l.service); return l.itemId && (s.state === "none" || s.state === "short"); });
  const fresh = po.lines.filter((l) => !l.itemId);
  const inStock = po.lines.filter((l) => l.itemId && ["ok", "service"].includes(stockState(l.qty, l.onHand, l.service).state));
  const total = po.lines.reduce((t, l) => t + (l.qty ?? 0) * (l.rate ?? l.unitRate ?? 0), 0);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="w-[86px] shrink-0 text-[12.5px] font-medium text-muted">Items</span>
        {po.lines.length ? (
          <span className="text-[12.5px] text-muted">{total > 0 && <span className="num font-semibold text-ink-2">{inr(total)} before tax · </span>}{inStock.length} of {po.lines.length} in stock{toOrder.length ? ` · to order: ${toOrder.map((l) => l.itemName ?? l.text).join(", ").slice(0, 160)}` : ""}{fresh.length ? ` · ${fresh.length} not one of our items yet` : ""}</span>
        ) : <span className="text-[12.5px] text-muted">{po.look === "due" ? "Reading the scan…" : "No items could be read off this PDF. Add them below."}</span>}
      </div>
      {po.lines.length > 0 && (
        <ul className="divide-y divide-line/60 rounded-xl border border-line/80">
          {po.lines.map((l) => <LineRow key={l.id} po={po} l={l} canMake={canMake} needItems={needItems} items={items} act={act} busy={busy} />)}
        </ul>
      )}
      {canMake && (adding ? (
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
          <StockBadge l={l} />
          {canMake && !locked && <>
            <button type="button" onClick={() => { void needItems(); setPicking(!picking); setMaking(false); }} className="press rounded-full px-2 py-0.5 text-[12.5px] font-semibold text-brand hover:bg-brand-soft">{l.itemId ? "Change" : "Match"}</button>
            {!l.itemId && <button type="button" onClick={() => { setMaking(!making); setPicking(false); }} className="press rounded-full px-2 py-0.5 text-[12.5px] font-semibold text-brand hover:bg-brand-soft">Make item</button>}
            <button type="button" onClick={() => { if (confirm("Take this line off the PO?")) void save({ remove: true }); }} aria-label="Remove line" title="Remove line" className="press grid size-6 place-items-center rounded-full text-muted hover:bg-high-bg hover:text-high">×</button>
          </>}
          {busy === `line:${l.id}` && <Spinner />}
        </div>
      </div>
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
                <span className={`num shrink-0 text-[12px] font-semibold ${i.service ? "text-info" : (i.onHand ?? 0) > 0 ? "text-low" : "text-high"}`}>{i.service ? "Service" : `${i.onHand ?? 0} in stock`}</span>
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

function QuoteAndPi({ po, canMake, act, busy }: { po: PoView; canMake: boolean; act: Act; busy: string }) {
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
      setPick((p) => p || (j.quotes?.[0] && j.quotes[0].match > 0 ? j.quotes[0].id : ""));
    }).catch(() => { if (!gone) { setLoading(false); setLoadErr("Couldn't read their quotations."); } });
    return () => { gone = true; };
  }, [wantQuotes, po._id, po.customerId, linesKey]);

  const label = "w-[86px] shrink-0 text-[12.5px] font-medium text-muted";
  if (po.pi) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
        <span className={label}>PI</span>
        <a href={zohoUrl("salesorder", po.pi.id)} target="_blank" rel="noreferrer" className="num font-semibold text-brand hover:underline">{po.pi.number}</a>
        <span className="text-[12.5px] text-muted">made by {po.pi.by} · {when(po.pi.at)}{po.quote ? <> · from <a href={zohoUrl("estimate", po.quote.id)} target="_blank" rel="noreferrer" className="hover:underline">{po.quote.number}</a></> : null}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${po.pi.poAttached ? "bg-low-bg text-low" : "bg-medium-bg text-ink-2"}`}>{po.pi.poAttached ? "PO number and PDF on it" : "PO PDF not attached — add it in the Invoice Converter"}</span>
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
            <button type="button" onClick={() => { if (confirm(`Make the PI from ${po.quote!.number}${po.poNumber ? `, with PO ${po.poNumber}` : ""} and the PO's PDF attached?`)) void act("pi", { action: "makePi" }); }} disabled={!!busy} className={mainBtn}>{busy === "pi" ? <Busy text="Making the PI…" /> : po.quote.made ? "Customer accepted · make the PI" : "Make the PI"}</button>
            <span className="text-[12.5px] text-muted">{po.lines.some((l) => { const s = stockState(l.qty, l.onHand, l.service).state; return s === "none" || s === "short"; }) ? "Some items aren't in stock: you can still make the PI." : ""}</span>
          </div>
        )}
      </div>
    );
  }
  if (!canMake) return <div className="flex items-center gap-2 text-[13.5px]"><span className={label}>Quotation</span><span className="text-muted">Not picked yet.</span></div>;
  if (!po.customerId) return <div className="flex items-center gap-2 text-[13.5px]"><span className={label}>Quotation</span><span className="text-muted">Pick the customer to see their quotations.</span></div>;
  const ready = po.lines.length > 0 && po.lines.every((l) => l.itemId);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-2 text-[13.5px]">
        <span className={label}>Quotation</span>
        <span className="text-[12.5px] text-muted">{loading ? <Busy text="Looking at their quotations…" /> : loadErr ? <span className="text-high">{loadErr}</span> : quotes && quotes.length ? "Did we quote them? Their quotations, closest to this PO first:" : "No quotation for them in the last year."}</span>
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
        {quotes && quotes.length > 0 && <button type="button" onClick={() => void act("pickQuote", { action: "pickQuote", estimateId: pick })} disabled={!pick || !!busy} className={mainBtn}>{busy === "pickQuote" ? <Busy text="Saving…" /> : "This is the quotation"}</button>}
        <span className="text-[12.5px] text-muted">{quotes && quotes.length > 0 ? "or" : ""} we didn&apos;t quote:</span>
        <button type="button" onClick={() => void act("quote", { action: "makeQuote", send: false })} disabled={!ready || !!busy} className={softBtn} title={ready ? "A draft quotation in Zoho Books from this PO's items" : "Every line needs one of our items first"}>{busy === "quote" ? <Busy text="Making…" /> : "Make quotation from PO"}</button>
        <button type="button" onClick={() => { if (confirm("Make the quotation and email it to the customer from Zoho Books?")) void act("quoteSend", { action: "makeQuote", send: true }); }} disabled={!ready || !!busy} className={softBtn}>{busy === "quoteSend" ? <Busy text="Sending…" /> : "Make and email it"}</button>
        {!ready && <span className="text-[12.5px] text-muted">{po.lines.length ? "Match or make an item for every line first." : "Add the items first."}</span>}
      </div>
    </div>
  );
}

/* ---------------- SureShip ---------------- */

const shipWhen = (s?: string) => (s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", ...(s.length > 10 && !s.endsWith("T00:00:00.000Z") ? { hour: "numeric", minute: "2-digit" } : {}) }) : "");

/** The order's shipments as SureShip has them (owner: from "Shipment sent" on, SureShip does it all; we only show it). */
function Shipments({ ships }: { ships: ShipLite[] }) {
  return (
    <div className="flex flex-wrap gap-2 text-[13.5px]">
      <span className="w-[86px] shrink-0 text-[12.5px] font-medium text-muted">SureShip</span>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {ships.map((s) => {
          const st = shipState(s);
          return (
            <li key={s.id} className={`rounded-xl px-3.5 py-2.5 ${st.state === "attention" ? "bg-high-bg" : st.state === "done" ? "bg-low-bg/60" : "bg-info-bg/60"}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${st.state === "attention" ? "bg-high text-surface" : st.state === "done" ? "bg-low text-surface" : "bg-info text-surface"}`}>{st.state === "done" ? "Delivered" : st.state === "attention" ? "Needs attention" : "On its way"}</span>
                <span className="num font-semibold text-ink">{s.tracking}</span>
                <span className="text-[12.5px] text-ink-2">{s.carrier}{s.invoice ? ` · invoice ${s.invoice}` : ""}{s.shippedOn ? ` · sent ${day(s.shippedOn)}` : ""}{s.deliveredAt && st.state === "done" ? ` · delivered ${shipWhen(s.deliveredAt)}` : ""}</span>
              </div>
              {st.state === "attention" && <p className="mt-1 text-[12.5px] font-semibold text-high">{st.why}</p>}
              {s.last?.text && <p className="mt-1 text-[12.5px] text-ink-2">{s.last.text}{s.last.place ? ` · ${s.last.place}` : ""}{s.last.at ? <span className="text-muted"> · {shipWhen(s.last.at)}</span> : null}</p>}
              {s.product && <p className="text-[12px] text-muted">{s.product}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** SureShip's connection: when it was read, Refresh; Admin saves its login once. */
function SureshipBar({ s, onDone }: { s: Sure; onDone: () => void }) {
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

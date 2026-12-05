"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PoView } from "@/lib/poIntakeServer";
import { ORDER_STAGES, PO_STEPS, orderShipState, orderStage, stepOf, waitTone, waitingDays, type OrderStage } from "@/lib/poIntake";
import { MoreMenu, Skeleton } from "../ui";
import { API, Busy, ConnectMailbox, type Item, MAILBOX, Spinner, type Sure, SureshipBar, day, post } from "./parts";
import { OrderPane, Progress } from "./OrderPane";

/*
 * Logistics Follow-ups → Orders (owner, 30 Nov: "a place where you can see all POs, their progress and not too many
 * details"). Five tiles (New PO · Packing · Shipping · Needs attention · Delivered) count and filter; the list (what needs
 * work first) on the left, the chosen order on the right. Every order is shown; the tiles narrow it down.
 */

/** `stale`: the last saved list, shown while the fresh one is built (nothing is started from it). */
type Data = { pos: PoView[]; mail: { connected: boolean; at?: string; error?: string }; sureship: Sure; canMake: boolean; aiOn?: boolean; stale?: boolean };
type Row = { po: PoView; stage: OrderStage; at: number; date: string };

const TILE: Record<OrderStage, { on: string; off: string; num: string }> = {
  new: { on: "bg-brand-soft ring-2 ring-brand/50", off: "bg-surface", num: "text-brand" },
  packing: { on: "bg-medium-bg ring-2 ring-medium/60", off: "bg-surface", num: "text-ink" },
  shipping: { on: "bg-info-bg ring-2 ring-info/50", off: "bg-surface", num: "text-info" },
  attention: { on: "bg-high-bg ring-2 ring-high/50", off: "bg-surface", num: "text-high" },
  delivered: { on: "bg-low-bg ring-2 ring-low/50", off: "bg-surface", num: "text-low" },
};

/** One short line for the list: where it is right now. */
function statusLine(p: PoView, stage: OrderStage): { text: string; cls: string } {
  if (stage === "new") return { text: !p.customerId ? "Pick the customer" : p.quote ? `Make the PI (${p.quote.number})` : "Pick / make the quotation", cls: "text-brand" };
  if (stage === "packing") {
    const step = stepOf(p.steps), w = waitingDays(p.steps), tone = waitTone(w);
    return { text: `${PO_STEPS.find((x) => x.key === step)?.label ?? "Packing"}${tone ? ` · ${w} d` : ""}`, cls: tone === "red" ? "text-high" : tone === "amber" ? "text-ink-2 font-semibold" : "text-ink-2" };
  }
  const o = orderShipState(p.ships);
  if (stage === "attention") return { text: o?.why ?? "Needs attention", cls: "text-high font-semibold" };
  if (stage === "delivered") {
    const d = p.ships.map((s) => s.deliveredAt).filter(Boolean).sort().at(-1);
    return { text: d ? `Delivered ${new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "Done (invoiced)", cls: "text-low" };
  }
  const last = p.ships.flatMap((s) => (s.last ? [s.last] : [])).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))[0];
  return { text: p.ships.length ? `On its way${last?.place ? ` · ${last.place}` : ""}` : "Waiting for SureShip", cls: "text-info" };
}

export function OrdersView({ tabs, openFirst }: { tabs?: React.ReactNode; openFirst?: string | null }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<OrderStage | "">("");
  // POs that came by email and have no PI yet (5 Dec, Jasmeet: see the emailed POs directly).
  const [mailOnly, setMailOnly] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(openFirst ?? null);
  const onPage = useRef(true);
  useEffect(() => () => { onPage.current = false; }, []);

  // mine: right after a change made on this page, so the list is built now (not a server's kept copy from before it).
  const load = useCallback(async (look = true, fresh = false, mine = false): Promise<void> => {
    const r = await fetch(`${API}?${hidden ? "hidden=1&" : ""}${look ? "" : "look=0&"}${fresh ? "fresh=1&" : ""}${mine ? "mine=1" : ""}`, { cache: "no-store" }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as (Data & { error?: string }) | null;
    if (!r?.ok || !j || j.error) { setError(j?.error ?? "Couldn't load the orders."); return; }
    setError("");
    // A fresh list never gives way to a saved one that arrives after it.
    setData((d) => (j.stale && d && !d.stale ? d : j));
    if (j.stale && !fresh && onPage.current) await load(look, true);
  }, [hidden]);
  useEffect(() => { void load(); }, [load]);
  const needItems = useCallback(async () => {
    if (items) return items;
    const j = (await (await fetch(`${API}?items=1`, { cache: "no-store" })).json().catch(() => ({}))) as { items?: Item[] };
    setItems(j.items ?? []);
    return j.items ?? [];
  }, [items]);

  // Full PO reading (owner, 2 Dec): Claude reads each new PO on the server, one per request, while this page is open.
  const aiAsked = useRef(new Set<string>());
  useEffect(() => {
    if (data?.stale) return; // only from the fresh list
    const due = (data?.pos ?? []).filter((p) => p.ai?.state === "due" && !aiAsked.current.has(p._id));
    if (!due.length) return;
    let stop = false;
    void (async () => {
      for (const p of due) {
        if (stop || !onPage.current) break;
        aiAsked.current.add(p._id);
        setNote(`Reading the PO ${p.fileName}…`);
        await post({ action: "aiRead", id: p._id }).catch(() => null);
      }
      setNote("");
      if (!stop && onPage.current) await load(false);
    })();
    return () => { stop = true; };
  }, [data, load]);

  // Scans and photos: their first page is read here, in this browser, one at a time (only when Claude isn't reading them).
  const read = useRef(new Set<string>());
  useEffect(() => {
    if (data?.stale) return; // only from the fresh list
    const due = (data?.pos ?? []).filter((p) => p.look === "due" && p.hasPdf && p.ai?.state !== "due" && p.ai?.state !== "done" && !read.current.has(p._id));
    if (!due.length) return;
    let stop = false;
    void (async () => {
      const { readPages, readPicture, stopReading } = await import("@/lib/pageRead");
      for (const p of due) {
        if (stop || !onPage.current) break;
        read.current.add(p._id);
        setNote(`Reading the scanned PO ${p.fileName}… keep this page open.`);
        try {
          const r = await fetch(`${API}?pdf=${p._id}`);
          const type = r.headers.get("content-type") ?? "";
          const blob = await r.blob();
          const text = await (type.startsWith("image/") ? readPicture(blob) : readPages(new Uint8Array(await blob.arrayBuffer()))).catch(() => null);
          await post({ action: "picture", id: p._id, text });
        } catch { /* tried again next time */ }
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
    setNote(Number(j.added) ? `${j.added} new PO${Number(j.added) === 1 ? "" : "s"} from ${MAILBOX}.` : `Nothing new in ${MAILBOX}.`);
    await load(false, true, true);
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const upload = async (f: File) => {
    setUploading(true);
    const fd = new FormData(); fd.set("file", f);
    const r = await fetch(API, { method: "POST", body: fd }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { id?: string; error?: string } | null;
    setUploading(false);
    if (!r?.ok || j?.error) { setError(j?.error ?? "Couldn't add the PO."); return; }
    await load(false, true, true);
    if (j?.id) setOpenId(j.id);
  };

  const rows = useMemo<Row[]>(() => (data?.pos ?? []).map((po) => ({ po, stage: orderStage(po), at: 0, date: po.steps.received?.at ?? po.createdAt }))
    // Latest first (owner, 30 Nov): by when it came in — the email, the upload, or the PI date for Zoho ones.
    .sort((a, b) => b.date.localeCompare(a.date)), [data]);
  const counts = useMemo(() => { const c = new Map<OrderStage, number>(); for (const r of rows) c.set(r.stage, (c.get(r.stage) ?? 0) + 1); return c; }, [rows]);
  const s = q.trim().toLowerCase();
  const fromMail = (r: Row) => r.po.source.kind === "mail" && !r.po.pi;
  const mailCount = useMemo(() => rows.filter(fromMail).length, [rows]);
  const shown = useMemo(() => rows.filter((r) => (!filter || r.stage === filter) && (!mailOnly || fromMail(r)) && (!s || [r.po.customerName, r.po.poNumber, r.po.pi?.number, r.po.quote?.number, r.po.fileName, ...r.po.lines.map((l) => `${l.text} ${l.itemName ?? ""}`), ...r.po.ships.map((x) => x.tracking)].join(" ").toLowerCase().includes(s))), [rows, filter, mailOnly, s]);
  const [more, setMore] = useState(1);
  useEffect(() => setMore(1), [filter, mailOnly, s]);
  const PAGE = 80;
  const page = shown.slice(0, PAGE * more);

  const [wide, setWide] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  const current = shown.find((r) => r.po._id === openId) ?? rows.find((r) => r.po._id === openId) ?? (wide ? shown[0] : undefined);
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {tabs}
        <input className="h-10 w-full min-w-0 rounded-full border border-line bg-surface px-4 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 sm:w-60" placeholder="Search customer, PO, PI, item" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        {data?.canMake && <>
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="press h-10 shrink-0 rounded-full bg-surface px-4 text-[13px] font-semibold text-ink shadow-card hover:bg-surface-2 disabled:opacity-60" title="A PO that came another way (WhatsApp, hand delivery): PDF or photo">{uploading ? <Busy text="Reading…" /> : "+ Add a PO"}</button>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf,image/jpeg,image/png,.jpg,.jpeg,.png" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
        </>}
        {data && (mailCount > 0 || mailOnly) && (
          <button type="button" aria-pressed={mailOnly} onClick={() => setMailOnly(!mailOnly)} title={"POs that came to " + MAILBOX + " and have no PI yet"}
            className={`press h-10 shrink-0 rounded-full px-4 text-[13px] font-semibold ${mailOnly ? "bg-brand-soft text-brand" : "bg-surface text-ink shadow-card hover:bg-surface-2"}`}>
            From email <span className="num">{mailCount}</span>{mailOnly && <span aria-hidden> ×</span>}
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
          {data?.mail.connected && (
            <span className="inline-flex items-center gap-1" title={`New POs are read from ${MAILBOX}`}>
              <span className="size-1.5 rounded-full bg-low" aria-hidden />po@ · {checking ? <Spinner size={11} /> : ago(data.mail.at) || "not yet"}
            </span>
          )}
          {data && <SureshipBar s={data.sureship} onDone={() => load(false)} />}
          {hidden && <button type="button" aria-pressed onClick={() => setHidden(false)} className="press inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 font-semibold text-brand">Showing removed <span aria-hidden>×</span></button>}
          {/* Rarely used (5 Dec): check the mailbox now, removed orders. */}
          <MoreMenu items={[
            { label: checking ? "Checking po@…" : "Check po@ for new POs now", onClick: () => void checkNow(), disabled: checking, hidden: !data?.mail.connected },
            { label: hidden ? "Hide removed orders" : "Show removed orders", onClick: () => setHidden(!hidden) },
          ]} />
        </div>
      </div>
      {data?.stale && !note && <p className="text-[12.5px] text-muted" role="status">Updating…</p>}
      {note && <p className="text-[12.5px] text-muted" role="status">{note}</p>}
      {data && !data.mail.connected && <ConnectMailbox onDone={() => void load()} />}
      {data?.mail.error && <p className="rounded-xl bg-medium-bg px-4 py-2.5 text-[13px] text-ink-2">{MAILBOX}: {data.mail.error}</p>}
      {error && <p className="rounded-xl bg-high-bg px-4 py-2.5 text-[13px] text-high">{error}</p>}

      {/* The five stages: how many, and click to see only those */}
      {data && (!current || wide) && (
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0" role="group" aria-label="Show orders at">
          {ORDER_STAGES.map(({ key, label }) => {
            const n = counts.get(key) ?? 0, on = filter === key, t = TILE[key];
            return (
              <button key={key} type="button" aria-pressed={on} onClick={() => setFilter(on ? "" : key)}
                className={`press min-w-[104px] shrink-0 rounded-2xl px-3.5 py-2 text-left shadow-card sm:min-w-0 sm:px-4 sm:py-2.5 ${on ? t.on : `${t.off} hover:bg-surface-2`} ${key === "attention" && n === 0 ? "opacity-60" : ""}`}>
                <span className={`num block text-[22px] font-semibold leading-tight ${n ? t.num : "text-muted"}`}>{n}</span>
                <span className="block text-[12.5px] font-medium text-ink-2">{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {!data ? <Skeleton className="h-[420px]" /> : shown.length === 0 ? (
        <p className="card p-6 text-[14px] text-muted">{s || filter || mailOnly ? "Nothing here." : `No orders yet. POs sent to ${MAILBOX} show here.`}</p>
      ) : (
        <div ref={paneRef} className="lg:grid lg:grid-cols-[minmax(270px,330px)_minmax(0,1fr)] lg:gap-4" style={paneH ? { height: paneH } : undefined}>
          {(wide || !current) && (
            <nav className="card no-scrollbar overflow-y-auto lg:h-full" aria-label="Orders">
              <ul>
                {page.map((r) => {
                  const on = current?.po._id === r.po._id, st = statusLine(r.po, r.stage);
                  return (
                    <li key={r.po._id}>
                      <button type="button" onClick={() => setOpenId(r.po._id)} aria-current={on ? "true" : undefined} className={`block w-full border-b border-line/50 px-4 py-2.5 text-left ${on ? "bg-brand-soft" : "hover:bg-surface-2/70"}`}>
                        <span className="flex items-baseline gap-2">
                          <span className={`min-w-0 flex-1 truncate text-[13.5px] font-semibold ${on ? "text-brand" : "text-ink"}`}>{r.po.customerName ?? "Customer not known yet"}</span>
                          <span className="num shrink-0 text-[12px] text-muted">{r.po.poNumber ? `PO ${r.po.poNumber}` : r.po.pi?.number ?? ""}</span>
                        </span>
                        <span className="mt-1 flex items-center gap-2">
                          <Progress at={r.stage === "new" ? 0 : r.stage === "packing" ? (PO_STEPS.slice(1).some((x) => r.po.steps[x.key]) ? 2 : 1) : r.stage === "delivered" ? 4 : 3} bad={r.stage === "attention"} small />
                          <span className={`min-w-0 flex-1 truncate text-[12px] ${st.cls}`}>{st.text}</span>
                          <span className="num shrink-0 text-[11.5px] text-muted">{day(r.date)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {shown.length > page.length && <button type="button" onClick={() => setMore((m) => m + 1)} className="block w-full py-3 text-center text-[13px] font-semibold text-brand hover:bg-surface-2/50">Show more · {shown.length - page.length} left</button>}
            </nav>
          )}
          {current && (
            <section className="card no-scrollbar overflow-y-auto lg:h-full" aria-label="The order">
              {!wide && <button type="button" onClick={() => setOpenId(null)} className="press m-3 mb-0 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-brand hover:bg-brand-soft">← All orders</button>}
              <OrderPane key={current.po._id} po={current.po} canMake={data.canMake} needItems={needItems} items={items} onChange={() => load(false, true, true)} sureshipUrl={data.sureship.url} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { OpenQuote } from "@/lib/poIntakeServer";
import { Skeleton } from "../ui";
import { API, QuoteDetail, QuoteRowItem, type QuoteStage, quoteStage } from "./parts";

/*
 * Logistics Follow-ups → Waiting for PO (owner, 30 Nov: "a tracker for every single quotation"; kept apart from the
 * orders so the packing list stays clean). Every goods quotation of the year with no order yet: the customer's PO is
 * awaited. When it comes, "PO received" starts the order and it moves to Orders.
 */

const FILTERS: { key: QuoteStage; label: string }[] = [
  { key: "q_wait", label: "Open" }, { key: "q_lost", label: "Declined / expired" }, { key: "q_invoiced", label: "Invoiced, no PI" },
];

export function WaitingForPo({ tabs, onStarted }: { tabs?: React.ReactNode; onStarted: (orderId: string) => void }) {
  const [quotes, setQuotes] = useState<OpenQuote[] | null>(null);
  const [canMake, setCanMake] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<QuoteStage>("q_wait");
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    void fetch(`${API}?openQuotes=1`, { cache: "no-store" }).then((r) => r.json()).then((j: { quotes?: OpenQuote[]; canMake?: boolean; error?: string }) => {
      if (j.error) { setError(j.error); return; }
      setQuotes(j.quotes ?? []); setCanMake(Boolean(j.canMake));
    }).catch(() => setError("Couldn't load the quotations."));
  }, []);
  const counts = useMemo(() => { const c = new Map<QuoteStage, number>(); for (const x of quotes ?? []) c.set(quoteStage(x), (c.get(quoteStage(x)) ?? 0) + 1); return c; }, [quotes]);
  const s = q.trim().toLowerCase();
  const shown = useMemo(() => (quotes ?? []).filter((x) => quoteStage(x) === filter && (!s || [x.customerName, x.number, x.salesperson, ...x.items.map((i) => i.name)].join(" ").toLowerCase().includes(s))), [quotes, filter, s]);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  const current = shown.find((x) => x.id === openId) ?? (wide ? shown[0] : undefined);
  const paneRef = useRef<HTMLDivElement>(null);
  const [paneH, setPaneH] = useState<number | null>(null);
  useEffect(() => {
    if (!wide) { setPaneH(null); return; }
    const fit = () => { const el = paneRef.current; if (el) setPaneH(Math.max(420, Math.round(window.innerHeight - el.getBoundingClientRect().top - 16))); };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [wide, quotes]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {tabs}
        <input className="h-10 w-full min-w-0 rounded-full border border-line bg-surface px-4 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 sm:w-60" placeholder="Search customer, quote, item" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <div className="inline-flex rounded-full bg-surface p-1 shadow-card" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className={`num h-8 whitespace-nowrap rounded-full px-3 text-[12.5px] font-semibold ${filter === f.key ? "bg-brand-soft text-brand" : "text-muted hover:text-ink"}`}>{f.label} · {counts.get(f.key) ?? 0}</button>
          ))}
        </div>
      </div>
      <p className="text-[12.5px] text-muted">Goods quotations since 1 April with no order yet. When the customer&apos;s PO comes, open the quote and press “PO received”.</p>
      {error && <p className="rounded-xl bg-high-bg px-4 py-2.5 text-[13px] text-high">{error}</p>}
      {!quotes ? <Skeleton className="h-[420px]" /> : shown.length === 0 ? <p className="card p-6 text-[14px] text-muted">Nothing here.</p> : (
        <div ref={paneRef} className="lg:grid lg:grid-cols-[minmax(270px,330px)_minmax(0,1fr)] lg:gap-4" style={paneH ? { height: paneH } : undefined}>
          {(wide || !current) && (
            <nav className="card no-scrollbar overflow-y-auto lg:h-full" aria-label="Quotations">
              {shown.map((x) => (
                <div key={x.id}>
                  <p className="truncate px-4 pt-2 text-[11.5px] font-semibold uppercase tracking-wide text-muted">{x.customerName}</p>
                  <ul><QuoteRowItem q={x} on={current?.id === x.id} onOpen={() => setOpenId(x.id)} /></ul>
                </div>
              ))}
            </nav>
          )}
          {current && (
            <section className="card no-scrollbar overflow-y-auto lg:h-full" aria-label="The quotation">
              {!wide && <button type="button" onClick={() => setOpenId(null)} className="press m-3 mb-0 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-brand hover:bg-brand-soft">← All quotations</button>}
              <QuoteDetail key={current.id} q={current} canMake={canMake} onStarted={async (id) => onStarted(id)} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

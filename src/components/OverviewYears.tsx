"use client";

import { useEffect, useMemo, useState } from "react";
import { inrShort } from "@/lib/overviewMath";
import type { MonthCells, YearRow } from "@/lib/overviewYears";

/*
 * Above the month-by-month chart (owner, 1 Dec): every financial year since 2021 — quotations, invoiced, conversion — and
 * two years of his choosing side by side, month by month. Before GST; quotations only since April 2024 (Zoho Books).
 */

type Data = { years: YearRow[]; months: Record<number, MonthCells>; error?: string };
const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const money = (v: number | null) => (v === null ? "—" : inrShort(v));
const conv = (q: number | null, i: number) => (q ? `${Math.round((i / q) * 100)}%` : "—");

export function OverviewYears({ person }: { person: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setData(null);
    fetch(`/api/overview/years?who=${person}`, { cache: "no-store" }).then((r) => r.json() as Promise<Data>)
      .then((j) => { if (!live) return; if (j.error) setError(j.error); else { setError(""); setData(j); } })
      .catch(() => live && setError("Couldn't reach the server"));
    return () => { live = false; };
  }, [person]);
  const fys = useMemo(() => (data?.years ?? []).map((y) => y.fy), [data]);
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  // This FY against the one before, until he picks others.
  const yA = a ?? fys.at(-1) ?? null, yB = b ?? fys.at(-2) ?? null;
  const best = Math.max(1, ...(data?.years ?? []).map((y) => Math.max(y.invoiced, y.quoted ?? 0)));
  if (error) return <p className="rounded-xl bg-high-bg px-4 py-3 text-[13px] text-high">{error}</p>;
  if (!data) return <div className="card h-[300px] animate-pulse" aria-label="Loading the years" />;
  const now = new Date(Date.now() + 5.5 * 3600_000);
  const nowFy = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const nowSlot = (now.getUTCMonth() + 9) % 12;
  const future = (fy: number, s: number) => fy > nowFy || (fy === nowFy && s > nowSlot);
  const label = (fy: number) => data.years.find((y) => y.fy === fy)?.label ?? String(fy);
  const sel = "h-8 rounded-lg border border-line bg-surface px-2 text-[13px] font-semibold text-ink";
  const th = "px-2.5 py-2 text-right font-medium";
  const td = "num px-2.5 py-1.5 text-right";
  const total = (fy: number | null) => {
    const m = fy === null ? [] : data.months[fy] ?? [];
    const known = m.some((c) => c.quoted !== null);
    const q = known ? m.reduce((n, c) => n + (c.quoted ?? 0), 0) : null, i = m.reduce((n, c) => n + c.invoiced, 0);
    return { q, i };
  };
  const tA = total(yA), tB = total(yB);
  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      {/* Year by year */}
      <section className="card min-w-0 overflow-hidden" aria-label="Year by year">
        <div className="flex items-baseline justify-between gap-3 px-5 pt-4">
          <h3 className="text-[18px] font-semibold text-ink">Year by year</h3>
          <p className="text-[12.5px] text-muted">April–March · before GST</p>
        </div>
        <table className="mt-2 w-full text-[14px]">
          <thead className="text-[12.5px] text-muted"><tr className="border-b border-line">
            <th className="px-5 py-2 text-left font-medium">Year</th><th className={th}>Quotations</th><th className={th}>Invoiced</th><th className={`${th} pr-5`}>Conversion</th>
          </tr></thead>
          <tbody className="divide-y divide-line/60">
            {data.years.map((y) => (
              <tr key={y.fy} className={y.fy === nowFy ? "bg-surface-2/50" : ""}>
                <td className="num px-5 py-2 font-semibold text-ink">{y.label}{y.fy === nowFy && <span className="ml-1.5 text-[11.5px] font-normal text-muted">so far</span>}</td>
                <td className={`${td} text-ink-2`}>{money(y.quoted)}</td>
                <td className={`${td} text-ink`}>
                  <span className="flex items-center justify-end gap-2"><span className="hidden h-1.5 rounded-full bg-[var(--series-2)] sm:block" style={{ width: `${Math.max(2, (y.invoiced / best) * 64)}px` }} aria-hidden />{money(y.invoiced)}</span>
                </td>
                <td className={`${td} pr-5 font-semibold text-ink`}>{y.conversion === null ? "—" : `${y.conversion}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-5 pb-3 pt-2 text-[12px] text-muted">Quotations are in Zoho Books from April 2024; before that only invoices.</p>
      </section>

      {/* Two years, month by month */}
      <section className="card min-w-0 overflow-hidden" aria-label="Two years, month by month">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <h3 className="text-[18px] font-semibold text-ink">Month by month</h3>
          <div className="flex items-center gap-2 text-[13px] text-muted">
            <select className={`${sel} text-[var(--series-1)]`} value={yA ?? ""} onChange={(e) => setA(Number(e.target.value))} aria-label="First year">{fys.map((f) => <option key={f} value={f}>{label(f)}</option>)}</select>
            against
            <select className={sel} value={yB ?? ""} onChange={(e) => setB(Number(e.target.value))} aria-label="Second year">{fys.map((f) => <option key={f} value={f}>{label(f)}</option>)}</select>
          </div>
        </div>
        <div className="no-scrollbar mt-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13.5px]">
            <thead className="text-[12px] text-muted">
              <tr><th /><th colSpan={2} className="px-2.5 pt-1 text-right font-medium">Quotations</th><th colSpan={2} className="px-2.5 pt-1 text-right font-medium">Invoiced</th><th colSpan={2} className="px-2.5 pr-5 pt-1 text-right font-medium">Conversion</th></tr>
              <tr className="border-b border-line">
                <th className="px-5 py-1.5 text-left font-medium">Month</th>
                {[0, 1, 2].map((k) => <FragmentPair key={k} a={yA !== null ? label(yA) : ""} b={yB !== null ? label(yB) : ""} last={k === 2} />)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {MONTHS.map((m, s) => {
                const ca = yA !== null && !future(yA, s) ? data.months[yA]?.[s] : undefined;
                const cb = yB !== null && !future(yB, s) ? data.months[yB]?.[s] : undefined;
                const up = ca && cb ? ca.invoiced >= cb.invoiced : null;
                return (
                  <tr key={m}>
                    <td className="px-5 py-1.5 font-medium text-ink-2">{m}</td>
                    <td className={`${td} text-ink`}>{ca ? money(ca.quoted) : "—"}</td>
                    <td className={`${td} text-muted`}>{cb ? money(cb.quoted) : "—"}</td>
                    <td className={`${td} font-semibold ${up === null ? "text-ink" : up ? "text-low" : "text-high"}`}>{ca ? money(ca.invoiced) : "—"}</td>
                    <td className={`${td} text-muted`}>{cb ? money(cb.invoiced) : "—"}</td>
                    <td className={`${td} text-ink`}>{ca ? conv(ca.quoted, ca.invoiced) : "—"}</td>
                    <td className={`${td} pr-5 text-muted`}>{cb ? conv(cb.quoted, cb.invoiced) : "—"}</td>
                  </tr>
                );
              })}
              <tr className="border-t border-line font-semibold">
                <td className="px-5 py-2 text-ink">Total</td>
                <td className={`${td} text-ink`}>{money(tA.q)}</td><td className={`${td} text-muted`}>{money(tB.q)}</td>
                <td className={`${td} text-ink`}>{money(tA.i)}</td><td className={`${td} text-muted`}>{money(tB.i)}</td>
                <td className={`${td} text-ink`}>{conv(tA.q, tA.i)}</td><td className={`${td} pr-5 text-muted`}>{conv(tB.q, tB.i)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="px-5 pb-3 pt-2 text-[12px] text-muted">The first year&apos;s invoiced is green when it beat the second year&apos;s month, red when it didn&apos;t.</p>
      </section>
    </div>
  );
}

/** The two years' short labels over a pair of columns. */
function FragmentPair({ a, b, last }: { a: string; b: string; last: boolean }) {
  return <>
    <th className="px-2.5 py-1.5 text-right font-semibold text-[var(--series-1)]">{a}</th>
    <th className={`px-2.5 py-1.5 text-right font-medium ${last ? "pr-5" : ""}`}>{b}</th>
  </>;
}

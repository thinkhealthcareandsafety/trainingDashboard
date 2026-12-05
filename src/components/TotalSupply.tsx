"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { btn, inputCls } from "./ui";

/*
 * Total Supply quotations (owner, 2 Dec: "any quotations that we select total supply with, we drag it here for records").
 * Every Total Supply quotation made from a quote's email step (same items, each price up 1–15%), newest first, with its PDF
 * again and its lines. They're made in Quotations → a quote → Save & email… → Total Supply quotation.
 */

type Rec = {
  number: string; at: string; mainNumber: string; estimateId: string; customerName: string; to: string[]; cc: string[]; by: string; total: number;
  lines: { name: string; qty: number; was: number; rate: number; percent: number }[];
};
type Res = { ready: boolean; from: string; quotes: Rec[]; error?: string };

const inr = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export function TotalSupply() {
  const [res, setRes] = useState<Res | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/quotations?tsList=1").then((r) => r.json()).then((j: Res) => setRes(j)).catch(() => setRes({ ready: false, from: "", quotes: [], error: "Couldn't reach the server" }));
  }, []);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (res?.quotes ?? []).filter((r) => !k || [r.number, r.mainNumber, r.customerName, r.by, ...r.to].some((v) => v?.toLowerCase().includes(k)));
  }, [res, q]);
  const sum = shown.reduce((n, r) => n + r.total, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputCls} !h-9 min-w-0 max-w-sm flex-1 text-[14px]`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number, customer, our quote, email" aria-label="Search Total Supply quotations" />
        {res && !res.error && (
          // Connected: a quiet status (5 Dec); not connected keeps the amber pill — that one needs doing.
          res.ready ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-muted" title="Total Supply quotations are emailed from this Gmail">
              <span className="size-1.5 rounded-full bg-low" aria-hidden />Gmail · {res.from}
            </span>
          ) : (
            <span className="rounded-full bg-medium-bg px-3 py-1 text-[13px] font-medium text-medium" title="Set TS_GMAIL_APP_PASSWORD on Vercel (an App Password of this Gmail) to email them">
              Gmail not connected yet · {res.from}
            </span>
          )
        )}
        {res && shown.length > 0 && <span className="ml-auto text-[13.5px] text-muted">{shown.length} quotation{shown.length === 1 ? "" : "s"} · {inr(Math.round(sum))}</span>}
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {!res ? <p className="px-5 py-10 text-center text-[14.5px] text-muted">Getting the Total Supply quotations…</p>
          : res.error ? <p className="px-5 py-10 text-center text-[14.5px] text-high">{res.error}</p>
          : !res.quotes.length ? (
            <div className="px-5 py-12 text-center">
              <p className="text-[15px] font-semibold text-ink">No Total Supply quotations yet</p>
              <p className="mt-1 text-[14px] text-muted">Make one from a quote: Quotations → the quote → Save &amp; email… → Total Supply quotation. It shows here once it&apos;s sent.</p>
            </div>
          ) : !shown.length ? <p className="px-5 py-10 text-center text-[14.5px] text-muted">Nothing matches.</p>
          : (
            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full min-w-[52rem] text-[14px]">
                <thead>
                  <tr className="border-b border-line text-left text-[12.5px] text-muted">
                    <th className="px-4 py-2.5 font-semibold">Total Supply quotation</th><th className="px-4 py-2.5 font-semibold">Customer</th>
                    <th className="px-4 py-2.5 font-semibold">From our quote</th><th className="px-4 py-2.5 text-right font-semibold">Total</th>
                    <th className="px-4 py-2.5 font-semibold">Sent to</th><th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <Fragment key={r.number}>
                      <tr className="cursor-pointer border-b border-line hover:bg-surface-2/60" onClick={(e) => { if ((e.target as Element).closest("a, button")) return; setOpen((o) => (o === r.number ? null : r.number)); }}>
                        <td className="px-4 py-2.5"><div className="font-semibold text-ink">{r.number}</div><div className="text-[13px] text-muted">{when(r.at)} · {r.by}</div></td>
                        <td className="px-4 py-2.5 text-ink-2">{r.customerName}</td>
                        <td className="px-4 py-2.5 text-ink-2">{r.mainNumber}</td>
                        <td className="num px-4 py-2.5 text-right font-semibold text-ink">{inr(r.total)}</td>
                        <td className="max-w-[16rem] truncate px-4 py-2.5 text-[13.5px] text-ink-2" title={[...r.to, ...r.cc].join(", ")}>{r.to.join(", ")}</td>
                        <td className="px-4 py-2.5 text-right">
                          <a className={`${btn.ghost} !h-8`} href={`/api/quotations?tsRecordPdf=${encodeURIComponent(r.number)}`} target="_blank" rel="noreferrer">PDF</a>
                        </td>
                      </tr>
                      {open === r.number && (
                        <tr className="border-b border-line bg-surface-2/40">
                          <td colSpan={6} className="px-4 py-3">
                            <table className="w-full max-w-3xl text-[13.5px]">
                              <thead><tr className="text-left text-[12.5px] text-muted"><th className="py-1 pr-3 font-semibold">Item</th><th className="py-1 pr-3 text-right font-semibold">Qty</th><th className="py-1 pr-3 text-right font-semibold">Our price</th><th className="py-1 pr-3 text-right font-semibold">Up by</th><th className="py-1 text-right font-semibold">Total Supply price</th></tr></thead>
                              <tbody>{r.lines.map((l, i) => (
                                <tr key={i} className="border-t border-line text-ink"><td className="py-1.5 pr-3">{l.name}</td><td className="num py-1.5 pr-3 text-right">{l.qty}</td><td className="num py-1.5 pr-3 text-right text-muted">{inr(l.was)}</td><td className="num py-1.5 pr-3 text-right text-muted">{l.percent}%</td><td className="num py-1.5 text-right font-semibold">{inr(l.rate)}</td></tr>
                              ))}</tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
    </div>
  );
}

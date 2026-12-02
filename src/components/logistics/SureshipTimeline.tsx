"use client";

import { useState } from "react";
import { cpText, shipState, thankYouMissing, type ShipLite } from "@/lib/poIntake";
import { day, shipWhen } from "./parts";

/*
 * What SureShip did for an order (owner, 30 Nov: "how SureShip handles things, we need to see them here; if the
 * notifications and updates are sent, we at least need to know if it was sent automatically"). Per shipment: booked
 * (and the customer told), the courier's updates, out for delivery (customer told), delivered (the delivered message = our
 * thank you), and who received it. A message SureShip didn't send shows grey.
 */

function Told({ at, what }: { at?: string; what: string }) {
  return at
    ? <span className="inline-flex items-center gap-1 rounded-full bg-low-bg px-2 py-0.5 text-[12px] font-semibold text-low" title={`SureShip sent the customer the ${what} message by itself`}>✓ Customer told · auto · {shipWhen(at)}</span>
    : <span className="inline-flex items-center rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-medium text-muted">{what} message not sent</span>;
}

function Row({ dot, title, sub, children }: { dot: "done" | "now" | "todo" | "bad"; title: string; sub?: string; children?: React.ReactNode }) {
  const c = dot === "done" ? "bg-low" : dot === "now" ? "bg-info" : dot === "bad" ? "bg-high" : "bg-line";
  return (
    <li className="relative pb-3 pl-6 last:pb-0">
      <span className={`absolute left-[3px] top-1.5 size-2.5 rounded-full ${c}`} aria-hidden />
      <span className="absolute bottom-0 left-[7px] top-4 w-px bg-line last:hidden" aria-hidden />
      <p className={`line-clamp-2 text-[13.5px] ${dot === "todo" ? "text-muted" : "text-ink"}`} title={[title, sub].filter(Boolean).join(" · ")}><span className="font-semibold">{title}</span>{sub ? <span className="text-ink-2"> · {sub}</span> : null}</p>
      {children && <div className="mt-1 flex flex-wrap gap-1.5">{children}</div>}
    </li>
  );
}

function One({ s, url }: { s: ShipLite; url: string }) {
  const [all, setAll] = useState(false);
  const st = shipState(s);
  const done = s.status === "delivered";
  const ofd = done || /out_for_delivery/.test(s.status) || Boolean(s.notices?.outForDelivery);
  const cps = (s.checkpoints ?? []).filter((c) => !/delivered/i.test(c.status ?? ""));
  const shown = all ? cps : cps.slice(-3);
  return (
    <div className={`rounded-xl border px-4 py-3 ${st.state === "attention" ? "border-high/40 bg-high-bg/40" : "border-line/80"}`}>
      <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${st.state === "attention" ? "bg-high text-surface" : st.state === "done" ? "bg-low text-surface" : "bg-info text-surface"}`}>{st.state === "done" ? "Delivered" : st.state === "attention" ? "Needs attention" : "On its way"}</span>
        <span className="num text-[13.5px] font-semibold text-ink">{s.tracking}</span>
        <span className="text-[12.5px] text-ink-2">{s.carrier}{s.invoice ? ` · invoice ${s.invoice}` : ""}</span>
        <a href={`${url}/shipments/${s.id}`} target="_blank" rel="noreferrer" className="ml-auto text-[12.5px] font-semibold text-brand hover:underline">Open in SureShip</a>
      </div>
      {st.state === "attention" && <p className="mb-2 text-[13px] font-semibold text-high">{st.why}</p>}
      <ol>
        <Row dot="done" title="Booked" sub={s.shippedOn ? day(s.shippedOn) : undefined}><Told at={s.notices?.booked} what="Booked" /></Row>
        {cps.length > 3 && !all && <li className="pb-2 pl-6"><button type="button" onClick={() => setAll(true)} className="text-[12.5px] font-semibold text-brand hover:underline">Show all {cps.length} courier updates</button></li>}
        {shown.map((c, n) => <Row key={n} dot={!done && n === shown.length - 1 && !ofd ? "now" : "done"} title={cpText(c.text || c.status || "Update")} sub={[c.place, c.at ? shipWhen(c.at) : ""].filter(Boolean).join(" · ") || undefined} />)}
        <Row dot={ofd ? (done ? "done" : "now") : "todo"} title="Out for delivery">{ofd && <Told at={s.notices?.outForDelivery} what="Out-for-delivery" />}</Row>
        <Row dot={done ? "done" : "todo"} title="Delivered" sub={done && s.deliveredAt ? shipWhen(s.deliveredAt) : undefined}>
          {done && (s.notices?.delivered
            ? <span className="inline-flex items-center gap-1 rounded-full bg-low-bg px-2 py-0.5 text-[12px] font-semibold text-low" title="SureShip's delivered message counts as our thank you">✓ Thank-you (delivered) message · auto · {shipWhen(s.notices.delivered)}</span>
            : thankYouMissing(s) ? <span className="inline-flex items-center rounded-full bg-medium-bg px-2 py-0.5 text-[12px] font-semibold text-ink-2">Thank-you message not sent — check in SureShip</span> : null)}
        </Row>
        {s.receipt && <Row dot="done" title={`Received by ${s.receipt.by || "the customer"}`} sub={[s.receipt.relation, s.receipt.condition ? `condition ${s.receipt.condition}` : "", `confirmed ${s.receipt.via === "staff" ? "by our staff" : s.receipt.via ? `by ${s.receipt.via}` : ""}`, shipWhen(s.receipt.at)].filter(Boolean).join(" · ")} />}
      </ol>
    </div>
  );
}

export function SureshipTimeline({ ships, url }: { ships: ShipLite[]; url: string }) {
  return <div className="space-y-2.5">{ships.map((s) => <One key={s.id} s={s} url={url} />)}</div>;
}

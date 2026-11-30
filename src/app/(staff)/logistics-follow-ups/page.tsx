"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/AppShell";
import { OrdersView } from "@/components/logistics/OrdersView";
import { WaitingForPo } from "@/components/logistics/WaitingForPo";
import { FollowUpBoard } from "@/components/FollowUps";
import { useSession } from "@/lib/session";
import { boardsFor, canConvertInvoices } from "@/lib/roles";

// Inventory → Logistics Follow-ups (owner, 30 Nov). Tabs: Orders (every PO / PI and how far it got: New PO → Packing →
// Shipping → Delivered, SureShip doing the shipping part), Waiting for PO (quotations with no order yet), and Training
// logistics (Arti's board from Follow-ups: "bring that board here too, it's for different reasons so we make tabs").
type Tab = "orders" | "quotes" | "training";
const SUB: Record<Tab, string> = {
  orders: "Every order and how far it got: new PO → PI → packing → SureShip → delivered.",
  quotes: "Quotations still waiting for the customer's PO.",
  training: "Trainings' certificates and AED deliveries: Sent to Logistics → Payment Received → Packages → Shipments → Received by Client.",
};

export default function LogisticsFollowUpsPage() {
  const { member } = useSession();
  const [tab, setTab] = useState<Tab>("orders");
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  useEffect(() => { const t = localStorage.getItem("logisticsTab"); if (t === "quotes" || t === "training") setTab(t); }, []);
  const pick = (t: Tab) => { setTab(t); localStorage.setItem("logisticsTab", t); };
  const canPo = member ? canConvertInvoices(member) || /^arti\b/i.test(member.name.trim()) : false;
  const hasBoard = member ? boardsFor(member).includes("logistics") : false;
  if (member && !canPo && !hasBoard) return <><PageHeader title="Logistics Follow-ups" sub={SUB.orders} /><p className="card p-6 text-[14px] text-muted">This page is for the people who handle orders and shipping.</p></>;
  const tabsFor: Tab[] = [...(canPo ? (["orders", "quotes"] as Tab[]) : []), ...(hasBoard ? (["training"] as Tab[]) : [])];
  const shown: Tab = tabsFor.includes(tab) ? tab : tabsFor[0];
  const LABEL: Record<Tab, string> = { orders: "Orders", quotes: "Waiting for PO", training: "Training logistics" };
  const tabBar = tabsFor.length > 1 ? (
    <div className="inline-flex shrink-0 rounded-full bg-surface p-1 shadow-card" role="tablist" aria-label="Logistics">
      {tabsFor.map((t) => (
        <button key={t} type="button" role="tab" aria-selected={shown === t} onClick={() => pick(t)} className={`h-8 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold ${shown === t ? "bg-brand-soft text-brand" : "text-muted hover:text-ink"}`}>{LABEL[t]}</button>
      ))}
    </div>
  ) : undefined;
  return (
    <>
      <PageHeader title="Logistics Follow-ups" sub={SUB[shown]} />
      {shown === "orders" && <OrdersView key={openOrder ?? "orders"} tabs={tabBar} openFirst={openOrder} />}
      {shown === "quotes" && <WaitingForPo tabs={tabBar} onStarted={(id) => { setOpenOrder(id); pick("orders"); }} />}
      {shown === "training" && <>{tabBar && <div className="mb-4">{tabBar}</div>}<FollowUpBoard only="logistics" /></>}
    </>
  );
}

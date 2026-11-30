"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/AppShell";
import { LogisticsFollowUps } from "@/components/LogisticsFollowUps";
import { FollowUpBoard } from "@/components/FollowUps";
import { useSession } from "@/lib/session";
import { boardsFor, canConvertInvoices } from "@/lib/roles";

// Inventory → Logistics Follow-ups (owner, 30 Nov): POs from po@thinkhealth.in → items and stock → quotation / PI → shipped.
// Second tab: Arti's Logistics board from Follow-ups ("bring that board here too, it's for different reasons so we make tabs").
const SUB = "POs from po@thinkhealth.in → quotation and PI → packed and handed to SureShip.";
type Tab = "po" | "training";

export default function LogisticsFollowUpsPage() {
  const { member } = useSession();
  const [tab, setTab] = useState<Tab>("po");
  useEffect(() => { if (localStorage.getItem("logisticsTab") === "training") setTab("training"); }, []);
  const pick = (t: Tab) => { setTab(t); localStorage.setItem("logisticsTab", t); };
  const canPo = member ? canConvertInvoices(member) || /^arti\b/i.test(member.name.trim()) : false;
  const hasBoard = member ? boardsFor(member).includes("logistics") : false;
  if (member && !canPo && !hasBoard) return <><PageHeader title="Logistics Follow-ups" sub={SUB} /><p className="card p-6 text-[14px] text-muted">This page is for the people who handle orders and shipping.</p></>;
  const shown: Tab = !canPo ? "training" : !hasBoard ? "po" : tab;
  const tabBar = (
          <div className="inline-flex shrink-0 rounded-full bg-surface p-1 shadow-card" role="tablist" aria-label="Logistics">
            {([["po", "PO orders"], ["training", "Training logistics"]] as const).map(([t, label]) => (
              <button key={t} type="button" role="tab" aria-selected={shown === t} onClick={() => pick(t)} className={`h-9 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold ${shown === t ? "bg-brand-soft text-brand" : "text-muted hover:text-ink"}`}>{label}</button>
            ))}
          </div>
  );
  return (
    <>
      <PageHeader title="Logistics Follow-ups" sub={shown === "po" ? SUB : "Trainings' certificates and AED deliveries: Sent to Logistics → Payment Received → Packages → Shipments → Received by Client."} />
      {shown === "training" && canPo && hasBoard && <div className="mb-4">{tabBar}</div>}
      {shown === "po" ? <LogisticsFollowUps tabs={canPo && hasBoard ? tabBar : undefined} /> : <FollowUpBoard only="logistics" />}
    </>
  );
}

"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/AppShell";
import { FollowUpBoard } from "@/components/FollowUps";
import { hasFollowUps, onlyLogistics } from "@/lib/roles";
import { useSession } from "@/lib/session";

function Inner({ logistics }: { logistics: boolean }) {
  const sp = useSearchParams();
  // Only the logistics board: it's on Logistics Follow-ups now (a card link opens there too).
  useEffect(() => { if (logistics) window.location.replace(`/logistics-follow-ups${sp.get("open") ? `?open=${encodeURIComponent(sp.get("open")!)}` : ""}`); }, [logistics, sp]);
  if (logistics) return null;
  return <FollowUpBoard key={sp.toString()} initialQuery={sp.get("q") ?? ""} initialOpen={sp.get("open")} />;
}

export default function FollowUpPage() {
  const { member } = useSession();
  // Links from the Overview and the ticker can still land here.
  if (member && !hasFollowUps(member)) return <PageHeader title="Follow-ups" sub="Follow-ups aren't on your account yet." />;
  return (
    <Suspense>
      <Inner logistics={Boolean(member && onlyLogistics(member))} />
    </Suspense>
  );
}

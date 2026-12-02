"use client";

import { PageHeader } from "@/components/AppShell";
import { TotalSupply } from "@/components/TotalSupply";
import { useSession } from "@/lib/session";
import { canSee } from "@/lib/roles";

// Total Supply quotations (owner, 2 Dec): the record of every one made. components/TotalSupply.tsx.
export default function TotalSupplyPage() {
  const { member } = useSession();
  if (member && !canSee(member, "quotations")) return <PageHeader title="Total Supply" sub="Total Supply quotations aren't on your account." />;
  return (
    <>
      <PageHeader title="Total Supply" sub="Every Total Supply quotation made: same items as our quote, each price up 1–15%." />
      <TotalSupply />
    </>
  );
}

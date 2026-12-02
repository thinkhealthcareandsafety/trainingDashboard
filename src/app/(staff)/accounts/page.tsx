"use client";

import { PageHeader } from "@/components/AppShell";
import { Accounts } from "@/components/Accounts";
import { useSession } from "@/lib/session";
import { canConvertInvoices } from "@/lib/roles";

// Accounts → Overdue invoices (owner, 2 Dec). components/Accounts.tsx; same people as the Invoice Converter.
export default function AccountsPage() {
  const { member } = useSession();
  if (member && !canConvertInvoices(member)) return <PageHeader title="Overdue invoices" sub="Accounts isn't on your account." />;
  return (
    <>
      <PageHeader compact title="Overdue invoices" />
      <Accounts />
    </>
  );
}

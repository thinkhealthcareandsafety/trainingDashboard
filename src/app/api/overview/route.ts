import { signedInMember, unauthorized } from "@/lib/auth";
import { readChanged } from "@/lib/cachedRead";
import { syncWindowStart, ymd } from "@/lib/dates";
import { type SalesDayRow, daySums, onlySelf } from "@/lib/overviewMath";
import { canSee, overviewSelf } from "@/lib/roles";

export const dynamic = "force-dynamic";

/*
 * The new Overview's numbers (owner, 16 Nov): quotations sent and invoiced, in value, one sum per day for the company
 * and for Sumit, Ashish and Pranjal (by the Zoho salesperson), since the start of last financial year. From the Sales
 * copy (salesDocs), which holds every quotation and invoice, training included. Sent = every quotation that isn't a
 * draft; invoiced = every invoice that isn't a draft or void. A quotation counts on its date, an invoice on its date.
 */
export async function GET(request: Request) {
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  // The owner's sheet (18 Nov): the Overview column; "1 / Self" = only their own figures.
  if (!canSee(me, "overview")) return Response.json({ error: "The Overview isn't on your account" }, { status: 403 });
  const self = overviewSelf(me);
  try {
    const since = ymd(syncWindowStart(new Date()));
    // This server's copy of the sales documents, read again only where they changed (3 Dec: was 560 KB a visit).
    const { salesVersion } = await import("@/lib/salesSync");
    const rows = (await readChanged<SalesDayRow & { _id: string }>("salesDocs", await salesVersion())).filter((r) => r.kind === "estimates" || r.kind === "invoices");
    const all = daySums(rows, since);
    const today = ymd(new Date(Date.now() + 5.5 * 3600_000));
    return Response.json({ days: self ? onlySelf(all, self, today) : all, since, ...(self ? { self } : {}) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Couldn't read the figures" }, { status: 502 });
  }
}

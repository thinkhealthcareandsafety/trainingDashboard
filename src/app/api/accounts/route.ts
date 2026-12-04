import { ROUTE_PIECES, isWarmCall, warmUp } from "@/lib/warm";
import { signedInMember, unauthorized } from "@/lib/auth";
import { canConvertInvoices } from "@/lib/roles";
import { accountsBoard, addNote, markInvoice, setFinance, setInvoiceFinance } from "@/lib/accounts";

export const dynamic = "force-dynamic";

/*
 * Accounts → Overdue invoices (owner, 2 Dec). Same people as the Invoice Converter.
 *  GET                                       — { customers: [...] } (lib/accounts.ts)
 *  POST { invoiceId, marks: { delivered?, doneOn?, submitted?, emailed?, epd? } } — marks an invoice ("" clears a date)
 *  POST { invoiceId, note }                                                      — adds a note (who and when kept) → { notes }
 *  POST { invoiceId, finance: { name, phone, email } }                           — this invoice's finance person (blank: its PI's)
 *  POST { customerId, finance: { name, phone, email } }                          — the customer's finance person
 */
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
const ID = /^\d{6,25}$/;

export async function GET(request: Request) {
  if (isWarmCall(request)) return Response.json(await warmUp(ROUTE_PIECES["accounts"])); // keep-warm (warm.ts): before sign-in
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  if (!canConvertInvoices(me)) return json({ error: "Not for your account" }, 403);
  try {
    return json(await accountsBoard());
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't read the invoices" }, 502);
  }
}

export async function POST(request: Request) {
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  if (!canConvertInvoices(me)) return json({ error: "Not for your account" }, 403);
  const b = (await request.json().catch(() => null)) as { invoiceId?: unknown; marks?: unknown; note?: unknown; customerId?: unknown; finance?: unknown } | null;
  try {
    if (typeof b?.invoiceId === "string") {
      if (!ID.test(b.invoiceId)) return json({ error: "Unknown invoice" }, 400);
      if (b.note !== undefined) return json({ ok: true, notes: await addNote(b.invoiceId, b.note, me.name) });
      if (b.finance !== undefined) return json({ ok: true, ...(await setInvoiceFinance(b.invoiceId, b.finance, me.name)) });
      return json({ ok: true, marks: await markInvoice(b.invoiceId, b.marks, me.name) });
    }
    if (typeof b?.customerId === "string") {
      if (!b.customerId.trim() || b.customerId.length > 200) return json({ error: "Unknown customer" }, 400);
      return json({ ok: true, ...(await setFinance(b.customerId, b.finance, me.name)) });
    }
    return json({ error: "Nothing to change" }, 400);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Couldn't save that";
    return json({ error: msg }, /isn't in our copy|Pick a date|yes or no|doesn't look right|Nothing to change|note|Type the/i.test(msg) ? 400 : 502);
  }
}

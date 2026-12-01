import { readAll } from "./cachedRead";
import { nameKey } from "./analytics/build";
import { GSTIN_RE, fromGstin } from "./gstin";
import { CUSTOMER_FIELDS, INDIA_STATES, type NewCustomer, createCustomer } from "./quotations";
import type { ZohoLead } from "./types";

/** A new customer in Zoho Books, checked as Zoho needs it (Quotations' "+ New customer", and Logistics Follow-ups'). */
export type MadeCustomer = { ok: true; customer: { id: string; name: string } } | { ok: false; status: number; error: string; existing?: string };

export async function makeCustomer(n: Partial<NewCustomer>): Promise<MadeCustomer> {
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const kind = n.kind === "individual" ? "individual" : "business";
  const firstName = s(n.firstName, 100), lastName = s(n.lastName, 100), email = s(n.email, 200).toLowerCase(), gstin = s(n.gstin, 15).toUpperCase();
  // A person's display name is their own unless one is typed; a business's is its company name (Zoho: Display Name*).
  const company = s(n.company, 200), displayName = s(n.displayName, 200) || (kind === "individual" ? `${firstName} ${lastName}`.trim() : company);
  // With a GSTIN its first two digits are the state (and decide the GST), whatever was picked.
  const state = INDIA_STATES.find(([code]) => code === (gstin ? fromGstin(gstin).state : n.state));
  // Zoho's mandatory Type (default New Customer) and Sector, and the Last Name its CRM sync needs (#151).
  const type = (CUSTOMER_FIELDS.type.options as readonly string[]).includes(n.type ?? "") ? n.type! : "New Customer";
  const sector = (CUSTOMER_FIELDS.sector.options as readonly string[]).find((x) => x === n.sector);
  const salutation = ["Mr.", "Mrs.", "Ms.", "Miss", "Dr."].includes(n.salutation ?? "") ? n.salutation : undefined;
  if (kind === "business" && company.length < 2) return { ok: false, status: 400, error: "Type the company's name" };
  if (!firstName) return { ok: false, status: 400, error: "Type the contact person's name" };
  if (!lastName) return { ok: false, status: 400, error: "Type the contact's last name (Zoho needs it to sync with CRM)" };
  if (displayName.length < 2) return { ok: false, status: 400, error: "Type the display name" };
  if (!sector) return { ok: false, status: 400, error: "Pick the sector" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, status: 400, error: "That email doesn't look right" };
  if (gstin && !GSTIN_RE.test(gstin)) return { ok: false, status: 400, error: "That GSTIN doesn't look right (15 characters)" };
  if (!state) return { ok: false, status: 400, error: gstin ? "That GSTIN's state code (its first two digits) isn't a state" : "Pick the state (it decides the GST)" };
  const zip = s(n.zip, 6);
  if (zip && !/^\d{6}$/.test(zip)) return { ok: false, status: 400, error: "The PIN code has 6 digits" };
  try {
    const { docs } = await readAll<ZohoLead>("zohoCustomers");
    const same = docs.find((c) => nameKey(c.name) === nameKey(displayName));
    if (same) return { ok: false, status: 409, error: `${same.name} is already in Zoho Books — pick it from the list`, existing: same.contactId };
    const made = await createCustomer({
      kind, company, displayName, salutation, firstName, lastName, email, phone: s(n.phone, 30), workPhone: s(n.workPhone, 30),
      state: state[0], stateName: state[1], street: s(n.street, 200), city: s(n.city, 100), zip, gstin: gstin || undefined, type, sector,
    });
    return { ok: true, customer: made };
  } catch (e) {
    return { ok: false, status: 502, error: e instanceof Error ? e.message : "Couldn't create the customer" };
  }
}

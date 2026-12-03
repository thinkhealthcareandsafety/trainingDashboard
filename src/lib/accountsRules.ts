/*
 * Accounts → Overdue invoices (owner, 2 Dec): a column per customer with overdue invoices, newest first; on each invoice
 * the amount billed and overdue, delivered / completed (and when; SureShip's delivery date when it has one), submitted,
 * emailed, the expected payment date (EPD); on each customer their finance person. Pure and client-safe.
 */

export type Finance = { name: string; phone: string; email: string };
/** A finance person as used for a customer (owner, 2 Dec: there can be several; the one used last is the default). */
export type FinanceUse = Finance & { at: string; by: string; contactPersonId?: string };
export type Note = { text: string; by: string; at: string };
export type SortKey = "newest" | "due" | "late";
/** What we mark on an invoice here (kept in MongoDB `accountsInvoices`, never in Zoho). */
export type Marks = { delivered?: boolean; doneOn?: string; submitted?: boolean; emailed?: boolean; epd?: string };

export type AccInvoice = {
  id: string; number: string; date: string; due: string; total: number; balance: number;
  /** "service": every line is a training / service item, so it's "completed", not "delivered". */
  kind: "goods" | "service";
  delivered: boolean; doneOn?: string;
  /** The date came from SureShip (its delivery), not typed here. */
  fromSureship?: boolean;
  submitted: boolean; emailed: boolean; epd?: string;
  /** Notes on chasing it (owner, 2 Dec), oldest first: what was said, who wrote it, when. */
  notes?: Note[];
  /** Its finance person (owner, 3 Dec): typed on this invoice here ("here"), else its PI's 3 Finance fields ("pi"). */
  finance?: Finance; financeFrom?: "here" | "pi";
};
export type AccCustomer = { id: string; name: string; billed: number; owed: number; latest: string; finance?: Finance; /** Finance people used before, newest first. */ earlier?: Finance[]; invoices: AccInvoice[] };

type Row = { status?: unknown; due_date?: unknown; balance?: unknown };
/** Overdue: Zoho says so, or partly paid with the due date gone and something still owed. */
export function isOverdue(r: Row, today: string): boolean {
  const s = String(r.status ?? ""), due = String(r.due_date ?? "").slice(0, 10), owed = Number(r.balance) || 0;
  if (s === "overdue") return owed > 0;
  return s === "partially_paid" && owed > 0 && Boolean(due) && due < today;
}

/** Customers with their invoices: the customer whose latest invoice is newest comes first; inside, newest invoice first. */
export function groupByCustomer(list: (AccInvoice & { customerId: string; customerName: string })[], finance: Map<string, Finance[]>): AccCustomer[] {
  const by = new Map<string, AccCustomer>();
  for (const { customerId, customerName, ...i } of list) {
    const c = by.get(customerId) ?? { id: customerId, name: customerName, billed: 0, owed: 0, latest: "", invoices: [], ...financeOf(finance.get(customerId)) };
    c.invoices.push(i);
    c.billed += i.total;
    c.owed += i.balance;
    if (i.date > c.latest) c.latest = i.date;
    by.set(customerId, c);
  }
  const out = [...by.values()];
  for (const c of out) c.invoices.sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  return out.sort((a, b) => b.latest.localeCompare(a.latest) || a.name.localeCompare(b.name));
}

/**
 * The customers in the order picked (owner, 2 Dec: "let me switch"): newest invoice first (as grouped), the most owed
 * first, or the one with the oldest due date first.
 */
export function sortCustomers(list: AccCustomer[], by: SortKey): AccCustomer[] {
  if (by === "newest") return list;
  const oldestDue = (c: AccCustomer) => c.invoices.reduce((m, i) => (i.due && (!m || i.due < m) ? i.due : m), "");
  return [...list].sort((a, b) => (by === "due" ? b.owed - a.owed : (oldestDue(a) || "9999").localeCompare(oldestDue(b) || "9999")) || a.name.localeCompare(b.name));
}

/** A note typed in: 1–1000 characters once trimmed. */
export function cleanNote(raw: unknown): string | { error: string } {
  const t = String(raw ?? "").trim();
  if (!t) return { error: "Type a note" };
  if (t.length > 1000) return { error: "That note is too long (1000 characters at most)" };
  return t;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** The marks sent from the page, checked: true / false, or a date (YYYY-MM-DD; "" clears it). Unknown keys are dropped. */
export function cleanMarks(raw: unknown): { set: Marks; clear: (keyof Marks)[] } | { error: string } {
  const b = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const set: Marks = {}, clear: (keyof Marks)[] = [];
  for (const k of ["delivered", "submitted", "emailed"] as const) if (k in b) { if (typeof b[k] !== "boolean") return { error: `${k} is yes or no` }; set[k] = b[k]; }
  for (const k of ["doneOn", "epd"] as const) {
    if (!(k in b)) continue;
    const v = String(b[k] ?? "").trim();
    if (!v) clear.push(k);
    else if (!DATE.test(v) || Number.isNaN(Date.parse(v))) return { error: "Pick a date" };
    else set[k] = v;
  }
  if (!Object.keys(set).length && !clear.length) return { error: "Nothing to change" };
  return { set, clear };
}

const financeOf = (list?: Finance[]) => (list?.length ? { finance: list[0], ...(list.length > 1 ? { earlier: list.slice(1) } : {}) } : {});

/** The same person: same email, else (no email on either) same phone digits. */
export function samePerson(a: Finance, b: Finance): boolean {
  if (a.email && b.email) return a.email.toLowerCase() === b.email.toLowerCase();
  const d = (x: string) => x.replace(/\D/g, "").slice(-10);
  return Boolean(a.phone && b.phone && d(a.phone) === d(b.phone));
}

/**
 * `f` is already the customer's current finance person, unchanged, and already a contact in Zoho: nothing to send to Zoho
 * (every PI save records the finance person; only a new or changed one costs a Zoho call).
 */
export function sameAsCurrent(list: FinanceUse[], f: Finance): boolean {
  const c = list[0];
  return Boolean(c?.contactPersonId) && c.name === f.name && c.phone === f.phone && c.email.toLowerCase() === f.email.toLowerCase();
}
/** Zoho can only find a contact again by email or number: a name alone stays on our side (else every save adds another). */
export const zohoCanKeep = (f: Finance) => Boolean(f.email.trim() || f.phone.trim());

/** A PI's finance person from its 3 Finance fields (our copy of Zoho's list row); null when none is filled. */
export function piFinanceOf(row: Record<string, unknown> | null | undefined): Finance | null {
  const s = (k: string) => String(row?.[k] ?? "").trim();
  const f = { name: s("cf_finance_person_s_name"), phone: s("cf_finance_person_s_number"), email: s("cf_finance_person_s_email").toLowerCase() };
  return f.name || f.phone || f.email ? f : null;
}

/** A Zoho contact person who handles payments: "finance" in their Designation or Department (owner, 3 Dec). */
export const isFinanceContact = (p: { designation?: string; department?: string }) => /financ/i.test(`${p.designation ?? ""} ${p.department ?? ""}`);

/** The finance dropdown: the customer's Finance contacts in Zoho, and the one picked at first. */
export type FinanceChoices = { choices: Finance[]; pick: Finance | null };

/**
 * The choices are the customer's Finance contacts in Zoho (owner, 3 Dec: "fetch directly from the customer"); when Zoho
 * can't be read (`zoho` null), the ones we used before. Picked at first: the only one, else the one used last for this
 * customer when it's among them, else none (they choose).
 */
export function financeChoicesFrom(zoho: Finance[] | null, ours: Finance[]): FinanceChoices {
  const choices: Finance[] = [];
  for (const f of zoho ?? ours) if ((f.name || f.email || f.phone) && !choices.some((c) => samePerson(c, f))) choices.push(f);
  const last = ours[0];
  const pick = choices.length === 1 ? choices[0] : (last && choices.find((c) => samePerson(c, last))) || null;
  return { choices, pick };
}

/** What making a PI answers when no finance person is known: the box shows `known` and the customer's Zoho contacts. */
export type NeedFinance = { needFinance: true; customer: string; known: Finance | null; contacts: { name: string; phone: string; email: string; designation: string }[]; error?: string };

/** `f` becomes the customer's current finance person: first in the list; the same person moves up, never twice; 10 kept. */
export function useFinance(list: FinanceUse[], f: Finance, by: string, at: string, contactPersonId?: string): FinanceUse[] {
  const had = list.find((x) => samePerson(x, f));
  const id = contactPersonId ?? had?.contactPersonId;
  return [{ ...f, at, by, ...(id ? { contactPersonId: id } : {}) }, ...list.filter((x) => x !== had)].slice(0, 10);
}

/** A stored finance doc as its list: the old one-person shape ({ name, phone, email }) reads as a list of one. */
export function financeList(doc: { list?: FinanceUse[]; name?: string; phone?: string; email?: string; at?: string; by?: string } | null | undefined): FinanceUse[] {
  if (!doc) return [];
  if (Array.isArray(doc.list)) return doc.list;
  return doc.name || doc.phone || doc.email ? [{ name: doc.name ?? "", phone: doc.phone ?? "", email: doc.email ?? "", at: doc.at ?? "", by: doc.by ?? "" }] : [];
}

/** A finance person for a PI: Zoho needs all three (name, number, email), each looking right. */
export function piFinance(raw: unknown): Finance | { error: string } {
  const f = cleanFinance(raw);
  if (!f) return { error: "Type the finance person's name, number and email" };
  if ("error" in f) return f;
  if (!f.name) return { error: "Type the finance person's name" };
  if (!f.phone) return { error: "Type the finance person's number" };
  if (!f.email) return { error: "Type the finance person's email" };
  return f;
}

/** The finance person typed in: a name, and a phone or email that look right (blank is fine). All blank = removed. */
export function cleanFinance(raw: unknown): Finance | null | { error: string } {
  const b = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const name = String(b.name ?? "").trim().slice(0, 120), phone = String(b.phone ?? "").trim().slice(0, 30), email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  if (!name && !phone && !email) return null;
  if (phone && !/^\+?[\d\s()-]{6,20}$/.test(phone)) return { error: "That contact number doesn't look right" };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email doesn't look right" };
  return { name, phone, email };
}

/*
 * The dashboard on top of Overdue invoices (owner, 3 Dec: "a proper UI nice looking dashboard"): totals, how late the
 * money is (age pieces that filter), and what's expected to come in this week.
 */
export const AGE_BUCKETS = [
  { key: "0-30", label: "0–30 days", from: 0, to: 30 },
  { key: "31-60", label: "31–60 days", from: 31, to: 60 },
  { key: "61-90", label: "61–90 days", from: 61, to: 90 },
  { key: "90+", label: "Over 90 days", from: 91, to: Infinity },
] as const;
export type AgeKey = (typeof AGE_BUCKETS)[number]["key"];

/** Whole days past the due date (0 when not yet due or no due date); `today` is YYYY-MM-DD (India). */
export function daysLate(due: string, today: string): number {
  if (!due) return 0;
  const d = Math.round((Date.parse(today) - Date.parse(due.slice(0, 10))) / 86_400_000);
  return Number.isFinite(d) ? Math.max(0, d) : 0;
}
export const bucketOf = (days: number): AgeKey => (AGE_BUCKETS.find((b) => days >= b.from && days <= b.to) ?? AGE_BUCKETS[0]).key;

const plusDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
/** The expected payment date falls in the next 7 days, today included. */
export const expectedThisWeek = (i: Pick<AccInvoice, "epd">, today: string) => Boolean(i.epd && i.epd >= today && i.epd <= plusDays(today, 7));

export type OverdueSummary = { owed: number; invoices: number; customers: number; oldestDays: number; buckets: { key: AgeKey; owed: number; count: number }[]; week: { owed: number; count: number } };
export function overdueSummary(customers: AccCustomer[], today: string): OverdueSummary {
  const buckets = AGE_BUCKETS.map((b) => ({ key: b.key, owed: 0, count: 0 }));
  const s: OverdueSummary = { owed: 0, invoices: 0, customers: 0, oldestDays: 0, buckets, week: { owed: 0, count: 0 } };
  for (const c of customers) {
    if (c.invoices.length) s.customers++;
    for (const i of c.invoices) {
      const late = daysLate(i.due, today), b = buckets.find((x) => x.key === bucketOf(late))!;
      s.owed += i.balance; s.invoices++; b.owed += i.balance; b.count++;
      if (late > s.oldestDays) s.oldestDays = late;
      if (expectedThisWeek(i, today)) { s.week.owed += i.balance; s.week.count++; }
    }
  }
  return s;
}

/** Only the invoices in that age piece and / or expected this week; each customer's `owed` added up again, empty ones dropped. */
export function filterCustomers(customers: AccCustomer[], f: { bucket?: AgeKey | null; week?: boolean; today: string }): AccCustomer[] {
  if (!f.bucket && !f.week) return customers;
  return customers.flatMap((c) => {
    const invoices = c.invoices.filter((i) => (!f.bucket || bucketOf(daysLate(i.due, f.today)) === f.bucket) && (!f.week || expectedThisWeek(i, f.today)));
    return invoices.length ? [{ ...c, invoices, owed: invoices.reduce((n, i) => n + i.balance, 0) }] : [];
  });
}

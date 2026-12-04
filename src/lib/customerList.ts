import { nameKey } from "./analytics/build";

/*
 * The Quotations customer list (4 Dec, Vercel CPU over the free 4 h a month: /api/quotations was ~200 ms of CPU a call,
 * mostly re-sorting every customer and re-working each one's search keys on every open, search keystroke and live
 * refresh). The sorted list is kept per server and built again only when the customers, their last quotes / invoices or
 * what was deleted in Zoho change; a call then just filters it. Same rows, same order as before.
 */

export type Last = { id?: string; date: string; number: string; amount: number; status: string };
export type History = { quote?: Last; invoice?: string };
export type ListCustomer = { contactId: string; name: string; email?: string; mobile?: string; phone?: string; sector?: string; type?: string };
export type Row<C extends ListCustomer = ListCustomer> = { c: C; quote: Last | undefined; invoice: string | null };
type Entry<C extends ListCustomer> = Row<C> & { key: string; email: string; digits: string; latest: string };

export const lastQuote = (h: History | undefined, mine: Last | undefined) => (mine && (!h?.quote || mine.date >= h.quote.date) ? mine : h?.quote);

const has = (v: unknown) => (v ? 0 : 1); // the ones without go last
type Cmp = (a: Entry<ListCustomer>, b: Entry<ListCustomer>) => number;
// Default: customers quoted or billed most recently first (the ones you're working with), then A–Z. Quick sorts
// (owner, 30 Oct): by name, by last quotation (newest / oldest / biggest), by last bought, never quoted first.
const SORTS: Record<string, Cmp> = {
  recent: (a, b) => b.latest.localeCompare(a.latest),
  name: () => 0,
  name_desc: (a, b) => b.c.name.localeCompare(a.c.name),
  quote: (a, b) => has(a.quote) - has(b.quote) || (b.quote?.date ?? "").localeCompare(a.quote?.date ?? ""),
  quote_old: (a, b) => has(a.quote) - has(b.quote) || (a.quote?.date ?? "").localeCompare(b.quote?.date ?? ""),
  amount: (a, b) => has(a.quote) - has(b.quote) || (b.quote?.amount ?? 0) - (a.quote?.amount ?? 0),
  bought: (a, b) => has(a.invoice) - has(b.invoice) || (b.invoice ?? "").localeCompare(a.invoice ?? ""),
  never: (a, b) => has(!a.quote) - has(!b.quote) || b.latest.localeCompare(a.latest),
};

type Built<C extends ListCustomer> = { entries: Entry<C>[]; sorted: Map<string, Entry<C>[]>; sectors: string[]; types: string[] };
const G = globalThis as unknown as { __thCustomerList?: { inputs: unknown[]; built: Built<ListCustomer> } | null };

const mineKey = (mine: Map<string, Last>) => [...mine].map(([k, m]) => `${k}:${m.id}:${m.date}:${m.number}:${m.amount}:${m.status}`).join("|");

/**
 * The customers in list order with the counts for the filters. `keep` leaves out the ones Zoho deleted; `gone` is the
 * value it judges by (it changes when that does). Pass the same `all` / `history` objects while they haven't changed
 * (cachedRead / histories keep them), so the work is reused.
 */
export function customerList<C extends ListCustomer>(
  all: C[], history: Map<string, History>, mine: Map<string, Last>, gone: unknown, keep: (c: C) => boolean,
  q: { q?: string; sector?: string; type?: string; sort?: string },
): { rows: Row<C>[]; sectors: string[]; types: string[] } {
  const inputs = [all, history, gone, mineKey(mine)];
  const hit = G.__thCustomerList;
  let built = (hit && hit.inputs.every((v, i) => v === inputs[i]) ? hit.built : null) as Built<C> | null;
  if (!built) {
    built = build(all.filter(keep), history, mine);
    G.__thCustomerList = { inputs, built: built as unknown as Built<ListCustomer> };
  }
  const sortName = q.sort && SORTS[q.sort] ? q.sort : "recent";
  let sorted = built.sorted.get(sortName);
  if (!sorted) {
    const order = SORTS[sortName];
    sorted = [...built.entries].sort((a, b) => order(a, b) || a.c.name.localeCompare(b.c.name));
    built.sorted.set(sortName, sorted);
  }
  const text = nameKey(q.q ?? "");
  const words = (q.q ?? "").toLowerCase().trim();
  const sector = q.sector ?? "";
  const type = q.type ?? "";
  const digits = words.replace(/\D/g, "");
  const rows = !sector && !type && !words ? sorted : sorted.filter((e) => (!sector || e.c.sector === sector) && (!type || e.c.type === type)
    && (!words || e.key.includes(text) || e.email.includes(words) || (digits.length >= 4 && e.digits.includes(digits))));
  return { rows, sectors: built.sectors, types: built.types };
}

function build<C extends ListCustomer>(docs: C[], history: Map<string, History>, mine: Map<string, Last>): Built<C> {
  const entries = docs.map((c): Entry<C> => {
    const quote = lastQuote(history.get(c.contactId), mine.get(c.contactId));
    const invoice = history.get(c.contactId)?.invoice ?? null;
    const latest = [quote?.date ?? "", invoice ?? ""].sort().at(-1)!;
    return { c, quote, invoice, key: nameKey(c.name), email: (c.email ?? "").toLowerCase(), digits: (c.mobile ?? c.phone ?? "").replace(/\D/g, ""), latest };
  });
  const count = (k: "sector" | "type") => [...docs.reduce((m, c) => (c[k] ? m.set(c[k]!, (m.get(c[k]!) ?? 0) + 1) : m), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  return { entries, sorted: new Map(), sectors: count("sector"), types: count("type") };
}

/** Tests only. */
export const resetCustomerList = () => { G.__thCustomerList = null; };

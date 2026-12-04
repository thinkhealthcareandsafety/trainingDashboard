// Quotations' customer list kept sorted per server (4 Dec, Vercel CPU): same rows, same order as the old per-call sort.
import { test } from "node:test";
import assert from "node:assert/strict";
import { type History, type Last, type ListCustomer, customerList, lastQuote, resetCustomerList } from "@/lib/customerList";
import { nameKey } from "@/lib/analytics/build";

// Made-up customers.
const NAMES = ["Acme Labs", "Blue River School", "acme labs", "Citrus Foods", "Delta Works", "Echo Hotel", "Fern & Co", "Gamma Pvt", "Helix Care", "Iris Mall"];
const all: (ListCustomer & { createdAt: string })[] = Array.from({ length: 60 }, (_, i) => ({
  contactId: `c${i}`, name: `${NAMES[i % NAMES.length]} ${Math.floor(i / 10) || ""}`.trim(), email: i % 3 ? `info${i}@example.com` : undefined,
  mobile: i % 4 ? `98${String(10000000 + i * 7919).slice(0, 8)}` : undefined, sector: ["School", "Hotel", "", "Factory"][i % 4] || undefined,
  type: ["Corporate", "Government"][i % 2], createdAt: `2026-11-${String(1 + (i % 28)).padStart(2, "0")}`,
}));
const history = new Map<string, History>(all.filter((_, i) => i % 5).map((c, i) => [c.contactId, {
  quote: i % 2 ? { id: `q${i}`, date: `2026-10-${String(1 + (i % 28)).padStart(2, "0")}`, number: `QT-${i}`, amount: (i * 3731) % 90000, status: "sent" } : undefined,
  invoice: i % 3 ? `2026-09-${String(1 + (i % 27)).padStart(2, "0")}` : undefined,
}]));
const mine = new Map<string, Last>([["c7", { id: "q900", date: "2026-11-30", number: "QT-900", amount: 5000, status: "draft" }]]);
const keep = (c: { contactId: string }) => c.contactId !== "c13";

/** The list exactly as the route worked it out before. */
function oldList(q: { q?: string; sector?: string; type?: string; sort?: string }) {
  const docs = all.filter(keep);
  const text = nameKey(q.q ?? ""), words = (q.q ?? "").toLowerCase().trim(), digits = words.replace(/\D/g, "");
  const rows = docs.filter((c) => (!q.sector || c.sector === q.sector) && (!q.type || c.type === q.type)
    && (!words || nameKey(c.name).includes(text) || (c.email ?? "").toLowerCase().includes(words) || (digits.length >= 4 && (c.mobile ?? c.phone ?? "").replace(/\D/g, "").includes(digits))));
  type Row = { c: (typeof docs)[number]; quote: Last | undefined; invoice: string | null };
  const withLast: Row[] = rows.map((c) => ({ c, quote: lastQuote(history.get(c.contactId), mine.get(c.contactId)), invoice: history.get(c.contactId)?.invoice ?? null }));
  const latest = (x: Row) => [x.quote?.date ?? "", x.invoice ?? ""].sort().at(-1)!;
  const has = (v: unknown) => (v ? 0 : 1);
  const SORTS: Record<string, (a: Row, b: Row) => number> = {
    recent: (a, b) => latest(b).localeCompare(latest(a)), name: () => 0, name_desc: (a, b) => b.c.name.localeCompare(a.c.name),
    quote: (a, b) => has(a.quote) - has(b.quote) || (b.quote?.date ?? "").localeCompare(a.quote?.date ?? ""),
    quote_old: (a, b) => has(a.quote) - has(b.quote) || (a.quote?.date ?? "").localeCompare(b.quote?.date ?? ""),
    amount: (a, b) => has(a.quote) - has(b.quote) || (b.quote?.amount ?? 0) - (a.quote?.amount ?? 0),
    bought: (a, b) => has(a.invoice) - has(b.invoice) || (b.invoice ?? "").localeCompare(a.invoice ?? ""),
    never: (a, b) => has(!a.quote) - has(!b.quote) || latest(b).localeCompare(latest(a)),
  };
  const order = SORTS[q.sort ?? ""] ?? SORTS.recent;
  withLast.sort((a, b) => order(a, b) || a.c.name.localeCompare(b.c.name));
  const count = (k: "sector" | "type") => [...docs.reduce((m, c) => (c[k] ? m.set(c[k]!, (m.get(c[k]!) ?? 0) + 1) : m), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  return { rows: withLast, sectors: count("sector"), types: count("type") };
}

const ids = (r: { rows: { c: { contactId: string } }[] }) => r.rows.map((x) => x.c.contactId);

test("every sort, search and filter gives the same rows in the same order as before", () => {
  resetCustomerList();
  for (const sort of ["", "recent", "name", "name_desc", "quote", "quote_old", "amount", "bought", "never", "bogus"])
    for (const q of ["", "acme", "ACME labs", "example.com", "9810", "98", "--", "zzz"])
      for (const sector of ["", "School"])
        for (const type of ["", "Government"]) {
          const query = { q, sector, type, sort };
          const want = oldList(query), got = customerList(all, history, mine, "span", keep, query);
          assert.deepEqual(ids(got), ids(want), JSON.stringify(query));
          assert.deepEqual(got.rows.map((r) => [r.quote, r.invoice]), want.rows.map((r) => [r.quote, r.invoice]));
          assert.deepEqual([got.sectors, got.types], [want.sectors, want.types]);
        }
});

test("built once while nothing changes; a new quote sent from here or a changed copy builds it again", () => {
  resetCustomerList();
  const a = customerList(all, history, mine, "span", keep, {});
  assert.equal(customerList(all, history, new Map(mine), "span", keep, {}).rows, a.rows); // same content: kept
  const sent = new Map(mine).set("c1", { id: "q901", date: "2026-12-01", number: "QT-901", amount: 1, status: "sent" });
  const b = customerList(all, history, sent, "span", keep, {});
  assert.notEqual(b.rows, a.rows);
  assert.equal(b.rows[0].c.contactId, "c1"); // newest quote first
  const fewer = all.slice(1);
  assert.equal(customerList(fewer, history, sent, "span", keep, {}).rows.some((r) => r.c.contactId === "c0"), false);
  assert.equal(customerList(fewer, history, sent, "other span", (c) => c.contactId !== "c2", {}).rows.some((r) => r.c.contactId === "c2"), false);
});

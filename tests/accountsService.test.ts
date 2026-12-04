// Accounts: goods vs service from the Analytics copy's invoice lines (training items only = service). 4 Dec: worked out
// once per Analytics refresh and item list. Made-up data only.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "@/lib/db";
import { resetFakeDb } from "./fakes/db";
import { accountsBoard } from "@/lib/accounts";

type D = { _id: string } & Record<string, unknown>;
const put = async (name: string, _id: string, doc: Record<string, unknown>) => (await db()).collection<D>(name).replaceOne({ _id }, doc, { upsert: true });
const invoice = (id: string, n: string) => ({ kind: "invoices", id, row: { invoice_id: id, invoice_number: n, status: "overdue", balance: 500, total: 500, date: "2026-11-01", due_date: "2026-11-15", customer_id: "c1", customer_name: "Sample Co" } });

beforeEach(async () => {
  resetFakeDb();
  await put("kv", "zoho_items", { items: [{ id: "t1", name: "First Aid Course", identifier: "Training Services" }, { id: "g1", name: "Sample Kit", identifier: "Other" }] });
  await put("kv", "za_state", { refreshedAt: "2026-12-02T05:00:00.000Z" });
  await put("salesDocs", "invoices:i1", invoice("i1", "INV-1"));
  await put("salesDocs", "invoices:i2", invoice("i2", "INV-2"));
  await put("salesDocs", "invoices:i3", invoice("i3", "INV-3"));
  await put("za_tables", "invoiceItems", { rows: [
    { "Invoice ID": "i1", "Product ID": "t1" },
    { "Invoice ID": "i2", "Product ID": "t1" }, { "Invoice ID": "i2", "Product ID": "g1" },
  ] });
});

test("an invoice of training items only is a service; one with goods, or with no lines in the copy, is goods", async () => {
  const { customers } = await accountsBoard();
  const kinds = Object.fromEntries(customers.flatMap((c) => c.invoices).map((i) => [i.number, i.kind]));
  assert.deepEqual(kinds, { "INV-1": "service", "INV-2": "goods", "INV-3": "goods" });
});

// The Sales board's data (salesSync.ts salesData): training-only documents stay on the Training board, taken from the
// Training board's copy as the server keeps it (4 Dec), and a new sync's change shows up. Made-up data only.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "@/lib/db";
import { resetFakeDb } from "./fakes/db";
import { salesData } from "@/lib/salesSync";

type D = { _id: string } & Record<string, unknown>;
const c = async (name: string) => (await db()).collection<D>(name);
const put = async (name: string, _id: string, doc: Record<string, unknown>) => (await c(name)).replaceOne({ _id }, doc, { upsert: true });

const estimate = (id: string, n: string) => ({ kind: "estimates", id, lmt: "2026-12-01T10:00:00.000Z", date: "2026-12-01", row: { estimate_id: id, estimate_number: n, date: "2026-12-01", status: "sent", customer_id: "c1", customer_name: "Sample Co", total: 1000 } });
const zohoDoc = (id: string, items: { item_id: string; name: string }[]) => ({ kind: "estimates", id, training: true, doc: { line_items: items } });

beforeEach(async () => {
  resetFakeDb();
  await put("kv", "zoho_items", { items: [{ id: "t1", name: "First Aid Course", identifier: "Training Services" }, { id: "a1", name: "Sample Kit", identifier: "Other" }] });
  await put("kv", "zoho_state", { version: 1, cursors: {} });
  await put("kv", "sales_state", { version: 1, cursors: {}, syncedAt: "2026-12-04T09:00:00.000Z" });
  await put("salesDocs", "estimates:e1", estimate("e1", "QT-1"));
  await put("salesDocs", "estimates:e2", estimate("e2", "QT-2"));
  // e1: training only (the travel line doesn't count); e2: training and a kit, so it shows on Sales too.
  await put("zohoDocs", "estimates:e1", zohoDoc("e1", [{ item_id: "t1", name: "First Aid Course" }, { item_id: "x", name: "Travel" }]));
  await put("zohoDocs", "estimates:e2", zohoDoc("e2", [{ item_id: "t1", name: "First Aid Course" }, { item_id: "a1", name: "Sample Kit" }]));
});

test("training-only quotations stay off the Sales board; mixed ones show", async () => {
  assert.deepEqual((await salesData()).quotes.map((q) => q.number), ["QT-2"]);
});

test("after a sync changes a document, the Sales board follows", async () => {
  await salesData();
  await put("zohoDocs", "estimates:e2", zohoDoc("e2", [{ item_id: "t1", name: "First Aid Course" }]));
  await put("kv", "zoho_state", { version: 2, cursors: {} });
  assert.deepEqual((await salesData()).quotes.map((q) => q.number), []);
});

const freshServer = () => { (globalThis as { __thSales?: unknown }).__thSales = null; };

test("a fresh server reads the board another server built for the same version, instead of building it", async () => {
  await salesData();
  freshServer();
  // Gone from the Sales copy: only the saved board can still answer QT-2.
  await (await c("salesDocs")).deleteOne({ _id: "estimates:e2" });
  assert.deepEqual((await salesData()).quotes.map((q) => q.number), ["QT-2"]);
});

test("a saved board from an older version is not used", async () => {
  await salesData();
  freshServer();
  await (await c("salesDocs")).deleteOne({ _id: "estimates:e2" });
  await put("kv", "sales_state", { version: 2, cursors: {}, syncedAt: "2026-12-04T10:00:00.000Z" });
  assert.deepEqual((await salesData()).quotes.map((q) => q.number), []);
});

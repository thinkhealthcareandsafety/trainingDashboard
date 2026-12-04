// Keep-warm (4 Dec): the scheduler's ?warm=1 call, and the pickers' names without loading the whole Zoho copy.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "@/lib/db";
import { resetFakeDb } from "./fakes/db";
import { ROUTE_PIECES, isWarmCall, resetWarm, warmUp } from "@/lib/warm";
import { metaLite } from "@/lib/zohoSync";

const SECRET = "test-secret-not-real";
const call = (url: string, auth?: string) => new Request(url, { headers: auth ? { authorization: auth } : {} });

beforeEach(async () => {
  resetFakeDb();
  resetWarm();
  process.env.CRON_SECRET = SECRET;
  // A finished sync (just now, so no page sync is due) and some made-up customers and team.
  const kv = (await db()).collection<{ _id: string } & Record<string, unknown>>("kv");
  await kv.replaceOne({ _id: "zoho_state" }, { syncedAt: new Date().toISOString(), version: 3, cursors: {} }, { upsert: true });
  await kv.replaceOne({ _id: "zoho_users" }, { team: ["Riya Test", "Arun Test", "Riya Test", ""] }, { upsert: true });
  const customers = (await db()).collection<{ _id: string } & Record<string, unknown>>("zohoCustomers");
  for (const [id, name] of [["c1", "Zeta Labs"], ["c2", "Acme Works"], ["c3", "Zeta Labs"], ["c4", ""]]) await customers.replaceOne({ _id: id }, { name }, { upsert: true });
});

test("only ?warm=1 with the scheduler's secret is a warm call", () => {
  assert.equal(isWarmCall(call("http://x/api/store?warm=1", `Bearer ${SECRET}`)), true);
  assert.equal(isWarmCall(call("http://x/api/store?warm=1", "Bearer wrong")), false);
  assert.equal(isWarmCall(call("http://x/api/store?warm=1")), false);
  assert.equal(isWarmCall(call("http://x/api/store", `Bearer ${SECRET}`)), false);
  delete process.env.CRON_SECRET;
  assert.equal(isWarmCall(call("http://x/api/store?warm=1", "Bearer ")), false);
  assert.equal(isWarmCall(call("http://x/api/store?warm=1", "Bearer undefined")), false);
});

test("the first warm call loads the route's copies; the next answers at once, without reading", async () => {
  const first = await warmUp(ROUTE_PIECES["invoice-converter"]);
  assert.equal(first.warm, "loaded");
  assert.deepEqual(Object.keys(first.parts ?? {}).sort(), ["customers", "invoiceExtras", "sales"]);
  for (const [name, v] of Object.entries(first.parts ?? {})) assert.equal(typeof v, "number", `${name}: ${v}`);
  const second = await warmUp(ROUTE_PIECES["invoice-converter"]);
  assert.equal(second.warm, "already");
  assert.equal(second.parts, undefined);
});

test("a route sharing a server loads only the pieces that server doesn't have yet", async () => {
  await warmUp(ROUTE_PIECES.sales);
  const q = await warmUp(ROUTE_PIECES.quotations);
  assert.deepEqual(Object.keys(q.parts ?? {}).sort(), ["customers", "items"]);
});

test("two warm calls at once share one load of each piece", async () => {
  const [a, b] = await Promise.all([warmUp(ROUTE_PIECES.store), warmUp(ROUTE_PIECES.store)]);
  assert.equal(typeof a.parts?.board, "number");
  assert.equal(a.parts?.board, b.parts?.board);
});

test("every warmed route names only known pieces, and Accounts warms its own board", () => {
  assert.deepEqual(Object.keys(ROUTE_PIECES).sort(), ["accounts", "invoice-converter", "logistics-po", "quotations", "sales", "store", "trainings", "zoho/meta"]);
  assert.deepEqual([...ROUTE_PIECES.accounts], ["accounts"]);
});

test("pickers: team and customer names, unique and sorted, blanks dropped", async () => {
  // A newer sync than any snapshot an earlier test left in memory, so the light read runs.
  await (await db()).collection<{ _id: string }>("kv").replaceOne({ _id: "zoho_state" }, { syncedAt: new Date().toISOString(), version: 9, cursors: {} }, { upsert: true });
  const meta = await metaLite();
  assert.deepEqual(meta?.team, ["Arun Test", "Riya Test"]);
  assert.deepEqual(meta?.customers, ["Acme Works", "Zeta Labs"]);
});

test("pickers: nothing before the first Zoho sync finished", async () => {
  await (await db()).collection<{ _id: string }>("kv").replaceOne({ _id: "zoho_state" }, { version: 0, cursors: {} }, { upsert: true });
  // getSnapshot would try the first sync; in tests Zoho isn't reachable, so it ends without a copy.
  assert.equal(await metaLite().catch(() => null), null);
});

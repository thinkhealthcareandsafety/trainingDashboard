// Saved answers for every server (resultPack.ts, 4 Dec): read back only for exactly the version they were built for.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { resetFakeDb } from "./fakes/db";
import { db } from "@/lib/db";
import { dropResults, readLatest, readResult, writeResult } from "@/lib/resultPack";

beforeEach(() => resetFakeDb());

test("an answer saved for a version comes back for that version only", async () => {
  await writeResult("sampleAnswer", "v1|fp1|2026-12-04", { trainings: [{ id: "t1" }], source: "zoho" });
  assert.deepEqual(await readResult("sampleAnswer", "v1|fp1|2026-12-04"), { trainings: [{ id: "t1" }], source: "zoho" });
  assert.equal(await readResult("sampleAnswer", "v2|fp1|2026-12-04"), null);
  assert.equal(await readResult("otherAnswer", "v1|fp1|2026-12-04"), null);
});

test("no version, nothing saved or read", async () => {
  await writeResult("sampleAnswer", "", { x: 1 });
  assert.equal(await readResult("sampleAnswer", ""), null);
});

test("a newer version replaces the older one", async () => {
  await writeResult("sampleAnswer", "v1", { n: 1 });
  await writeResult("sampleAnswer", "v2", { n: 2 });
  assert.equal(await readResult("sampleAnswer", "v1"), null);
  assert.deepEqual(await readResult("sampleAnswer", "v2"), { n: 2 });
});

test("show it, then refresh: the last saved list comes back whatever its version, while it's recent enough", async () => {
  await writeResult("sampleList", "1", { pos: [{ id: "po_1" }] });
  const got = await readLatest<{ pos: { id: string }[] }>("sampleList", 30 * 60_000);
  assert.deepEqual(got?.data, { pos: [{ id: "po_1" }] });
  // Too old: not shown.
  await (await db()).collection<{ _id: string; at?: string }>("packs").updateOne({ _id: "sampleList" }, { $set: { at: new Date(Date.now() - 31 * 60_000).toISOString() } });
  assert.equal(await readLatest("sampleList", 30 * 60_000), null);
});

test("after a change the saved lists are dropped, so nobody sees the list from before it", async () => {
  await writeResult("sampleList", "1", { pos: [] });
  await writeResult("sampleHidden", "1", { pos: [] });
  await dropResults(["sampleList", "sampleHidden"]);
  assert.equal(await readLatest("sampleList", 60_000), null);
  assert.equal(await readLatest("sampleHidden", 60_000), null);
});

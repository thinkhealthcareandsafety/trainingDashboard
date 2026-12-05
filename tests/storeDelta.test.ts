// /api/store "only what changed" (storeDelta.ts): the browser gets only the card log parts that moved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SAVED_IDS, PARTS, applyPartsDelta, dropVersionPart, partCode, partsDelta, partsKey } from "@/lib/storeDelta";

type D = { id: string; v: number };
const strip = (d: unknown) => { const { _id, ...rest } = d as { _id?: string }; void _id; return rest; };
const server = (docs: [string, number, number][], fps: [number, string][]) => ({
  fp: new Map(fps),
  byId: new Map(docs.map(([id, b, v]) => [id, { b, doc: { _id: id, id, v } }])),
});

test("part codes are fixed width and differ for different fingerprints", () => {
  assert.equal(partCode("12.3400.-998877").length, 6);
  assert.equal(partCode(undefined), "------");
  assert.notEqual(partCode("1.10.5"), partCode("1.10.6"));
  assert.equal(partsKey(new Map()).length, PARTS * 6);
});

test("nothing moved: no documents sent; one part moved: only its documents, in the server's order", () => {
  const before = server([["a", 1, 1], ["b", 2, 1], ["c", 1, 1]], [[1, "2.10.x"], [2, "1.5.y"]]);
  const key = partsKey(before.fp);
  const same = partsDelta(before, key, [], strip)!;
  assert.deepEqual(same.moved, []);
  assert.deepEqual(same.docs, []);

  // c changed, d added in part 1; b untouched in part 2.
  const after = server([["a", 1, 1], ["b", 2, 1], ["c", 1, 2], ["d", 1, 1]], [[1, "3.15.z"], [2, "1.5.y"]]);
  const d = partsDelta(after, key, [], strip)!;
  assert.deepEqual(d.moved, [1]);
  assert.deepEqual(d.docs, [{ id: "a", v: 1 }, { id: "c", v: 2 }, { id: "d", v: 1 }]);

  const mine: D[] = [{ id: "a", v: 1 }, { id: "b", v: 1 }, { id: "c", v: 1 }];
  const partOf = new Map([["a", 1], ["b", 2], ["c", 1]]);
  const next = applyPartsDelta(mine, partOf, d);
  assert.deepEqual(next.docs, [{ id: "a", v: 1 }, { id: "b", v: 1 }, { id: "c", v: 2 }, { id: "d", v: 1 }]);
  assert.equal(next.partOf.get("d"), 1);
  assert.equal(d.p, partsKey(after.fp));
});

test("a document gone from a moved part drops out; untouched parts stay as they are", () => {
  const before = server([["a", 1, 1], ["b", 2, 1]], [[1, "1.5.a"], [2, "1.5.b"]]);
  const after = server([["b", 2, 1]], [[2, "1.5.b"]]);
  const d = partsDelta(after, partsKey(before.fp), [], strip)!;
  assert.deepEqual(d.moved, [1]);
  const next = applyPartsDelta([{ id: "a", v: 1 }, { id: "b", v: 1 }], new Map([["a", 1], ["b", 2]]), d);
  assert.deepEqual(next.docs, [{ id: "b", v: 1 }]);
});

test("a save the server refused disappears; a saved one comes back as stored; a local one not answered yet stays", () => {
  const s = server([["a", 1, 1], ["kept", 3, 7]], [[1, "1.5.a"], [3, "1.5.k"]]);
  const key = partsKey(s.fp);
  const d = partsDelta(s, key, ["refused", "kept"], strip)!;
  assert.deepEqual(d.gone, ["refused"]);
  assert.deepEqual(d.moved, [3]);
  const mine = [{ id: "a", v: 1 }, { id: "kept", v: 99 }, { id: "refused", v: 1 }, { id: "pending", v: 1 }];
  const next = applyPartsDelta(mine, new Map([["a", 1]]), d);
  assert.deepEqual(next.docs, [{ id: "a", v: 1 }, { id: "kept", v: 7 }, { id: "pending", v: 1 }]);
});

test("a browser list of the wrong length gets the card log whole", () => {
  assert.equal(partsDelta(server([], []), "abc", [], strip), null);
});

test("blanking one collection in the version keeps the rest; a bad version is dropped", () => {
  assert.equal(dropVersionPart("me|1|2|3|4", 0), "me||2|3|4");
  assert.equal(dropVersionPart("me|1|2|3|4", 3), "me|1|2|3|");
  assert.equal(dropVersionPart("", 1), "");
  assert.ok(MAX_SAVED_IDS > 0);
});

import { test } from "node:test";
import assert from "node:assert/strict";

// SureShip's Manual stock against our items by name (owner, 1 Dec). Made-up stock sheet.
const sheet = [
  { id: "a1", name: "Acme", cat: "AED", qty: 5 },
  { id: "a2", name: "Acme Pads", cat: "Aed Pads", qty: 12 },
  { id: "a3", name: "Acme Training Pads", cat: "Training Pads", qty: 2 },
  { id: "b1", name: "Acme Batteries", cat: "AED Battery", qty: 7 },
  { id: "c1", name: "Cabinet Deluxe", cat: "Aed Accessories", qty: 3 },
  { id: "c2", name: "Cabinet Alarm", cat: "Aed Accessories", qty: 9 },
  { id: "r1", name: "Red", cat: "Kit Bags EMPTY", qty: 40 },
];

test("a clear name match is taken: the device, its pads, its battery", async () => {
  const { ssGuess } = await import("@/lib/sureshipStock");
  assert.equal(ssGuess("Acme LifeStart Z9 AED-123456", sheet)?.id, "a1");
  assert.equal(ssGuess("Acme SmartPads II-998877", sheet)?.id, "a2");
  assert.equal(ssGuess("Acme Z9 Battery-B5070", sheet)?.id, "b1");
  assert.equal(ssGuess("AED WALL CABINET DELUXE", sheet)?.id, "c1");
});

test("unclear or weak matches are left for her to pick, best first", async () => {
  const { ssGuess, ssCandidates } = await import("@/lib/sureshipStock");
  // Two cabinets fit equally: no guess, both offered.
  assert.equal(ssGuess("AED WALL CABINET DELUXE (Alarmed)", sheet), undefined);
  assert.deepEqual(ssCandidates("AED WALL CABINET DELUXE (Alarmed)", sheet, 2).map((h) => h.id).sort(), ["c1", "c2"]);
  // A one-word colour on a long item name isn't enough.
  assert.equal(ssGuess("Response Kit (XY) Red", sheet), undefined);
  assert.equal(ssCandidates("Response Kit (XY) Red", sheet)[0]?.id, "r1");
  // Nothing alike: nothing offered.
  assert.deepEqual(ssCandidates("Travelling Expenses", sheet), []);
});

test("training pads aren't the real pads", async () => {
  const { ssScore } = await import("@/lib/sureshipStock");
  assert.ok(ssScore("Acme SmartPads II", sheet[1]) > ssScore("Acme SmartPads II", sheet[2]));
});

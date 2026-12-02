import { test } from "node:test";
import assert from "node:assert/strict";
import { cpText, guessCustomer, poDateOf, poFromFileName, poLines, qtyRate, rankQuotes, stepOf, stockNote, stockState, tidyName, waitTone, waitingDays } from "../src/lib/poIntake";

// Made-up POs in the layouts seen in the PO folder (no real customer's PO goes in this public repo).

test("qty × rate = amount, the qty first; a whole small number is the qty", () => {
  assert.deepEqual(qtyRate([5, 3200, 16000]), { qty: 5, rate: 3200, amount: 16000 });
  assert.deepEqual(qtyRate([12500, 1, 12500]), { qty: 1, rate: 12500, amount: 12500 });
  assert.deepEqual(qtyRate([5000, 6.85, 34250]), { qty: 5000, rate: 6.85, amount: 34250 });
  assert.equal(qtyRate([2026, 18, 400]), null);
});

test("a numbered table: one line per row, across wrapped lines", () => {
  const text = [
    "Purchase Order", "PO No: ACME/PO/0042", "PO Date: 12-11-2026",
    "# Item & Description HSN/SAC Qty Rate IGST Amount",
    "1 Rechargeable Torch MZ - M240", "85131010 3.00", "pcs", "2,800.00 18% 8,400.00",
    "2 Safety Jacket High Visibility Yellow", "62101000 10.00", "pcs", "380.00 5% 3,800.00",
    "Sub Total 12,200.00", "Terms & Conditions",
  ].join("\n");
  const lines = poLines(text);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, "Rechargeable Torch MZ - M240");
  assert.equal(lines[0].qty, 3); assert.equal(lines[0].rate, 2800);
  assert.equal(lines[1].qty, 10); assert.equal(lines[1].rate, 380);
  assert.equal(poDateOf(text), "2026-11-12");
});

test("no numbered rows: lines whose numbers multiply out", () => {
  const text = ["Description Quantity Unit Price Total", "AED Wall Cabinet Alarmed 2 6,500.00 13,000.00", "3D AED Signage 2 900.00 1,800.00", "Grand Total 14,800.00"].join("\n");
  const lines = poLines(text);
  assert.deepEqual(lines.map((l) => [l.text, l.qty, l.rate]), [["AED Wall Cabinet Alarmed", 2, 6500], ["3D AED Signage", 2, 900]]);
});

test("item names lose codes in front and filler after", () => {
  assert.equal(tidyName("1 Mat. no - 1800003991 Breath Analyzer"), "Breath Analyzer");
  assert.equal(tidyName("000 AED Device NUMBER"), "AED Device");
});

test("the customer: sender's email, then company domain, then the name on the PO", () => {
  const customers = [{ id: "1", name: "Acme Hotels Private Limited", email: "buyer@acmehotels.in" }, { id: "2", name: "Zenith Projects Pvt Ltd", email: "a@zenith.co" }];
  assert.deepEqual(guessCustomer("buyer@acmehotels.in", "", customers), { id: "1", name: "Acme Hotels Private Limited", how: "email" });
  assert.deepEqual(guessCustomer("Other <purchase@acmehotels.in>", "", customers), { id: "1", name: "Acme Hotels Private Limited", how: "domain" });
  assert.deepEqual(guessCustomer("someone@gmail.com", "Bill to: ZENITH PROJECTS PVT. LTD.", customers), { id: "2", name: "Zenith Projects Pvt Ltd", how: "name" });
  assert.equal(guessCustomer("someone@gmail.com", "nothing here", customers), null);
});

test("the quotation with the PO's items comes first", () => {
  const quotes = [
    { id: "a", number: "Q-1", date: "2026-11-01", status: "sent", total: 0, lines: [{ itemId: "x", name: "Fire Blanket", qty: 2 }] },
    { id: "b", number: "Q-2", date: "2026-10-01", status: "sent", total: 0, lines: [{ itemId: "t", name: "Rechargeable Torch MZ M240", qty: 3 }, { itemId: "j", name: "Safety Jacket Yellow", qty: 10 }] },
  ];
  const r = rankQuotes(quotes, ["t", "j"], "Rechargeable Torch ... Safety Jacket");
  assert.equal(r[0].id, "b");
  assert.equal(r[0].found, 2);
  assert.ok(r[1].match < 0.3);
});

test("stock and steps", () => {
  assert.equal(stockState(3, 5).state, "ok");
  assert.deepEqual(stockState(5, 2), { state: "short", short: 3 });
  assert.equal(stockState(1, 0).state, "none");
  assert.equal(stockState(1, null, true).state, "service");
  assert.equal(stepOf({ received: { at: "", by: "" } }), "stock");
});

test("our steps end at the shipment company; Sureship takes it from there", () => {
  const m = (at: string) => ({ at, by: "x" });
  const all = { received: m("2026-11-01T00:00:00Z"), stock: m("2026-11-01T00:00:00Z"), packing: m("2026-11-02T00:00:00Z"), label: m("2026-11-02T00:00:00Z"), address: m("2026-11-03T00:00:00Z"), courier: m("2026-11-03T00:00:00Z") };
  assert.equal(stepOf(all), "done");
  const { courier: _c, ...waiting } = all; void _c;
  assert.equal(stepOf(waiting), "courier");
  const now = Date.parse("2026-11-06T12:00:00Z");
  assert.equal(waitingDays(waiting, now), 3);
  assert.equal(waitTone(1), ""); assert.equal(waitTone(2), "amber"); assert.equal(waitTone(5), "red");
});

test("the Check stock note: what's in stock and what to order", () => {
  const note = stockNote([
    { text: "Torch", itemName: "Rechargeable Torch", itemId: "1", qty: 3, onHand: 1 },
    { text: "Jacket", itemName: "Safety Jacket", itemId: "2", qty: 10, onHand: 20 },
    { text: "Cone", itemName: "Traffic Cone", itemId: "3", qty: 4, onHand: 0 },
  ]);
  assert.equal(note, "1 of 3 in stock; to order: Rechargeable Torch ×2, Traffic Cone ×4");
});

test("a PO forwarded by us: never our own address; the company named on the PO, words side by side", () => {
  const customers = [
    { id: "1", name: "Rainbow plaza" }, { id: "2", name: "Total Supply" }, { id: "3", name: "Acme Armour Private Limited", email: "x@acmearmour.com" },
    { id: "4", name: "Ravi Kumar", email: "ravi@acmearmour.com" }, { id: "5", name: "good quality" },
  ];
  const text = "PURCHASE ORDER\nACME ARMOUR PVT LTD\nThink Health Care & Safety\nOffice 302, Rainbow Plaza Rahatani\nPlace of supply Karnataka\nTotal 5250\ngood quality goods\nE-Mail : ohs@acmearmour.com";
  assert.deepEqual(guessCustomer("sshah@thinkhealth.in", text, customers), { id: "3", name: "Acme Armour Private Limited", how: "name" });
});

test("no PO number in the words: the file's number when the PO carries it", () => {
  assert.equal(poFromFileName("ThinkhHealth-26273445.pdf", "Delivery Date 24/11/202626273445 Purchase Order No"), "26273445");
  assert.equal(poFromFileName("PO-00542 (2).pdf", "Order PO-00542 dated"), "PO-00542");
  assert.equal(poFromFileName("scan.pdf", "anything"), "");
});

test("courier updates in plain words (owner, 2 Dec)", () => {
  assert.equal(cpText("ORDER_CONFIRMED,Order Has been Confirmed"), "Order has been confirmed");
  assert.equal(cpText("IN_TRANSIT,Shipment being processed at the InTransit Hub BENGALURU MAHADEVAPURA HUB"), "Shipment being processed at the InTransit Hub BENGALURU MAHADEVAPURA HUB");
  assert.equal(cpText("IN_TRANSIT"), "In transit");
  assert.equal(cpText("Picked up from Pune"), "Picked up from Pune");
});

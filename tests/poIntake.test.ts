import { test } from "node:test";
import assert from "node:assert/strict";
import { cpText, guessCustomer, matchingQuote, needsCustomerCheck, poDateOf, poFromFileName, poLines, qtyRate, rankQuotes, stepOf, stockNote, stockState, tidyName, waitTone, waitingDays } from "../src/lib/poIntake";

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

// Layouts added 3 Dec (item reading went from 17 to 58 of 88 stored POs adding up to their total). Made-up POs.

test("SAP rows numbered 10, 20 with the price on a later line; a row's tax and address lines aren't its name", () => {
  const text = [
    "Sr.No. Material / Service", "Description", "Qty. UoM Plant Unit Rate", "(in INR)", "Amount",
    "10 100234", "Pocket CPR Mask - 90189099", "Taxes:ITC-IGST 18%", "3.000 1 /EA Pune Office", "Some Road, Block 2", "411001 Pune", "1,150.00 3,450.00",
    "20 100235", "Burn Gel 50 ml", "Taxes:ITC-IGST 18%", "2.000 1 /EA Mumbai Office", "122015 Mumbai", "240.00 480.00",
    "Basic Amount 3,930.00",
  ].join("\n");
  assert.deepEqual(poLines(text).map((l) => [l.text, l.qty, l.rate]), [["Pocket CPR Mask", 3, 1150], ["Burn Gel 50 ml", 2, 240]]);
});

test("figures run together, the amount with GST in it, the row number after the price", () => {
  const text = [
    "SNo Item Description Qty/UOM Unit Price", "(INR)", "Tax % Tax", "Amount", "Total Amount", "(INR)",
    "4,500.00SGST", "@2.5%", "CGST @", "2.5%",
    "2 NOSDemo AED Trainer Unit", "Adult and Child", "45,000.001 94,500.00",
    "2 NOSAED HANDY KIT 800.002 1,888.00",
    "Grand Total : 96,388.00",
  ].join("\n");
  assert.deepEqual(poLines(text).map((l) => [l.qty, l.rate]), [[2, 45000], [2, 800]]);
  assert.match(poLines(text)[0].text, /^Demo AED Trainer Unit/);
});

test("a portal's rows: Rs stuck to the figures, buttons and dates left out of the name", () => {
  const text = [
    "# Item Product Desc. HSN", "code", "Pack/", "Size Qty Unit Unit price Tax Amount",
    "1 01 * Demo Battery Pack-", "Best before-", "2031-05-31", "/ 2.00 EA Rs10,000.00 Rs3,600.00 Rs23,600.00 Edit", "Line Edit", "Alloc",
    "2 02 * Demo Pads", "/ 1.00 EA Rs5,000.00 Rs900.00 Rs5,900.00 Edit",
    "Sub Total: Rs25,000.00",
  ].join("\n");
  assert.deepEqual(poLines(text).map((l) => [l.qty, l.rate]), [[2, 10000], [1, 5000]]);
  assert.doesNotMatch(poLines(text)[0].text, /Edit|Rs|2031/);
});

test("columns out of order, a PO printed twice, the qty taken for a row number", () => {
  assert.deepEqual(poLines("Disc Tax%Item Description Amount Unit Pr. UnitQTY\n0.000 3,000.005.00 18.00 540.00600.00DEMO WALKIE TALKIE\nEach\nTotal Excl GST: 3,000.00")
    .map((l) => [l.qty, l.rate]), [[5, 600]]);
  const once = ["Description Quantity Unit Price Total", "Demo Stretcher 2 4,000.00 8,000.00", "Grand Total 8,000.00"];
  assert.equal(poLines([...once, ...once].join("\n")).length, 1);
  const lines = poLines(["SI No Item Code Description QTY Rate Amount", "1 NOS 5.00 %Demo Pad Set 20000.00 20000.001 0.00", "1 NOS 18.00 %Transport Charges 300.00 300.002 0.00", "Sub Total 20300.00"].join("\n"));
  assert.deepEqual(lines.map((l) => [l.text, l.qty, l.rate]), [["Demo Pad Set", 1, 20000], ["Transport Charges", 1, 300]]);
});

test("1 × 242 isn't 243; GST-inclusive amounts count", () => {
  assert.deepEqual(qtyRate([2, 1, 242, 243, 4208, 8416]), { qty: 2, rate: 4208, amount: 8416 });
  assert.deepEqual(qtyRate([1, 79000, 82950]), { qty: 1, rate: 79000, amount: 82950 });
});

test("an emailed PO waits for someone to confirm its customer; picked, Zoho and quote orders don't", () => {
  const mail = { source: { kind: "mail" }, customerId: "1", customerHow: "gst" };
  assert.equal(needsCustomerCheck(mail), true);
  assert.equal(needsCustomerCheck({ ...mail, customerConfirmed: { at: "x", by: "Ashish" } }), false);
  assert.equal(needsCustomerCheck({ ...mail, customerHow: "picked" }), false);
  assert.equal(needsCustomerCheck({ ...mail, customerId: undefined }), false); // nothing to confirm: pick one first
  assert.equal(needsCustomerCheck({ ...mail, quote: {} }), false); // already past it
  assert.equal(needsCustomerCheck({ ...mail, source: { kind: "zoho" } }), false);
  assert.equal(needsCustomerCheck({ ...mail, source: { kind: "upload" } }), true);
});

test("a quotation is used only when it clearly matches the PO; otherwise a new one is made", () => {
  assert.equal(matchingQuote([{ id: "a", match: 0.8, found: 3 }, { id: "b", match: 0.4, found: 1 }])?.id, "a");
  assert.equal(matchingQuote([{ id: "a", match: 0.5, found: 2 }]), null);
  assert.equal(matchingQuote([{ id: "a", match: 0.7, found: 0 }]), null);
  assert.equal(matchingQuote([]), null);
});

test("a customer named like a PO label (Buyer, Bill To) is never guessed from the PO's words", () => {
  const customers = [{ id: "9", name: "Buyer" }, { id: "8", name: "Bill To" }, { id: "1", name: "Acme Hotels Private Limited" }];
  const po = "PURCHASE ORDER\nPO No: X-1\nBuyer:\nSomeone Else\nBill To: Pune\nTotal 100";
  assert.equal(guessCustomer("", po, customers), null);
  assert.deepEqual(guessCustomer("", po + "\nAcme Hotels Pvt Ltd", customers), { id: "1", name: "Acme Hotels Private Limited", how: "name" });
});

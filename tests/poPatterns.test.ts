import { test } from "node:test";
import assert from "node:assert/strict";
import { buyerGstin, gstinsIn, oursFrom, patternRead, paymentTermsOf, totalOf } from "@/lib/poPatterns";

// Made-up data only (the repo is public): invented GSTINs in the right shape, invented companies.
const OURS = "27AAAAA1111A1Z1", BUYER = "29BBBBB2222B1Z2", OTHER = "07CCCCC3333C1Z3";

test("GST numbers are found once each, with stray spaces; ours is the one on most POs", () => {
  assert.deepEqual(gstinsIn(`Supplier GSTIN: ${OURS}\nBuyer GSTIN : 29 BBBBB 2222 B1Z2\nAgain ${OURS}`), [OURS, BUYER]);
  // Ours on 8 of 10 POs; the busiest customer on 4 of them: only ours counts.
  const buyers = [BUYER, OTHER, "33DDDDD4444D1Z4"];
  const texts = Array.from({ length: 10 }, (_, i) => `${i < 8 ? `Our GST ${OURS} ` : ""}Buyer ${buyers[i % 3]}`);
  assert.deepEqual(oursFrom(texts), [OURS]);
  assert.equal(buyerGstin(`Vendor ${OURS} / Bill to ${OTHER} / Ship to ${BUYER}`, [OURS]), OTHER);
  // A GST number Zoho knows for a customer wins over the first one.
  assert.equal(buyerGstin(`Vendor ${OURS} / Bill to ${OTHER} / Ship to ${BUYER}`, [OURS], [BUYER]), BUYER);
});

test("payment terms in the PO's own words, the specific ones first; general clauses left out", () => {
  const po = [
    "General Terms & Conditions",
    "1. PO number has to be mentioned in the bill.",
    "2. Please acknowledge within 2 days from the date of receipt of our P.O.",
    "3. Vendor breach shall be remedied within 14 days of being notified.",
    "4. Payment shall be made after 30 days from the date of receipt of Goods.",
    "Payment Terms: Net 30 Days",
  ].join("\n");
  const t = paymentTermsOf(po);
  assert.match(t, /30 days from the date of receipt of Goods/);
  assert.doesNotMatch(t, /acknowledge|breach/);
  assert.equal(paymentTermsOf("Mode/Terms of payment: 100% Advance"), "Mode/Terms of payment: 100% Advance");
  assert.equal(paymentTermsOf("Delivery within 7 days."), "");
});

test("the grand total: labelled figures first, else the largest on a Total line", () => {
  assert.equal(totalOf("Sub Total 10,000.00\nCGST 900.00\nGrand Total 11,800.00"), 11800);
  assert.equal(totalOf("Total net value excl tax 6,250.00INR\nTotal PO Value: 7,375.00"), 7375);
  assert.equal(totalOf("Total 1,00,000.00 18,000.00 1,18,000.00"), 118000);
  assert.equal(totalOf("nothing here"), null);
});

test("the whole reading has Claude's shape: GST, payment terms and days, total, lines", () => {
  const text = [
    "PURCHASE ORDER   PO No: 4500012345   Date: 01/12/2026",
    `Supplier: Our Company  GSTIN ${OURS}`,
    `Buyer: Test Hotels Pvt Ltd  GSTIN ${BUYER}`,
    "Sr Description Qty Rate Amount",
    "1 AED Trainer Unit 2 Nos 15,000.00 30,000.00",
    "Grand Total 35,400.00",
    "Payment Terms: 45 days from invoice date",
  ].join("\n");
  const r = patternRead(text, [OURS]);
  assert.equal(r.buyer.gstin, BUYER);
  assert.equal(r.paymentDays, 45);
  assert.equal(r.total, 35400);
  assert.match(r.paymentTerms, /45 days from invoice/);
  assert.equal(r.poNumber, ""); // the PO number is still found by the existing reader
});

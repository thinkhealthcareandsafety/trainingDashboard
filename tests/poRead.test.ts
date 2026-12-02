import { test } from "node:test";
import assert from "node:assert/strict";
import { PO_READ_SCHEMA, cleanGstin, customerByGstin, paymentDaysOf, poChecks } from "@/lib/poReadRules";

// Made-up data only (the repo is public): GSTINs below are invented, in the right shape.
const G1 = "27ABCDE1234F1Z5", G2 = "29PQRST6789K1ZQ";

test("GST numbers are tidied before comparing; a wrong shape counts as none", () => {
  assert.equal(cleanGstin(" 27abcde1234f1z5 "), G1);
  assert.equal(cleanGstin("27 ABCDE 1234 F1Z5"), G1);
  assert.equal(cleanGstin("12345"), "");
  assert.equal(cleanGstin(undefined), "");
});

test("the customer is found by the PO's GST number, only when exactly one has it", () => {
  const customers = [{ id: "1", name: "Alpha", gst: G1 }, { id: "2", name: "Beta", gst: G2 }, { id: "3", name: "Gamma" }];
  assert.equal(customerByGstin(G1.toLowerCase(), customers)?.id, "1");
  assert.equal(customerByGstin("", customers), null);
  assert.equal(customerByGstin(G1, [...customers, { id: "4", name: "Alpha branch", gst: G1 }]), null);
});

test("payment days: as Claude read them, else from the words (advance = 0)", () => {
  assert.equal(paymentDaysOf({ paymentDays: 45, paymentTerms: "" }), 45);
  assert.equal(paymentDaysOf({ paymentDays: null, paymentTerms: "100% advance against PI" }), 0);
  assert.equal(paymentDaysOf({ paymentDays: null, paymentTerms: "Payment within 30 days of invoice" }), 30);
  assert.equal(paymentDaysOf({ paymentDays: null, paymentTerms: "" }), null);
  assert.equal(paymentDaysOf({ paymentDays: 9999, paymentTerms: "" }), null);
});

test("checks against Zoho: a different GST number, and PO prices that differ from the quotation's", () => {
  const lines = [{ text: "AED unit", itemId: "a", rate: 100000 }, { text: "Pads", itemId: "p", rate: 2500 }, { text: "Unknown", rate: 10 }];
  const c = poChecks({ gstin: G1, lines }, G2, [{ itemId: "a", rate: 95000 }, { itemId: "p", rate: 2500 }]);
  assert.deepEqual(c.gst, { po: G1, zoho: G2 });
  assert.deepEqual(c.prices, [{ text: "AED unit", po: 100000, quote: 95000 }]);
  const same = poChecks({ gstin: G1, lines }, G1, null);
  assert.equal(same.gst, undefined);
  assert.deepEqual(same.prices, []);
});

test("Claude's answer shape: a full reading parses; a missing field doesn't", () => {
  const ok = { poNumber: "PO-1", poDate: "2026-12-01", buyer: { name: "Test Buyer", gstin: G1, address: "" }, lines: [{ description: "AED", qty: 1, unit: "nos", rate: 100, amount: 100 }], total: 118, paymentTerms: "30 days", paymentDays: 30, remarks: "" };
  assert.ok(PO_READ_SCHEMA.safeParse(ok).success);
  const { paymentTerms: _drop, ...missing } = ok;
  void _drop;
  assert.ok(!PO_READ_SCHEMA.safeParse(missing).success);
});

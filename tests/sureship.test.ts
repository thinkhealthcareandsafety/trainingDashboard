import { test } from "node:test";
import assert from "node:assert/strict";
import { orderShipState, shipLite, shipState, shipmentsOf } from "../src/lib/poIntake";

// Made-up shipments in SureShip's shape (owner, 30 Nov: from "Shipment sent" on, SureShip does it all; we copy its status).

const raw = (over: Record<string, unknown> = {}) => ({
  _id: "s1", trackingNumber: "AWB123", carrierName: "DTDC", status: "in_transit", shippingDate: "2026-11-25T00:00:00.000Z",
  zohoShipment: { salesorderNumber: "Performa-25-1300" }, zohoInvoice: { number: "2026-01-700" }, productDetails: { name: "AED Pads × 2" },
  checkpoints: [{ status: "in_transit", description: "Reached Pune hub", location: "Pune", checkpointTime: "2026-11-28T10:00:00.000Z" }],
  exceptionFollowUp: { isBeingFollowedUp: false }, booking: { trackingLink: "" }, ...over,
});

test("a SureShip shipment is kept slim, with our PI and invoice", () => {
  const s = shipLite(raw());
  assert.equal(s.pi, "Performa-25-1300");
  assert.equal(s.invoice, "2026-01-700");
  assert.equal(s.carrier, "DTDC");
  assert.deepEqual(s.last, { text: "Reached Pune hub", at: "2026-11-28T10:00:00.000Z", place: "Pune" });
  assert.equal(shipLite(raw({ zohoInvoice: {}, booking: { invoiceNumber: "2026-01-701" } })).invoice, "2026-01-701");
});

test("done, on its way, or needs attention", () => {
  const now = Date.parse("2026-11-30T10:00:00Z");
  assert.equal(shipState(shipLite(raw({ status: "delivered" })), now).state, "done");
  assert.equal(shipState(shipLite(raw()), now).state, "moving");
  assert.equal(shipState(shipLite(raw({ status: "exception" })), now).state, "attention");
  assert.equal(shipState(shipLite(raw({ exceptionFollowUp: { isBeingFollowedUp: true } })), now).state, "attention");
  assert.equal(shipState(shipLite(raw({ trackingUnknown: true })), now).state, "attention");
  const quiet = shipState(shipLite(raw()), Date.parse("2026-12-05T10:00:00Z"));
  assert.deepEqual(quiet, { state: "attention", why: "No update for 7 days" });
});

test("an order's shipments: by its PI or an invoice made from it; the worst state shows", () => {
  const a = shipLite(raw()), b = shipLite(raw({ _id: "s2", zohoShipment: {}, zohoInvoice: { number: "2026-01-705" }, status: "delivered" })), c = shipLite(raw({ _id: "s3", zohoShipment: { salesorderNumber: "Performa-25-9" }, zohoInvoice: {} }));
  assert.deepEqual(shipmentsOf([a, b, c], "Performa-25-1300", ["2026-01-705"]).map((s) => s.id), ["s1", "s2"]);
  const now = Date.parse("2026-11-30T10:00:00Z");
  assert.equal(orderShipState([b], now)?.state, "done");
  assert.equal(orderShipState([a, b], now)?.state, "moving");
  assert.equal(orderShipState([], now), null);
});

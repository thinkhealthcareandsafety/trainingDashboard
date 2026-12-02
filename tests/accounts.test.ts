import { test } from "node:test";
import assert from "node:assert/strict";
import { type AccInvoice, cleanFinance, cleanMarks, cleanNote, groupByCustomer, isOverdue, sortCustomers } from "@/lib/accountsRules";

// Made-up data only (the repo is public).
const inv = (customerId: string, number: string, date: string, total: number, balance: number): AccInvoice & { customerId: string; customerName: string } => ({
  customerId, customerName: `Customer ${customerId}`, id: number, number, date, due: date, total, balance, kind: "goods", delivered: false, submitted: false, emailed: false,
});

test("overdue: Zoho's overdue with something owed, or partly paid past its due date", () => {
  assert.ok(isOverdue({ status: "overdue", balance: 100 }, "2026-12-02"));
  assert.ok(!isOverdue({ status: "overdue", balance: 0 }, "2026-12-02"));
  assert.ok(isOverdue({ status: "partially_paid", balance: 50, due_date: "2026-11-30" }, "2026-12-02"));
  assert.ok(!isOverdue({ status: "partially_paid", balance: 50, due_date: "2026-12-05" }, "2026-12-02"));
  assert.ok(!isOverdue({ status: "paid", balance: 0, due_date: "2026-11-01" }, "2026-12-02"));
});

test("a column per customer: newest invoice first inside; the customer with the newest invoice first", () => {
  const out = groupByCustomer([inv("a", "INV-1", "2026-10-01", 1000, 1000), inv("b", "INV-2", "2026-11-20", 500, 200), inv("a", "INV-3", "2026-11-05", 300, 300)], new Map([["a", { name: "Test Person", phone: "", email: "" }]]));
  assert.deepEqual(out.map((c) => c.id), ["b", "a"]);
  assert.deepEqual(out[1].invoices.map((i) => i.number), ["INV-3", "INV-1"]);
  assert.equal(out[1].owed, 1300);
  assert.equal(out[1].billed, 1300);
  assert.equal(out[1].finance?.name, "Test Person");
  assert.equal(out[0].finance, undefined);
});

test("marks: yes / no and dates only; a blank date clears it", () => {
  assert.deepEqual(cleanMarks({ delivered: true, doneOn: "2026-11-20", junk: 1 }), { set: { delivered: true, doneOn: "2026-11-20" }, clear: [] });
  assert.deepEqual(cleanMarks({ epd: "" }), { set: {}, clear: ["epd"] });
  assert.ok("error" in cleanMarks({ submitted: "yes" }));
  assert.ok("error" in cleanMarks({ epd: "20/11/2026" }));
  assert.ok("error" in cleanMarks({}));
});

test("finance person: checked phone and email; all blank removes it", () => {
  assert.deepEqual(cleanFinance({ name: " Test Person ", phone: "+91 90000 00000", email: "Test@Example.com" }), { name: "Test Person", phone: "+91 90000 00000", email: "test@example.com" });
  assert.equal(cleanFinance({ name: "", phone: "", email: "" }), null);
  assert.ok("error" in (cleanFinance({ name: "A", email: "not-an-email" }) as object));
  assert.ok("error" in (cleanFinance({ name: "A", phone: "abc" }) as object));
});

test("notes: trimmed; blank or over 1000 characters refused", () => {
  assert.equal(cleanNote("  Spoke to them, paying Friday  "), "Spoke to them, paying Friday");
  assert.ok(typeof cleanNote("   ") !== "string");
  assert.ok(typeof cleanNote("x".repeat(1001)) !== "string");
});

test("sort: newest as grouped, biggest due first, or oldest due date first", () => {
  const list = groupByCustomer([
    { ...inv("a", "INV-1", "2026-11-25", 100, 100), due: "2026-11-26" },
    { ...inv("b", "INV-2", "2026-11-01", 900, 900), due: "2026-11-15" },
    { ...inv("c", "INV-3", "2026-05-01", 300, 300), due: "2026-05-10" },
  ], new Map());
  assert.deepEqual(sortCustomers(list, "newest").map((c) => c.id), ["a", "b", "c"]);
  assert.deepEqual(sortCustomers(list, "due").map((c) => c.id), ["b", "c", "a"]);
  assert.deepEqual(sortCustomers(list, "late").map((c) => c.id), ["c", "b", "a"]);
});

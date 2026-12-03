import { test } from "node:test";
import assert from "node:assert/strict";
import { type AccInvoice, cleanFinance, cleanMarks, cleanNote, financeChoicesFrom, financeList, isFinanceContact, piFinanceOf, groupByCustomer, isOverdue, piFinance, sameAsCurrent, samePerson, sortCustomers, useFinance, zohoCanKeep } from "@/lib/accountsRules";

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
  const out = groupByCustomer([inv("a", "INV-1", "2026-10-01", 1000, 1000), inv("b", "INV-2", "2026-11-20", 500, 200), inv("a", "INV-3", "2026-11-05", 300, 300)], new Map([["a", [{ name: "Test Person", phone: "", email: "" }, { name: "Old Person", phone: "", email: "" }]]]));
  assert.deepEqual(out.map((c) => c.id), ["b", "a"]);
  assert.deepEqual(out[1].invoices.map((i) => i.number), ["INV-3", "INV-1"]);
  assert.equal(out[1].owed, 1300);
  assert.equal(out[1].billed, 1300);
  assert.equal(out[1].finance?.name, "Test Person");
  assert.equal(out[1].earlier?.[0].name, "Old Person");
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

test("finance people: the one used last comes first; the same person moves up, never twice; old docs read as one", () => {
  const a = { name: "Person A", phone: "90000 00001", email: "a@example.com" }, b = { name: "Person B", phone: "", email: "b@example.com" };
  let list = useFinance([], a, "Sumit", "2026-12-01");
  list = useFinance(list, b, "Shikha", "2026-12-02");
  assert.deepEqual(list.map((x) => x.name), ["Person B", "Person A"]);
  list = useFinance(list, { ...a, name: "Person A (new name)", email: "A@Example.com" }, "Sumit", "2026-12-03", "cp1");
  assert.deepEqual(list.map((x) => x.name), ["Person A (new name)", "Person B"]);
  assert.equal(list[0].contactPersonId, "cp1");
  assert.ok(samePerson({ name: "", phone: "+91 90000 00001", email: "" }, { name: "", phone: "9000000001", email: "" }));
  assert.ok(!samePerson({ name: "", phone: "", email: "" }, { name: "", phone: "", email: "" }));
  assert.deepEqual(financeList({ name: "Old One", phone: "", email: "old@example.com" }).map((x) => x.name), ["Old One"]);
  assert.deepEqual(financeList(null), []);
});

test("a PI's finance person needs all three: name, number, email", () => {
  assert.deepEqual(piFinance({ name: " Test Person ", phone: "+91 90000 00000", email: "T@Example.com" }), { name: "Test Person", phone: "+91 90000 00000", email: "t@example.com" });
  assert.match((piFinance({ name: "A", phone: "", email: "a@example.com" }) as { error: string }).error, /number/);
  assert.match((piFinance({ name: "A", phone: "9000000000", email: "" }) as { error: string }).error, /email/);
  assert.match((piFinance(null) as { error: string }).error, /name, number and email/);
});

test("Zoho is only called for a new or changed finance person, and never for a name alone", () => {
  const cur = [{ name: "Test Person", phone: "9000000000", email: "t@example.com", at: "x", by: "y", contactPersonId: "cp1" }];
  assert.ok(sameAsCurrent(cur, { name: "Test Person", phone: "9000000000", email: "T@example.com" }));
  assert.ok(!sameAsCurrent(cur, { name: "Test Person", phone: "9111111111", email: "t@example.com" }));
  assert.ok(!sameAsCurrent([{ ...cur[0], contactPersonId: undefined }], { name: "Test Person", phone: "9000000000", email: "t@example.com" }));
  assert.ok(!sameAsCurrent([], { name: "A", phone: "", email: "" }));
  assert.ok(zohoCanKeep({ name: "A", phone: "9000000000", email: "" }) && zohoCanKeep({ name: "A", phone: "", email: "a@example.com" }));
  assert.ok(!zohoCanKeep({ name: "Name Only", phone: " ", email: "" }));
});

test("finance contact: 'finance' in Designation or Department", () => {
  assert.ok(isFinanceContact({ designation: "Finance" }));
  assert.ok(isFinanceContact({ designation: "Manager - Financial Accounts" }));
  assert.ok(isFinanceContact({ designation: "HR Manager", department: "Finance" }));
  assert.ok(!isFinanceContact({ designation: "Training Coordinator", department: "HR" }));
  assert.ok(!isFinanceContact({}));
});

test("finance dropdown: Zoho's Finance contacts; the only one picked, else the one used last, else none", () => {
  const a = { name: "Asha Test", phone: "90000 00001", email: "asha@example.test" };
  const b = { name: "Bina Test", phone: "90000 00002", email: "bina@example.test" };
  assert.deepEqual(financeChoicesFrom([a], []), { choices: [a], pick: a });
  assert.deepEqual(financeChoicesFrom([a, b], []), { choices: [a, b], pick: null });
  assert.deepEqual(financeChoicesFrom([a, b], [{ ...b, name: "B. Test" }]).pick, b);
  assert.deepEqual(financeChoicesFrom([], [a]), { choices: [], pick: null }, "Zoho has none: nobody, not ours");
  assert.deepEqual(financeChoicesFrom(null, [b, a]), { choices: [b, a], pick: b }, "Zoho unreadable: ours");
  assert.deepEqual(financeChoicesFrom([a, { ...a, name: "Asha T" }], []).choices, [a], "same person twice shows once");
});

test("a PI's finance person from its 3 Finance fields", () => {
  assert.deepEqual(piFinanceOf({ cf_finance_person_s_name: " Asha Test ", cf_finance_person_s_number: "90000 00001", cf_finance_person_s_email: "Asha@Example.test" }), { name: "Asha Test", phone: "90000 00001", email: "asha@example.test" });
  assert.equal(piFinanceOf({ salesorder_number: "Performa-25-0001" }), null);
  assert.equal(piFinanceOf(null), null);
});

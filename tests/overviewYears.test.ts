import { test } from "node:test";
import assert from "node:assert/strict";

// Year by year back to 2021, financial years (owner, 1 Dec). Made-up rows.
const t = {
  salespersons: [{ "Salesperson ID": "s1", Name: "Sumit Test" }, { "Salesperson ID": "s2", Name: "Other Person" }],
  quotes: [
    { "Quote Date": "19/04/2024", Status: "sent", "Sub Total (BCY)": "1000", "Salesperson ID": "s1" },
    { "Quote Date": "10/03/2025", Status: "invoiced", "Sub Total (BCY)": "3000", "Salesperson ID": "s2" },
    { "Quote Date": "11/03/2025", Status: "draft", "Sub Total (BCY)": "9999", "Salesperson ID": "s1" },
  ],
  invoices: [
    { "Invoice Date": "20/07/2021", "Invoice Status": "closed", "Sub Total (BCY)": "500", "Salesperson ID": "s1" },
    { "Invoice Date": "05/05/2024", "Invoice Status": "closed", "Sub Total (BCY)": "2000", "Salesperson ID": "s2" },
    { "Invoice Date": "06/05/2024", "Invoice Status": "void", "Sub Total (BCY)": "7777", "Salesperson ID": "s1" },
  ],
};

test("one row per financial year since 2021; quotations unknown before they were in Zoho", async () => {
  const { yearsData } = await import("@/lib/overviewYears");
  const d = yearsData(t, "all", "2026-12-01");
  assert.deepEqual(d.years.map((y) => y.label), ["2021-22", "2022-23", "2023-24", "2024-25", "2025-26", "2026-27"]);
  const [y21, , y23, y24] = d.years;
  assert.equal(y21.invoiced, 500);
  assert.equal(y21.quoted, null);
  assert.equal(y21.conversion, null);
  assert.equal(y23.quoted, null);
  // FY 24-25: quotes from 19 April (drafts out), invoices without void.
  assert.equal(y24.quoted, 4000);
  assert.equal(y24.invoiced, 2000);
  assert.equal(y24.conversion, 50);
  assert.equal(y24.quotes, 2);
  // Months: April first; March is the last.
  assert.equal(d.months[2024][0].quoted, 1000);
  assert.equal(d.months[2024][11].quoted, 3000);
  assert.equal(d.months[2024][1].invoiced, 2000);
  // From quoting in Zoho on, a month without quotes is ₹0, not unknown.
  assert.equal(d.months[2025][3].quoted, 0);
  assert.equal(d.months[2023][3].quoted, null);
});

test("a salesperson's own years", async () => {
  const { yearsData } = await import("@/lib/overviewYears");
  const d = yearsData(t, "sumit", "2026-12-01");
  assert.equal(d.years[3].quoted, 1000);
  assert.equal(d.years[3].invoiced, 0);
  assert.equal(d.years[0].invoiced, 500);
});

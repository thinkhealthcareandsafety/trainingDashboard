// The PI's Training Date in Zoho and the Training board kept the same (owner, 4 Dec) — the rules only, no Zoho, no database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { firstDay, moveDays, pullDecision, pushDecision } from "@/lib/piDateRules";

const sched = (dates: string[], extra: object = {}) => ({ status: "scheduled" as const, dates, ...extra });
const base = { piStatus: "open", seeded: true, pendingConfirm: false };

test("Zoho's new date moves the board; the same date, or one already seen, does nothing", () => {
  assert.deepEqual(pullDecision({ ...base, zoho: "2026-12-15", memo: { zoho: "2026-12-10" }, board: sched(["2026-12-10"]) }), { set: "2026-12-15", note: { zoho: "2026-12-15" } });
  assert.equal(pullDecision({ ...base, zoho: "2026-12-10", memo: { zoho: "2026-12-01" }, board: sched(["2026-12-10"]) }).set, undefined); // board already has it
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", memo: { zoho: "2026-12-15" }, board: sched(["2026-12-20"]) }).set, undefined); // Zoho unchanged since: the board's newer date stays
});

test("no bouncing: after the board wrote Zoho, the next sync leaves it alone", () => {
  const w = pushDecision({ value: "2026-12-20", zoho: "2026-12-15", piStatus: "open" });
  assert.equal(w.write, "2026-12-20");
  assert.equal(pullDecision({ ...base, zoho: "2026-12-20", memo: { zoho: w.write }, board: sched(["2026-12-20"]) }).set, undefined);
});

test("several days keep their spacing; a time on a day stays", () => {
  assert.deepEqual(moveDays(["2026-12-10", "2026-12-11"], "2026-12-15"), ["2026-12-15", "2026-12-16"]);
  assert.deepEqual(moveDays(["2026-12-10T10:00"], "2026-12-15"), ["2026-12-15"]);
  assert.deepEqual(moveDays(["2026-12-30T09:30", "2026-12-31T09:30"], "2027-01-02"), ["2027-01-02T09:30", "2027-01-03T09:30"]);
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", memo: { zoho: "2026-12-10" }, board: sched(["2026-12-10", "2026-12-12"]) }).set, "2026-12-15,2026-12-17");
  assert.equal(firstDay(sched(["2026-12-10T10:00", "2026-12-11"])), "2026-12-10");
});

test("first run only notes; empty, void, completed and dateless drafts are left alone", () => {
  assert.deepEqual(pullDecision({ ...base, seeded: false, zoho: "2026-12-15", memo: undefined, board: sched(["2026-12-10"]) }), { note: { zoho: "2026-12-15" } });
  assert.equal(pullDecision({ ...base, zoho: "", memo: { zoho: "2026-12-10" }, board: sched(["2026-12-10"]) }).set, undefined);
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", piStatus: "void", memo: undefined, board: undefined }).set, undefined);
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", memo: { zoho: "2026-12-10" }, board: sched(["2026-12-10"], { completed: true }) }).set, undefined);
  // no date on the board yet: a draft PI, or one waiting for Mark confirmed, doesn't schedule the card
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", piStatus: "draft", memo: undefined, board: undefined }).set, undefined);
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", pendingConfirm: true, memo: undefined, board: undefined }).set, undefined);
  // ...and the date isn't noted as seen, so it comes through once the PI is confirmed (4 Dec)
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", piStatus: "draft", memo: undefined, board: undefined }).note.zoho, undefined);
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", memo: undefined, board: undefined }).set, "2026-12-15");
  // a PI in use with a date and nothing on the board: scheduled from Zoho (also from TBD)
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", memo: undefined, board: undefined }).set, "2026-12-15");
  assert.equal(pullDecision({ ...base, zoho: "2026-12-15", memo: { zoho: "" }, board: { status: "tbd", dates: [] } }).set, "2026-12-15");
  // Zoho's own dd/mm/yyyy never reaches the rules unparsed: anything not YYYY-MM-DD counts as empty
  assert.equal(pullDecision({ ...base, zoho: "15/12/2026", memo: undefined, board: undefined }).set, undefined);
});

test("board → Zoho: the first day; nothing for TBD, the same date, or a PI Zoho won't change", () => {
  assert.equal(pushDecision({ value: "2026-12-10T10:00,2026-12-11", zoho: "", piStatus: "draft" }).write, "2026-12-10");
  assert.equal(pushDecision({ value: "TBD", zoho: "", piStatus: "open" }).write, undefined);
  assert.equal(pushDecision({ value: "2026-12-10", zoho: "2026-12-10", piStatus: "open" }).write, undefined);
  for (const s of ["invoiced", "partially_invoiced", "void", "closed"]) assert.equal(pushDecision({ value: "2026-12-10", zoho: "", piStatus: s }).write, undefined);
});

test("Send login: the 'already sent' email only for a quotation that went out from Zoho", async () => {
  const { loginTemplateFor, PORTAL_TEMPLATES } = await import("@/lib/portalEmail");
  assert.equal(loginTemplateFor("sent", false), "loginsent");
  assert.equal(loginTemplateFor("accepted", false), "loginsent");
  assert.equal(loginTemplateFor("sent", true), "login"); // emailed from our Quotations page: it carried the login already
  assert.equal(loginTemplateFor("draft", false), "login"); // never sent: nothing to accept yet
  const t = PORTAL_TEMPLATES.find((x) => x.id === "loginsent")!;
  assert.match(t.body, /\{number\}/);
  assert.match(t.body, /accept/i);
});

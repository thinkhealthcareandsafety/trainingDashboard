// Accept date → Performa (owner, 12 Nov): the rules, the confirmed state, and the routes — Zoho is never reached in tests.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { PI_NEED_LABEL, acceptDefaults, editOf, fieldsFromZoho, pickedForZohoTrainer, piEmail, poPiFields, piMissing, piStatusLabel, readPiEdit, readPiEmailFields, readTrainers, trainerFromZoho, trainingNote, zohoCustomFields, zohoTrainer, zohoTrainerFor } from "@/lib/performaRules";
import { TRAINERS } from "@/lib/pipeline";
import { markConfirmed, markZohoConfirmed, propose, staffPortal, trainingsFor } from "@/lib/portalTrainings";
import { POST as tmPost, GET as tmGet } from "@/app/api/training-management/route";
import { db } from "@/lib/db";
import { resetFakeDb } from "./fakes/db";

beforeEach(() => resetFakeDb());
const RIYA = "riya@grand.com";
const proposal = { dates: [{ date: "2099-12-04", time: "10:00" }, { date: "2099-12-05", time: "" }], tentative: true, location: "The Grand · Ballroom 2", headcount: 36, at: "2026-11-12T08:00:00Z", by: RIYA };

test("defaults on Convert to PI: today's PO date, Verbal, Training, Services, Direct, the first day as Training Date, the coordinator's headcount", () => {
  const d = acceptDefaults(proposal, "2026-11-12");
  assert.deepEqual(d.fields, { poDate: "2026-11-12", trainer: "None", poNumber: "Verbal", trainingDate: "2099-12-04", leadSource: "Direct", businessType: "Services", productType: "Training", financeName: "", financePhone: "", financeEmail: "" });
  assert.equal(d.trainingQty, 36);
  assert.match(d.note, /^Training: Fri, 4 Dec 2099, 10:00 am \+ Sat, 5 Dec 2099 \(tentative\) · The Grand · Ballroom 2 · 36 people$/);
  assert.equal(acceptDefaults(null, "2026-11-12").trainingQty, null);
  assert.equal(trainingNote({ ...proposal, tentative: false }).includes("tentative"), false);
});

test("custom fields go to Zoho spelt as Zoho has them; read back trimmed-equal; empty ones left out", () => {
  const out = zohoCustomFields({ trainer: "sumit shah", productType: "Training", leadSource: "", poNumber: "Verbal" });
  assert.deepEqual(out, [
    { customfield_id: "982417000020925027", value: "Sumit Shah " },
    { customfield_id: "982417000020925143", value: "Training " },
    { customfield_id: "982417000003206201", value: "Verbal" },
  ]);
  const back = fieldsFromZoho([{ customfield_id: "982417000020925027", value: "Sumit Shah " }, { customfield_id: "982417000020925037", value: "2099-12-04" }]);
  assert.equal(back.trainer, "Sumit Shah ");
  assert.equal(back.trainingDate, "2099-12-04");
  assert.equal(back.poNumber, "");
});

test("an edit is checked: PO date required, dropdowns from the list, dates as dates, quantities above 0", () => {
  const good = { date: "2026-11-12", shipmentDate: "", notes: "n", fields: { poDate: "2026-11-12", trainer: "Other", trainingDate: "2099-12-04", financeName: "Test Person", financePhone: "+91 90000 00000", financeEmail: "finance@example.com" }, lines: [{ lineItemId: "123", description: "d", qty: 36, rate: 1500 }] };
  const r = readPiEdit(good);
  assert.ok(!("error" in r) && r.lines[0].qty === 36);
  const err = (patch: object) => (readPiEdit({ ...good, ...patch }) as { error: string }).error;
  assert.match(err({ fields: { ...good.fields, poDate: "" } }), /required/);
  assert.match(err({ fields: { ...good.fields, trainer: "Nobody" } }), /from the list/);
  assert.match(err({ fields: { ...good.fields, trainingDate: "4 Dec" } }), /pick a date/);
  assert.match(err({ lines: [{ lineItemId: "123", qty: 0, rate: 1 }] }), /more than 0/);
  assert.match(err({ lines: [{ lineItemId: "x", qty: 1, rate: 1 }] }), /Reopen/);
  assert.match(err({ lines: [] }), /needs its lines/);
  // The finance person (owner, 2 Dec): required in Zoho; number and email checked.
  assert.match(err({ fields: { ...good.fields, financeName: "" } }), /Finance Person's Name is required/);
  assert.match(err({ fields: { ...good.fields, financePhone: "call me" } }), /Number doesn't look right/);
  assert.match(err({ fields: { ...good.fields, financeEmail: "nope" } }), /Email doesn't look right/);
});

test("the Performa email fills in the training", () => {
  const m = piEmail({ subject: "Performa {number} · {training}", body: "{hi}\n\n[On: {dates}\n][At: {location}\n]{sign}" }, { name: "Riya Mehta", number: "Performa-25-1", quote: "QT-1", training: "CPR", dates: "Fri, 4 Dec", location: "", people: "36", total: "₹1", sign: "Warm regards" });
  assert.equal(m.subject, "Performa Performa-25-1 · CPR");
  assert.equal(m.text, "Dear Riya,\n\nOn: Fri, 4 Dec\nWarm regards");
});

const seed = async () => {
  const d = await db();
  await d.collection<{ _id: string; items: object[] }>("kv").replaceOne({ _id: "zoho_items" }, { items: [{ id: "cpr", name: "CPR Training (I)", identifier: "Training Services" }] }, { upsert: true });
  await d.collection<{ _id: string } & Record<string, unknown>>("zohoDocs").insertOne({ _id: "estimates:1", kind: "estimates", training: true, doc: { estimate_id: "1", estimate_number: "QT-1", status: "sent", date: "2026-11-01", customer_name: "The Grand", customer_id: "77", line_items: [{ item_id: "cpr", name: "CPR Training (I)", quantity: 40, rate: 1500, item_total: 60000 }] } });
  await d.collection<{ _id: string } & Record<string, unknown>>("portalTrainings").insertOne({ _id: "1", customerId: "77", coordinator: { name: "Riya Mehta", email: RIYA, phone: "9800000000" } });
};
const ashish = { "x-test-member": JSON.stringify({ id: "ashish", name: "Ashish" }), "content-type": "application/json" };
const post = (body: object) => tmPost(new Request("http://x/api/training-management", { method: "POST", headers: ashish, body: JSON.stringify(body) }));

test("Convert to PI fixes the date (portal still Accepted, Trainings: Performa draft); Mark confirmed stamps Confirmed", async () => {
  await seed();
  assert.ok("proposal" in (await propose(RIYA, "1", proposal)));
  await markConfirmed("1", { at: "2026-11-12T10:00:00Z", by: "Ashish", salesorderId: "999", number: "Performa-25-1" });
  let [t] = await trainingsFor(RIYA);
  assert.equal(t.stamp, "Accepted");
  assert.equal(t.confirmedAt, null);
  assert.equal(t.locked, true);
  assert.equal(((await propose(RIYA, "1", { ...proposal, headcount: 30 })) as { status: number }).status, 409);
  assert.equal((await staffPortal(["1"])).get("1")?.status, "Performa draft");
  const at = await markZohoConfirmed("1", "Ashish");
  assert.equal(await markZohoConfirmed("1", "Shikha"), at); // kept from the first time
  [t] = await trainingsFor(RIYA);
  assert.equal(t.stamp, "Confirmed");
  assert.equal(t.confirmedAt, at);
  assert.equal((await staffPortal(["1"])).get("1")?.status, "Confirmed");
  assert.equal((await staffPortal(["1"])).get("1")?.confirmed?.zohoBy, "Ashish");
});

test("routes: Accept needs a proposal and makes nothing when Zoho can't be reached; no Performa yet → 404; email only from the live site", async () => {
  await seed();
  assert.equal((await post({ action: "accept", id: "1" })).status, 400);
  await propose(RIYA, "1", proposal);
  // No finance person known for the customer (owner, 2 Dec): the box is asked for, nothing reaches Zoho.
  const ask = await post({ action: "accept", id: "1" });
  assert.equal(ask.status, 409);
  assert.equal((await ask.json()).needFinance, true);
  // A half-typed one is refused the same way, with why.
  assert.match((await (await post({ action: "accept", id: "1", finance: { name: "Test Person", phone: "", email: "" } })).json()).error, /number/);
  // Tests never reach Zoho: Accept fails safely and the training is not marked confirmed.
  assert.equal((await post({ action: "accept", id: "1", finance: { name: "Test Person", phone: "+91 90000 00000", email: "finance@example.com" } })).status, 502);
  assert.equal((await staffPortal(["1"])).get("1")?.status, "Accepted");
  assert.equal((await post({ action: "pisave", id: "1", edit: {} })).status, 404);
  assert.equal((await tmGet(new Request("http://x/api/training-management?pi=1", { headers: ashish }))).status, 404);
  await markConfirmed("1", { at: "2026-11-12T10:00:00Z", by: "Ashish", salesorderId: "999", number: "Performa-25-1" });
  assert.equal((await post({ action: "piemail", id: "1", to: RIYA, subject: "s", text: "t" })).status, 409);
  assert.equal((await post({ action: "accept", id: "1" })).status, 409);
});

test("Mark confirmed: needs a Performa; '& send email' only from the live site; Zoho unreachable → not marked, nothing on the board", async () => {
  await seed();
  await propose(RIYA, "1", proposal);
  assert.equal((await post({ action: "piconfirm", id: "1" })).status, 404);
  await markConfirmed("1", { at: "2026-11-12T10:00:00Z", by: "Ashish", salesorderId: "999", number: "Performa-25-1" });
  assert.equal((await post({ action: "piconfirm", id: "1", send: true, to: RIYA, subject: "s", text: "t" })).status, 409);
  // No trainers: refused before anything reaches Zoho (owner, 13 Nov).
  assert.match(await (await post({ action: "piconfirm", id: "1" })).text(), /Pick the trainers first/);
  // Tests never reach Zoho: the status change fails, so the portal isn't stamped and no board entry is written.
  assert.equal((await post({ action: "piconfirm", id: "1", trainers: ["Sumit A Shah"] })).status, 502);
  assert.equal((await staffPortal(["1"])).get("1")?.status, "Performa draft");
  assert.equal(await (await db()).collection("cardEvents").countDocuments({}), 0);
});

test("the email fields are checked before anything is sent", () => {
  assert.deepEqual(readPiEmailFields({ to: "A@x.com; b@y.com", cc: "b@y.com, c@z.com", subject: " Hi ", text: "Body" }), { to: ["a@x.com", "b@y.com"], cc: ["c@z.com"], subject: "Hi", text: "Body" });
  assert.match((readPiEmailFields({ to: "", subject: "s", text: "t" }) as { error: string }).error, /who it goes to/);
  assert.match((readPiEmailFields({ to: "nope", subject: "s", text: "t" }) as { error: string }).error, /doesn't look like an email/);
  assert.match((readPiEmailFields({ to: "a@x.com", subject: "", text: "t" }) as { error: string }).error, /subject/);
  assert.equal(piStatusLabel("open"), "Confirmed");
  assert.equal(piStatusLabel("draft"), "Draft");
  assert.equal(piStatusLabel("partially_invoiced"), "Partially invoiced");
});

test("trainers before Mark confirmed: at least one, no repeats; Zoho's Trainer Name is the first as Zoho spells them, else Other", () => {
  assert.deepEqual(readTrainers([" Sumit A Shah ", "sumit a shah", "Ravi (external)"]), ["Sumit A Shah", "Ravi (external)"]);
  assert.match((readTrainers([]) as { error: string }).error, /Pick the trainers/);
  assert.match((readTrainers("x") as { error: string }).error, /Pick the trainers/);
  assert.equal(zohoTrainer(["Sumit A Shah", "Shikha Dixit"]), "Sumit Shah ");
  assert.equal(zohoTrainer(["Shikha Dixit"]), "Shikha Dixit");
  assert.equal(zohoTrainer(["Ravi Kumar"]), "Other ");
  // Owner, 16 Nov: the first who is one of ours, in any position; nobody of ours → Other.
  assert.equal(zohoTrainer(["Ravi Kumar", "Shikha Dixit", "Sumit A Shah"]), "Shikha Dixit");
  assert.equal(zohoTrainer(["Ravi Kumar", "Neha"]), "Other ");
  assert.equal(zohoTrainer([]), "Other ");
  const d = { salesorderId: "1", number: "P", status: "draft", reference: "", date: "2026-11-13", shipmentDate: "", paymentTerms: "", salesperson: "", customer: "", notes: "n", total: 0,
    fields: { poDate: "2026-11-13", trainer: " None", poNumber: "Verbal", trainingDate: "", leadSource: "Direct ", businessType: "Services", productType: "Training ", financeName: "Test Person", financePhone: "+91 90000 00000", financeEmail: "finance@example.com" },
    lines: [{ lineItemId: "9", itemId: "cpr", name: "CPR", description: "d", qty: 15, rate: 0, training: true }] };
  const e = editOf(d, { trainer: zohoTrainer(["Ashish Dalal"]) });
  assert.equal(e.fields.trainer, "Ashish Dalal");
  assert.ok(!("error" in readPiEdit(e))); // a full, valid save of the draft as Zoho has it
});

test("a Performa deleted in Zoho: the training goes back to Accepted (portal unlocked, no Confirmed stamp), kept in history", async () => {
  const { unconfirm } = await import("@/lib/portalTrainings");
  const { goneInZoho } = await import("@/lib/writeThrough");
  assert.equal(goneInZoho(new Error("Zoho Books: Sales Order does not exist.")), true);
  assert.equal(goneInZoho(new Error("Zoho Books: Invalid value passed for Trainer Name")), false);
  await seed();
  await propose(RIYA, "1", proposal);
  await markConfirmed("1", { at: "2026-11-12T10:00:00Z", by: "Ashish", salesorderId: "999", number: "Performa-25-1" });
  await markZohoConfirmed("1", "Ashish");
  assert.equal((await unconfirm("1", "deleted in Zoho"))?.number, "Performa-25-1");
  const [t] = await trainingsFor(RIYA);
  assert.deepEqual([t.stamp, t.locked, t.confirmedAt], ["Accepted", false, null]);
  assert.equal((await staffPortal(["1"])).get("1")?.status, "Accepted");
  assert.ok("proposal" in (await propose(RIYA, "1", { ...proposal, headcount: 30 }))); // the date can change again
  const doc = await (await db()).collection<{ _id: string; confirmedHistory?: { number: string; why: string }[] }>("portalTrainings").findOne({ _id: "1" });
  assert.deepEqual(doc?.confirmedHistory?.map((h) => [h.number, h.why]), [["Performa-25-1", "deleted in Zoho"]]);
  assert.equal(await unconfirm("1", "again"), null);
});

test("the Performa's Trainer Name and the Trainers picker follow each other (owner, 14 Nov)", () => {
  // Zoho's option → the picker's name: ours by first name, else Zoho's own (trimmed); None / Other / empty → nobody
  assert.equal(trainerFromZoho("Sumit Shah ", TRAINERS), "Sumit A Shah");
  assert.equal(trainerFromZoho("Ashish Dalal", TRAINERS), "Ashish Dalal");
  assert.equal(trainerFromZoho(" Baiju Stephen", TRAINERS), "Baiju Stephen");
  assert.equal(trainerFromZoho(" None", TRAINERS), null);
  assert.equal(trainerFromZoho("Other ", TRAINERS), null);
  assert.equal(trainerFromZoho("", TRAINERS), null);
  // dropdown → picker: the chosen one goes first; switching replaces the one the dropdown had put first; others stay
  assert.deepEqual(pickedForZohoTrainer([], " None", "Ashish Dalal", TRAINERS), ["Ashish Dalal"]);
  assert.deepEqual(pickedForZohoTrainer(["Ashish Dalal", "Sumit A Shah"], "Ashish Dalal", "Shikha Dixit", TRAINERS), ["Shikha Dixit", "Sumit A Shah"]);
  assert.deepEqual(pickedForZohoTrainer(["Sumit A Shah", "Shikha Dixit"], " None", "Shikha Dixit", TRAINERS), ["Shikha Dixit", "Sumit A Shah"]); // no repeat
  assert.deepEqual(pickedForZohoTrainer(["Ravi Kumar"], "Other ", "Ashish Dalal", TRAINERS), ["Ashish Dalal", "Ravi Kumar"]); // a typed name isn't the dropdown's
  assert.deepEqual(pickedForZohoTrainer(["Ashish Dalal"], "Ashish Dalal", " None", TRAINERS), ["Ashish Dalal"]); // None / Other leave the picker
  assert.deepEqual(pickedForZohoTrainer(["Ashish Dalal"], "Ashish Dalal", "Other ", TRAINERS), ["Ashish Dalal"]);
  // picker → dropdown: the first picked, "Other" for a name Zoho doesn't list, None for nobody
  assert.equal(zohoTrainerFor(["Shikha Dixit", "Sumit A Shah"]), "Shikha Dixit");
  assert.equal(zohoTrainerFor(["Baiju Stephen"]), " Baiju Stephen");
  assert.equal(zohoTrainerFor(["Ravi Kumar"]), "Other ");
  assert.equal(zohoTrainerFor(["Ravi Kumar", "Baiju Stephen"]), " Baiju Stephen");
  assert.equal(zohoTrainerFor([]), " None");
  // round trip: what the dropdown puts in the picker gives the same dropdown back
  for (const o of ["Sumit Shah ", "Ashish Dalal", " Baiju Stephen", "Shikha Dixit", "Priyanka "]) assert.equal(zohoTrainerFor(pickedForZohoTrainer([], " None", o, TRAINERS)), o);
});

test("Mark confirmed's guide: what's still needed, in page order; the email's fields only when sending (owner, 16 Nov)", () => {
  const d = { date: "2026-11-16", fields: { poDate: "2026-11-16", financeName: "Test Person", financePhone: "+91 90000 00000", financeEmail: "finance@example.com" } };
  assert.deepEqual(piMissing(d, ["Sumit Shah"]), []);
  assert.deepEqual(piMissing({ date: "", fields: { poDate: " " } }, []), ["date", "poDate", "finance", "trainers"]);
  assert.deepEqual(piMissing({ date: "2026-11-16", fields: { poDate: "2026-11-16", financeName: "A" } }, ["Sumit Shah"]), ["finance"]);
  assert.deepEqual(piMissing(d, ["Sumit Shah"], { to: [], subject: " ", text: "Hi" }), ["to", "subject"]);
  assert.deepEqual(piMissing(d, [], { to: ["a@b.in"], subject: "S", text: "" }), ["trainers", "text"]);
  assert.equal(PI_NEED_LABEL.poDate, "Purchase Order Date");
});

test("a PI from a PO takes the quote's product type and its own business type, never Training without a date", () => {
  const base = acceptDefaults(null, "2026-12-04", { name: "Made Up", phone: "9000000000", email: "made.up@example.com" }).fields;
  const goods = poPiFields(base, "SAFETY Supplies", 0, 1);
  assert.equal(goods.productType, "SAFETY Supplies");
  assert.equal(goods.businessType, "Products");
  assert.equal(goods.poNumber, "");
  assert.equal(goods.trainingDate, "");
  assert.equal(goods.financeName, "Made Up");
  assert.equal(poPiFields(base, "AED Accessories ", 0, 2).productType, "AED Accessories"); // Zoho's stray spaces don't matter
  assert.equal(poPiFields(base, "Sales", 0, 1).productType, "Other"); // a quote option the PI doesn't have
  assert.equal(poPiFields(base, "", 0, 1).productType, "Other");
  assert.equal(poPiFields(base, "AED", 1, 2).businessType, "Both");
  assert.equal(poPiFields(base, "AED", 2, 2).businessType, "Services");
  // what goes to Zoho: the PI's own option spelling, no PO number / training date fields
  const z = zohoCustomFields(goods);
  assert.ok(z.some((f) => f.value === "SAFETY Supplies"));
  assert.ok(!z.some((f) => f.value === "Verbal" || f.value === "Training "));
});

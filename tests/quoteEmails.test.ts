// Quotation email templates (src/lib/quoteEmails.ts): items → topics, names filled in, templates, HTML.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMPLATES, TOPICS, TOPIC_EXTRAS, brandsOf, buildQuoteEmail, itemTable, listNames, mergeCc, signature, suggestTemplate, textToHtml, topicOf, topicsOf, splitZiaReply, splitZiaPrices, ziaBrief, ziaEmail, ziaEmailHtml, ziaPricesByItem, percentChange, ziaPrompt } from "@/lib/quoteEmails";

const base = { company: "Tata Motors", contact: "Mr. Rajesh Kumar", number: "QT-001234", total: 185000, expiry: "2026-12-03", salesperson: "Pranjal" };

test("items go to the right topic, loose identifiers included", () => {
  assert.equal(topicOf("Zoll AED Plus", "All AEDs"), "aed");
  assert.equal(topicOf("Defibtch Lifeline AED Trainer DCF-E350T", "All AEDs"), "trainingKit");
  assert.equal(topicOf("AED Rental", "All AEDs"), "aedRental");
  assert.equal(topicOf("AED 7000 Compatible pads OBS", "General Safety"), "aedPads");
  assert.equal(topicOf("AED SMARTX 1 Year License", "General Safety"), "aedSoftware");
  assert.equal(topicOf("AED Empty Case FRX", "AED Accessories"), "aedCabinet");
  assert.equal(topicOf("THCAS CPR Training 2026 (I)", "Training Services"), "trainingCpr");
  assert.equal(topicOf("Basic First Aid Training", "Training Services"), "trainingFirstAid");
  assert.equal(topicOf("Fire Safety and Evacuation Training", "Training Services"), "trainingFire");
  assert.equal(topicOf("ABC Fire Extinguisher 6 kg", "Fire Safety"), "fireExtinguisher");
  assert.equal(topicOf("First Aid Kit Large", "Medical Safety"), "firstAidKit");
  assert.equal(topicOf("Breath Analyser BA100", "General Safety"), "breathAnalyser");
  assert.equal(topicOf("Courier Charges", null), "charges");
  assert.equal(topicOf("Corporate Training", "Training Equipment"), "training");
  assert.equal(topicOf("Car Fire Blanket 9X6 M", "Fire Blankets"), "fireBlanket");
  assert.equal(topicOf("Burn Cream SSDEE 15 gm", "Medical Safety"), "trauma");
  assert.equal(topicOf("Bubble Roll", null), "general");
});

test("names and brands", () => {
  assert.equal(listNames(["A"]), "A");
  assert.equal(listNames(["A", "B", "A"]), "A and B");
  assert.equal(listNames(["A", "B", "C"]), "A, B and C");
  assert.equal(listNames(["A", "B", "C", "D", "E"]), "A, B, C and 2 more");
  assert.deepEqual(brandsOf(["Philips HeartStart FRx", "Zoll AED Plus", "Defibtch Lifeline"]), ["Philips", "Zoll", "Defibtech"]);
});

test("an AED + training quote names the models and the training, in order", () => {
  const lines = [
    { name: "THCAS CPR Training 2026 (I)", qty: 1, group: "Training Services" },
    { name: "Zoll AED Plus", qty: 2, group: "All AEDs" },
  ];
  assert.deepEqual(topicsOf(lines).map((t) => t.id), ["aed", "trainingCpr"]);
  const e = buildQuoteEmail("new", { ...base, lines });
  assert.equal(e.subject, "Quotation QT-001234 for Tata Motors: Zoll AED + CPR and AED training");
  assert.match(e.text, /^Hi Rajesh,/);
  assert.match(e.text, /Zoll AED Plus/);
  assert.match(e.text, /manikins|compressions/);
  assert.doesNotMatch(e.text, /we can also train your team/); // training is already on the quote
  assert.match(e.text, /₹1,85,000 including GST/);
  assert.match(e.text, /3 December 2026/);
  assert.match(e.text, /Warm regards,\nPranjal\nTHINK HEALTH CARE AND SAFETY\n/);
  assert.match(e.text, /CPR AED FIRST AID Training- https:\/\/www\.thinkhealth\.in\/trainings$/);
});

test("switched-off topics leave no gap; formal lists the items; pads only → repeat order", () => {
  const lines = [{ name: "Defibtech Pad DDP100", qty: 4, group: "AED Pads" }];
  assert.equal(suggestTemplate(lines), "repeat");
  const off = buildQuoteEmail("new", { ...base, lines }, ["aedPads"]);
  assert.doesNotMatch(off.text, /\n\n\n/);
  assert.doesNotMatch(off.text, /used once/);
  const formal = buildQuoteEmail("formal", { ...base, contact: null, lines });
  assert.match(formal.text, /^Dear Sir \/ Madam,/);
  assert.match(formal.html, /<td[^>]*>Defibtech Pad DDP100<\/td>/);
  assert.doesNotMatch(formal.html, /• /);
  assert.match(formal.text, /Yours sincerely,\nPranjal\n/);
  assert.equal(buildQuoteEmail("short", { ...base, contact: null, lines }).text.split("\n")[0], "Hello,");
});

test("text becomes safe HTML paragraphs", () => {
  assert.equal(textToHtml("Hi <b>,\n\nLine 1\nLine 2"), "<p style=\"margin:0 0 1em\">Hi &lt;b&gt;,</p><p style=\"margin:0 0 1em\">Line 1<br>Line 2</p>");
});

test("a number that already says Quotation isn't doubled, in any template", () => {
  const lines = [{ name: "3D AED Signage", qty: 1, group: "AED Accessories" }];
  for (const t of TEMPLATES) {
    const { subject, text } = buildQuoteEmail(t.id, { ...base, number: "Quotation-24-002753", lines });
    assert.doesNotMatch(`${subject}\n${text}`, /quotation quotation/i, t.id);
    assert.match(subject, /Quotation-24-002753 for Tata Motors/, t.id);
    assert.match(text, /Quotation-24-002753/, t.id);
  }
});

test("every template carries the whole signature, and its web addresses are links", () => {
  const lines = [{ name: "Zoll AED Plus", qty: 1, group: "All AEDs" }];
  for (const t of TEMPLATES) {
    const { text } = buildQuoteEmail(t.id, { ...base, signer: "Ashish Dalal", lines });
    if (t.id === "formal") assert.ok(text.endsWith(signature("Ashish Dalal")), t.id); // "Yours sincerely," instead of "Warm regards,"
    else assert.ok(text.endsWith(`Warm regards,\n${signature("Ashish Dalal")}`), t.id);
  }
  const html = textToHtml(signature("Sumit A Shah"));
  assert.match(html, /<a href="https:\/\/www\.thinkhealth\.in\/Profile">www\.thinkhealth\.in\/Profile<\/a>/);
  assert.match(html, /<a href="https:\/\/www\.thinkhealth\.in\/trainings">https:\/\/www\.thinkhealth\.in\/trainings<\/a>/);
});

const cells = (html: string) => [...html.matchAll(/<t[dh](?: [^>]*)?>(.*?)<\/t[dh]>/g)].map((m) => m[1]);
const aed = { name: "Zoll <AED>", qty: 2, group: "All AEDs", rate: 100000, gst: 18 };

test("the item table: rate as %, line total with GST, Zoho's grand total last", () => {
  assert.deepEqual(cells(itemTable([aed], 236000)), ["Item name", "Unit price", "Quantity", "GST", "Total price", "Zoll &lt;AED&gt;", "₹1,00,000", "2", "18%", "₹2,36,000", "Total", "₹2,36,000"]);
});

test("the item table adds up: unknown GST shows — and adds none, a discount gets its own row, ₹1 of rounding doesn't", () => {
  const unknown = cells(itemTable([{ ...aed, gst: null }], 200000));
  assert.deepEqual(unknown.slice(5, 10), ["Zoll &lt;AED&gt;", "₹1,00,000", "2", "—", "₹2,00,000"]);
  assert.equal(unknown.length, 12);
  assert.deepEqual(cells(itemTable([aed], 226000)).slice(10), ["Discount / shipping / adjustment", "−₹10,000", "Total", "₹2,26,000"]);
  assert.deepEqual(cells(itemTable([aed], 238000)).slice(10), ["Discount / shipping / adjustment", "₹2,000", "Total", "₹2,38,000"]);
  assert.equal(cells(itemTable([aed], 236000.6)).length, 12);
});

test("every template has the table right after its opening, and it isn't in the plain text", () => {
  for (const t of TEMPLATES) {
    const { html, text } = buildQuoteEmail(t.id, { ...base, lines: [aed] });
    assert.equal(html.match(/<table/g)?.length, 1, t.id);
    assert.ok(html.indexOf("<table") < html.indexOf("Warm regards") || t.id === "formal", t.id);
    assert.ok(html.indexOf("attached") < html.indexOf("<table"), t.id);
    assert.doesNotMatch(`${html}${text}`, /\[\[/, t.id);
    assert.doesNotMatch(text, /<table/, t.id);
  }
  assert.doesNotMatch(buildQuoteEmail("new", { ...base, lines: [] }).html, /<table|\[\[/); // nothing on the quote: no table
});

test("Zia's email: the words, the table, then the sign-off and the sender's signature", () => {
  const q = { ...base, signer: "Ashish Dalal", total: 236000, lines: [aed] };
  const html = ziaEmailHtml("Hi Rajesh,\n\nHere it is.\n\nWarm regards,", q);
  assert.ok(html.indexOf("Here it is") < html.indexOf("<table"));
  assert.ok(html.indexOf("</table>") < html.indexOf("Warm regards,<br>Ashish Dalal"));
  assert.equal(html.match(/Warm regards/g)?.length, 1);
  assert.match(ziaEmailHtml("Hi,\n\nHere it is.", q), /<\/table><p[^>]*>Warm regards,<br>Ashish Dalal/); // no sign-off from Zia: ours
  assert.match(ziaEmailHtml("Hi,\n\nThanks,", q), /<\/table><p[^>]*>Thanks,<br>Ashish Dalal/); // its own one stays
  assert.match(ziaPrompt("", q), /Don't write a table/);
});

test("Zia's email: changed prices rebuild the table; Zia's own name / signature is dropped for the sender's", () => {
  const tape = { name: "Floor Tape", qty: 1, group: null, rate: 1325, gst: 18 };
  const q = { ...base, signer: "Ashish Dalal", total: 1563.5, lines: [tape] };
  const reply = "Dear Sir,\n\nPlease find our revised offer.\n\nWarm regards,\nSumit A Shah\nThink Health Care and Safety\n\nPRICES\n1 | 1 | 1391.25";
  const r = ziaEmail(reply, q);
  assert.equal(r.changed, true);
  assert.match(r.html, /₹1,391\.25/); // the new unit price
  assert.match(r.html, /₹1,641\.68/); // 1391.25 × 1.18, worked out here
  assert.doesNotMatch(r.html, /PRICES|Sumit A Shah|1,563/);
  assert.equal(r.html.match(/Warm regards/g)?.length, 1);
  assert.ok(r.html.indexOf("</table>") < r.html.indexOf("Warm regards,<br>Ashish Dalal"));
  // unchanged prices, or no block at all: the quote's table as it is
  assert.equal(ziaEmail("Hi,\n\nWarm regards,\n\nPRICES\n1 | 1 | 1325", q).changed, false);
  assert.equal(ziaEmail("Hi,\n\nWarm regards,", q).changed, false);
  // a quantity change, markdown and ₹ in the block
  const two = ziaEmail("Hi,\n\nRegards,\n\n**PRICES:**\n1. | 2 | ₹1,325", q);
  assert.equal(two.changed, true);
  assert.match(two.html, /₹3,127/);
  // Zia gets each line's price and GST, and is told to send the block back
  const p = ziaPrompt("5% more", q);
  assert.match(p, /1\. Floor Tape × 1, ₹1,325 each before GST, GST 18%/);
  assert.match(p, /PRICES/);
  assert.equal(splitZiaPrices("Hi\n\nWarm regards,").prices.size, 0);
});

test("Zia's live answer (4 Dec): lines numbered 1 and 1, and a wrong 5% sum — the table is still right", () => {
  const q = { ...base, total: 5380.8, lines: [{ name: "Test Kit", qty: 2, group: null, rate: 295, gst: 12 }, { name: "AED Pads", qty: 1, group: null, rate: 4000, gst: 18 }] };
  const reply = "Dear Sir,\n\nAdjusted as requested.\n\nWarm regards,\n\nPRICES\n1 | 2 | 354.63\n1 | 1 | 4200.00";
  const r = ziaEmail(reply, q, {}, "make all prices 5% more");
  assert.match(r.html, /₹309\.75/); // 295 + 5%, not Zia's 354.63
  assert.match(r.html, /₹4,200/);
  assert.doesNotMatch(r.html, /354\.63/);
  assert.match(r.html, /₹5,649\.84/); // 5380.8 + (619.5 × 1.12 − 590 × 1.12) + (4200 − 4000) × 1.18
  // Without a percentage in the request, Zia's prices are used — still on the right items.
  assert.match(ziaEmail(reply, q).html, /₹354\.63[\s\S]*₹4,200/);
});

test("which item each PRICES line is for", () => {
  const l = (n: number, rate = 1) => ({ n, qty: 1, rate });
  assert.deepEqual([...ziaPricesByItem([l(2, 5), l(1, 4)], 2)].sort(), [[1, l(1, 4)], [2, l(2, 5)]]); // proper numbers
  assert.deepEqual([...ziaPricesByItem([l(1, 4), l(1, 5)], 2)], [[1, l(1, 4)], [2, l(1, 5)]]); // repeated: in order
  assert.equal(ziaPricesByItem([l(1), l(1), l(1)], 2).size, 0); // makes no sense: none
  assert.deepEqual([...ziaPricesByItem([l(2, 9)], 3)], [[2, l(2, 9)]]); // just one item changed
  assert.equal(ziaPricesByItem([l(4)], 3).size, 0);
});

test("the percentage asked for", () => {
  assert.equal(percentChange("make all prices 5% more"), 5);
  assert.equal(percentChange("Give them a 10% discount"), -10);
  assert.equal(percentChange("increase AED pads by 7.5 percent"), 7.5);
  assert.equal(percentChange("reduce by 3%"), -3);
  assert.equal(percentChange("a warm friendly email"), null);
  assert.equal(percentChange("5% more on pads and 10% off kits"), null); // two different ones
  assert.equal(percentChange("5% on pads"), null); // no direction
});

const DASH = /[—–]|\w-\w| - /;
test("no dash or hyphen in our own words, in any template or paragraph; the signature stays word for word", () => {
  const lines = [["Zoll AED Plus", "All AEDs"], ["AED Rental", "All AEDs"], ["AED Pads", "AED Pads"], ["AED Battery", "AED Batteries"], ["AED Cabinet", "AED Cabinet"], ["AED SMARTX License", "General Safety"],
    ["CPR Training", "Training Services"], ["Manikin", "Training Equipment"], ["Extinguisher", "Fire Safety"], ["Car Blanket", "Fire Blankets"], ["Burn Cream", "Medical Safety"], ["Stretcher", "Evacuation"],
    ["Gloves", "PPE"], ["Camera", "Security Equipment"], ["Cone", "Road Safety"], ["Ring Buoy", "Pool Safety"], ["Bubble Roll", null],
    ["Calibration of AED", null], ["First Aid Training", "Training Services"], ["Fire Safety Training", "Training Services"], ["Emergency Response Training", "Training Services"],
    ["Stress Management Training", "Training Services"], ["Fire Extinguisher 4 kg", null], ["Fire Hose Nozzle", null], ["Smoke Hood", null], ["First Aid Kit", null],
    ["BP Machine", null], ["Ambulance on hire", null], ["Spill Kit", null], ["Breath Analyser", null], ["Metal Detector", null], ["Lockout Hasp", null],
    ["Walkie Talkie", null], ["Exit Signage", null], ["Courier Charges", null], ["Corporate Training", "Training Equipment"], ["Fire Alarm Panel", "Fire Safety"]].map(([name, group]) => ({ name: name as string, qty: 1, group }));
  assert.equal(topicsOf(lines).length, TOPICS.length); // every paragraph
  // Every version of every template and paragraph: the raw texts, and a dozen quote numbers that pick different ones.
  for (const x of [...TEMPLATES.flatMap((t) => [t.subject, t.body]), ...TOPICS.map((t) => t.text), ...TOPIC_EXTRAS.map((t) => t.text)])
    assert.doesNotMatch(x, DASH, x.slice(0, 60));
  for (const t of TEMPLATES) for (let n = 1; n <= 12; n++) {
    const { subject, text } = buildQuoteEmail(t.id, { ...base, number: "QT" + n, signer: "Ashish Dalal", lines });
    const ours = `${subject}\n${text.replace(signature("Ashish Dalal"), "")}`;
    assert.doesNotMatch(ours, DASH, t.id);
  }
  assert.match(ziaPrompt("", { ...base, lines }), /Don't use dashes/);
});

test("the signature is the sender's: first line their name, Proprietor only for Sumit, the rest unchanged", () => {
  for (const n of ["Ashish Dalal", "Pranjal Nikalje", "Shikha Dixit", "Nikita Shah"]) {
    const s = signature(n).split("\n");
    assert.equal(s[0], n);
    assert.equal(s[1], "THINK HEALTH CARE AND SAFETY");
    assert.ok(!signature(n).includes("Proprietor"));
  }
  assert.deepEqual(signature("Sumit A Shah").split("\n").slice(0, 3), ["Sumit A Shah", "Proprietor", "THINK HEALTH CARE AND SAFETY"]);
  assert.match(signature("Ashish Dalal"), /9823101908 \/ 9356080806 \/ 8007000884/);
  assert.match(signature("Ashish Dalal"), /9823101908\/ 8007700006\/ 9356080806/);
  assert.equal(signature(null).split("\n")[0], "THINK HEALTH CARE AND SAFETY"); // nobody to name
  // Admin sends no signer: the quote's Sales person signs.
  const lines = [{ name: "Zoll AED Plus", qty: 1, group: "All AEDs" }];
  assert.match(buildQuoteEmail("new", { ...base, salesperson: "Pranjal Nikalje", lines }).text, /Warm regards,\nPranjal Nikalje\nTHINK HEALTH/);
  assert.match(buildQuoteEmail("new", { ...base, salesperson: "Pranjal Nikalje", signer: "Ashish Dalal", lines }).text, /Warm regards,\nAshish Dalal\nTHINK HEALTH/);
});

test("Cc: always sales@ only (owner, 16 Nov: not sshah@), each address once, none already in To", () => {
  assert.deepEqual(mergeCc(["a@x.in"], []), ["sales@thinkhealth.in"]);
  assert.deepEqual(mergeCc(["a@x.in"], ["b@x.in", "SALES@thinkhealth.in", "b@x.in"]), ["sales@thinkhealth.in", "b@x.in"]);
  assert.deepEqual(mergeCc(["sales@thinkhealth.in"], []), []);
  assert.deepEqual(mergeCc(["a@x.in"], ["sshah@thinkhealth.in"]), ["sales@thinkhealth.in", "sshah@thinkhealth.in"]); // typed in by hand: kept
});

test("the Zia brief carries the request, items, total and the quote number in its subject", () => {
  const b = ziaBrief("AED email, mention <warranty>", { ...base, lines: [{ name: "Zoll AED Plus", qty: 2, group: "All AEDs" }] });
  assert.equal(b.subject, "Zia · QT-001234 · Tata Motors");
  assert.match(b.html, /What to write: AED email, mention &lt;warranty&gt;/);
  assert.match(b.html, /1. Zoll AED Plus × 2<br>/);
  assert.match(b.html, /₹1,85,000 including GST/);
});

test("the Flow prompt asks for the email only; Zia's reply splits into subject and text", () => {
  const p = ziaPrompt("short and friendly", { ...base, lines: [{ name: "AED Wall Cabinet", qty: 1, group: "AED Cabinet" }] });
  assert.match(p, /^Write a quotation email/);
  assert.match(p, /What to write: short and friendly/);
  assert.deepEqual(splitZiaReply("Subject: Your AED cabinet quote\n\nHi Rajesh,\n\nThanks."), { subject: "Your AED cabinet quote", text: "Hi Rajesh,\n\nThanks." });
  assert.deepEqual(splitZiaReply("**Subject:** Quote\nHi"), { subject: "Quote", text: "Hi" });
  assert.deepEqual(splitZiaReply("Hi Rajesh,\r\nThanks."), { subject: null, text: "Hi Rajesh,\nThanks." });
});

test("the fixed Cc addresses are ticked by default; an unticked one stays off (owner, 11 Nov)", () => {
  assert.deepEqual(mergeCc(["a@x.com"], ["b@x.com"]), ["sales@thinkhealth.in", "b@x.com"]);
  assert.deepEqual(mergeCc(["a@x.com"], ["b@x.com"], ["Sales@thinkhealth.in"]), ["b@x.com"]);
});

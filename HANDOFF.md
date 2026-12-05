# Handoff — ThinkHealth Training Dashboard

## Next session starts here (written Sat 5 Dec 2026, end of session 47)

_Who's typing: usually **Jasmeet Singh** (he/him) — "me" = Jasmeet; owner is Sumit. Rules unchanged: push only on
"push"; short plain replies; no secrets printed; no test data in cardEvents; repo PUBLIC (made-up data only in
code/tests); Ctrl+Shift+R after a code push; patch with Edit / split-join (never .replace() with code); read-only
scripts from the scratchpad with .env.local; keep-warm stays Mongo-only; any salesDocs write bumps "local". Any delete or
write to live Zoho / Mongo: list it and ask first. "Write a message" = the Zoho Sprints block, every line [Jasmeet]._

**State:** all code pushed and live (last code `a4c8b30`; 534 tests, tsc, build pass). Last HANDOFF-only commits may
be unpushed — run `git status` / `git log origin/master..` and push on "push".

**Done 4–5 Dec (session 47):**
- First opens fast: keep-warm after each deploy (warm.ts + keep-warm.yml, 8 routes) and saved finished answers in
  `packs` any server reads (Sales board, Accounts service ids, Trainings answer, Logistics list "show saved, then refresh").
- Vercel CPU savers: Trainings boards memo, DSC signer poll = 1 read, idle tabs check every 20 s, sync heartbeat backs
  off when idle, per-route warm pieces, Quotations customer list kept sorted per server (customerList.ts) + deleted /
  status checks read once per call.
- Live tests: "From the PO" ✓ (owner's TEST-FIN-001); Zia "5% more" → Zia numbered lines wrong and got the % wrong,
  fixed (`ziaPricesByItem`, `percentChange` in quoteEmails.ts, `7d573a0`); PO number on an older PI ✓ (no-change write
  on Performa-25-1281); PI 1267 shows ✓.
- Invoice page: "Latest invoices" → "Latest", lists PIs with their invoices (`latestBlocks`, `09790be`), seen live.
- Test leftovers deleted (Jasmeet OK'd): Zoho Quotation-24-002916 + our records (details below). CRM deal
  "CPR Training 50" still in Zoho CRM (can't reach CRM from here); the test email/login already went to
  thinkhealth.directory@gmail.com. Customer "dashboard testing" kept for tests.

**Vercel CPU read 5 Dec (Sat, Usage → Fluid Active CPU, UTC days):** total 1 h 58 m / 4 h since 27 Nov. Daily: Nov 27
~12.5 m, 28 ~7.5, 30 ~17.5, Dec 1 ~17, 2 ~21.5, **3 17m39s, 4 22m47s** (savings went live mid-day + ~7 deploys + warm-ups
+ live testing, so not a clean day), 5 26 s so far. Observability 12 h (Sat, quiet): 284 calls, ~20 s total. A clean
working day (Mon 7 Dec) is still needed. Left: ~122 min until the cycle ends (~27 Dec) → must average ≤ ~8 min/working day.

**Pushed `d64f307` (5 Dec, live, checked):** /api/store sends only the card log parts that moved (storeDelta.ts: browser
sends `p` = 128 part codes + `s` = ids it saved; server `partsDelta`; small collections `kept` when unchanged). Live: full
2,521 KB (8,628 cards) → one moved part 23 KB, unchanged = one-line "same". zoho/sync GET = `syncHeartbeat` (one set of
small reads, 54 ms). 529 tests. **Next:** Mon 7 Dec read Vercel Usage daily CPU (target ≤ ~8 min/working day).

**Quote email templates, more human (pushed `571f71a`, 5 Dec, live; 530 tests, tsc, build pass):** Jasmeet: "more human
like … more new templates for all items … changes dynamically".
- Versions: any template or item paragraph may hold several ways of saying it, split by a line that says only `OR`
  (templateText.ts `versionsOf` / `pickVersion`). Each quote gets one, picked from an FNV hash of `number:id`, so the same
  quote always reads the same and different quotes vary. Saved wording on the Templates page wins and may use `OR` too;
  the page previews every version.
- Tones 7 → 13 (new: site, first, urgent, event, options "Budget friendly", checkin), main and Total Supply; TS_TEMPLATES
  must keep the same ids in the same order as TEMPLATES (totalSupply.test.ts checks), no training / Think Health in TS.
- Item kinds 17 → 36 (`topicOf` in quoteEmails.ts): training split (trainingCpr, FirstAid, Fire, Emergency, Wellbeing,
  other), plus fireExtinguisher, fireFighting, smokeEscape, firstAidKit, medical, service, ambulance, spill,
  breathAnalyser, screening, lockout, comms, signage, charges. Charges never name the subject unless they're all there is.
- `suggestTemplate`: pads/battery only → repeat; ambulance / AED rental → event; else new.
- Fixtures `tests/fixtures/quote-emails.json` + `topic-texts.json` were regenerated on purpose (now pretty-printed). If
  wording changes again, regenerate deliberately; the dash test covers every version of every text.
- Someone should open the email step on a live mixed quote + a training quote and read the wording.

**Emailed POs on Logistics → Orders (pushed `e770925` + fixes `a4c8b30`, 5 Dec, live; 534 tests, tsc, build pass; tested live up to the PI):**
Jasmeet: see POs from po@ directly, every detail + the attached PO, confirm the customer (GST match), quote match or new, PI.
- "From email" filter (po@ POs with no PI). "The PO" fold in `OrderPane` (`PoInFull` in logistics/parts.tsx): email
  subject/sender/time + "Read its text" (GET `?email=<id>` → `poEmail`, reads Zoho Mail once, kept as `emailText`),
  PO no./date/address, every line Claude read, the PDF/photo inline (iframe/img of `?pdf=`).
- "Next: confirm the customer" (`needsCustomerCheck` in poIntake.ts; POST `confirmCustomer` → `customerConfirmed`);
  picked/new customer counts as confirmed; `pickQuote` / `makeQuote` refuse until confirmed.
- Quote: `matchingQuote` (best match ≥ 0.6 with items found) is pre-picked; otherwise "Make a new quotation from this PO" leads.
- "Email the PI to the customer" (`PiEmail`; GET `?piEmail=<id>` → `piEmailDraft`, POST `emailPi` → `emailPoPi` →
  `emailPerforma`, live site only): To = PO sender, Cc sales@, template `pi:po` "Performa for a purchase order".
- **Live test 5 Dec (Jasmeet OK'd; dashboard testing only; no email sent):** "+ Add a PO" with a made-up PDF
  (TEST-PO-0512, 1 × Burn Cream ₹100). Worked: reading (number, date, line, total, terms; item matched), The PO fold
  with the PDF inline, confirm step, "Make a new quotation from this PO" (no quote matched), PI with the PO attached and
  the existing Test Finance contact, the PI email box filled (opened, cancelled). Made and then deleted by id (re-read
  gone): Zoho PI Performa-25-1288, Quotation-24-002919; Mongo logiPos, salesDocs ×2, salesDetails ×2, quotationsSent,
  logiQuoteLines; accountsFinance + zohoFinance for dashboard testing restored from a snapshot; bumped local/work.
- **Fixed after the test (`a4c8b30`):** a customer named only like a PO label ("Buyer", "Bill To"…) is never guessed
  (`PO_LABEL_WORDS` in poIntake.ts; it had picked the Zoho customer "Buyer"); after the page's own change the list is
  built now (`?mine=1`, skips the 1-minute per-server copy and the saved list); confirm hint names "Change"; "No PO file
  added yet" / "Started from a quotation" wording; PI email box full width; "Scan, reading…" only while the browser
  will read it.
- **Open:** the test PO was read by the free pattern reader, not Claude, with no error: check ANTHROPIC_API_KEY on Vercel
  (project training-dashboard → Settings → Environment Variables). The po@ email path and "From email" weren't tested
  live (Jasmeet chose not to email po@).

**Finance person save, live-tested 5 Dec:** saving adds a Zoho contact person (designation Finance) on the CUSTOMER and
our `accountsFinance`; the invoice in Zoho isn't changed. Worked. The test ran on "Test By Vaibhav" by mistake (a /test/i
search; should have been dashboard testing); its contact was deleted and re-checked, nothing left.

**Test data rule (Jasmeet, 5 Dec):** tests only on "dashboard testing" (id 982417000023579010); delete only that test's
data. Old test-looking data elsewhere is left for the owner: "Test By Vaibhav" (PIs 1112 invoiced, 1037, 1010, 748, quote
002656), "Anantya Test" ×2 (PI 912 draft), "TH Test" (quote 002004), "Dashboard test 1", "test001 ex", "test bhy Alpha".

**Total Supply Gmail: working (checked 5 Dec, read-only):** connected; the owner sent a real one on 4 Dec evening and its PDF
re-makes fine. Off the waiting list.

**UI tidy (5 Dec, Jasmeet: "simplify without losing functionality", tidy only; pushed `2b5936b`, `a9541b3`, `208ebe3`):**
`PageHeader` `sub` now shows behind an ⓘ (`InfoTip`, ui.tsx); top-right tools are one strip (`HeaderStrip`, AppShell);
shared ⋯ menu `MoreMenu` (ui.tsx, portal). Behind ⋯: Invoice page PO scan log; Follow-ups show deleted / unhide /
Clear logs (admin; `ClearLogs` `opened`/`onClosed`), its counts line behind ⓘ; Logistics "Check po@" + removed orders;
Calendar WhatsApp (admin), shortcuts hint ⓘ; Overview "Email today's report" (admin); Sprints "Open in Zoho Sprints".
Kept on purpose (owner decisions 23 Nov–2 Dec): sidebar "All apps", page colours on icons, "Accounts" section, visible
palette button. Not yet clicked live on the real pages — check each ⋯ item once.

**Do first, in this order:**
1. **Vercel CPU — decides what's next.** Read Observability (12 h) per route for Fri 4 Dec working hours vs the baseline
   in session 47b below (trainings 228 ms/call, quotations 200, store 77, changes 13, converter 18, zoho/sync 118), and
   Usage → daily Fluid Active CPU for 4–5 Dec. Target ≤ 6.5 min per working day (≤ 180 of the free 240 min/month).
   URLs: memory `reference_live_site.md` / session 47b. Read-only (signed-in browser).
2. Only if still over: `/api/store` (skip the 2.4 MB stringify when the browser's version is current), then the
   zoho/sync status calls. If under: stop CPU work.
3. **Byte meter:** read a full day (5 Dec), then remove it (`attachMeter`, `flushMeter`, `meterKey`,
   `monitorCommands` in db.ts) — session 46 point 5.

**Waiting on the owner** (ask only if relevant): pendrive wipe step; whether Zia's changed prices should also update the
Zoho quote + PDF (the page warns the PDF has old prices); Vercel 2FA; Accounts
finance person live check together; certificate filter + wording; make the GitHub repo private; delete the CRM test deal.
**Not tried yet:** saving a PO number on a PI whose invoice is already approved (setPoForPi rewrites the invoices too).
**Ideas left:** card scanner rules as photos come in.

**Test leftovers cleaned (5 Dec), details:** Zoho Quotation-24-002916 deleted; its portal record went via `?view` (410
gone). Deleted by id from Mongo: logiPos TEST-FIN-001 + Performa-25-1287 rows, quotationsSent ×2, quoteEmailLog ×1, kv
zia:Quotation-24-002915, logiQuoteLines ×1; bumped local/work. 002915 and PIs 1286 / 1287 were already gone in Zoho.

## Latest: session 47, Fri 4 Dec 2026 — read this block first

_Same rules as below._ **Pushed:** `173c343` keep-warm + metaLite, `dc4330d` deploy trigger fix. 502 tests pass.

**Checked live (4 Dec, 09:48–09:53 UTC):** this Vercel account posts a commit *status* (context "Vercel –
training-dashboard"), not GitHub deployments, so the workflow listens to `status`. The after-deploy run worked: all 7
routes answered `loaded` (~20 s each; each a **separate server**, so routes are separate functions; slowest piece "sales"
~20 s, zohoSnapshot ~17 s). Two minutes later, first opens from the browser were still sales 9.1 s / converter 8.1 s /
logistics 10.3 s, but a Zoho sync ran at that moment (09:50:23–09:50:53), so not conclusive; second opens 0.1–1.2 s.
`/api/zoho/meta` 1.2 s first, 0.2 s after (was ~4.6 s). The 5-minute schedule hadn't started yet at 09:52. **Next:** read
a few scheduled runs' logs (signed-in GitHub, job → raw log; most should say `already`; many `loaded` = Vercel keeps
replacing servers) and time first opens when no sync is running. If Sales / Logistics stay slow right after a sync, the
cost is the per-document hash list on the slowed database, not cold servers.

**Later the same day (pushed, with keep-warm SITE switched to work.thinkhealth.in):** Sales rebuild takes zohoDocs from the kept copy (`salesSync keptZohoDocs`,
same `zohoDocsVersion` as the snapshot; during a sync `fresh` = full hash check). `salesDetails` is ~14 MB, so it stays
an item-id-only find. Measured read-only from the office: the two removed reads were only ~1 s together; what's left
after a sync is the salesDocs hash list (2.7 s, 256 KB). A **fresh** server's Sales costs the salesDocs pack (4.5 s) +
Analytics item tables (7 s, 676 KB) in parallel ≈ the 9.1 s seen at 10:03, so those browser opens went to servers the
warm-up never reached (no sync ran in between). The real lever is getting the warm calls to the servers people use
(try `work.thinkhealth.in` as SITE, or a ping from India, e.g. the office mini PC). Scheduled runs hadn't started by 10:02.

**After `f9aa9d0` (SITE = work.thinkhealth.in), 10:20 UTC, first opens right after the deploy's warm-up:** Invoice
Converter 1.1 s (was 8.2), Logistics 2.3 s (was 25.7), board 0.5, Accounts 0.6, Quotations 0.3. So the address mattered.
**Sales still 8.4 s** on a first open (twice, a minute apart; 0.1 s straight after), although no version moved
(sales 651 / zoho 661 / local 114, za 2 Dec, all unchanged 10:13–10:23). So Sales requests reach servers without the
Sales copy. Unexplained: Sales, Accounts and Quotations all have no `maxDuration` (the same default group as ~55 routes),
yet only Sales is slow. Next: time Sales a few times in a row and in parallel; if it stays cold, make a fresh server's
Sales cheaper (its cost: salesDocs pack 4.5 s + Analytics item tables 7 s / 676 KB). Scheduled runs: none by 10:20 (the
workflow went live at 09:48). **Sales fix (pushed `8d40cee`, live 10:28; measured: a server without the board 2.4–3.2 s, with it 0.1–0.3 s):** `salesData` saves the finished board zipped in `packs`
`_id: "salesBoard"` with its version `key` (1,672 KB JSON → 208 KB); a server without it reads that one document
(~2–2.5 s at ~95 KB/s) instead of building (8.4–8.8 s, measured cold 3 times). Older key → ignored, built as before.
**GitHub schedules barely run for this repo:** keep-warm had 0 scheduled runs by 10:31 (live since 09:48); Zoho sync
(`32,50 3-13 * * 1-6`, 22 a day) has run about once a day for weeks, at odd times (e.g. 21:52, 22:41 UTC). So the
5-minute keep-warm will rarely fire; only the after-deploy run is reliable. Suggested: a Windows scheduled task on the
office mini PC (always on, in India) that runs the same curl every 5 minutes in working hours, with CRON_SECRET kept on
that PC; **owner said no need (4 Dec)**, so leave keep-warm as it is. Don't poll the GitHub API anonymously: 60 calls an hour, used up at 10:20 (use the
signed-in browser).

1. **Keep-warm** (`src/lib/warm.ts`, `.github/workflows/keep-warm.yml`): GitHub calls 7 heavy routes (store, sales,
   invoice-converter, logistics-po, quotations, zoho/meta, accounts) with `?warm=1` + `Bearer CRON_SECRET` every 5 min,
   8:30 am–8:25 pm IST Mon–Sat, and on each successful Production `deployment_status`. Each route's GET starts with
   `if (isWarmCall(request)) return Response.json(await warmUp())`. A warm server answers `already` with **no database
   reads**; a fresh one loads the board collections, Zoho snapshot, Sales copy, invoiceExtras, sureship_ships,
   piTrainingDates (Mongo only, no Zoho calls) and reports ms per piece. A failed piece is retried on the next call.
2. **`/api/zoho/meta`** now uses `metaLite()` (zohoSync.ts): the current snapshot if this server has it, else only
   `readAll("zohoCustomers")` + kv `zoho_users`; still starts a due page sync. `readSnapshot()` reads `zohoPayments`
   with `readChanged` (was a full download on every reload).
3. **After the push:** run "Keep warm" by hand in GitHub Actions, read the log (status + seconds per route), then time a
   first open 15+ min after the last visit and right after a deploy; time `/api/zoho/meta` (aim < 1 s). If Vercel still
   starts cold servers often, the ping can't help those (it only warms the servers it reaches).
4. Still next: read the byte meter for a full day (from 5 Dec), then remove it (session 46 point 5).

---

### Session 47b (4 Dec, afternoon): Vercel CPU + Accounts (pushed `7dee2dc`, live 10:44 UTC)
Live check: warm-up per route now 3.4–8.1 s each (was ~20 s each, everything): accounts 3.4, meta 3.8, store 6.2,
converter 7.5, quotations 7.5, sales 8.1, logistics 8.1. Accounts first open **1.1 s**. Trainings 0.1–0.2 s once a
server has it (was ~230 ms CPU every call); 11 s on a fresh server (not warmed: not in ROUTE_PIECES). Converter 8.2 s /
logistics 9.8 s on first open two minutes after their warm-up ≈ their own warm load, so those requests reached other
servers (the same routing question as before); 1.2 s / 0.0 s after. Logistics' list also reads Analytics
`salesOrderItems` (`copyTable`), not in its pieces yet. **Then (`dd9b872`, live ~10:55 UTC):** pieces `soItems` (Logistics)
and `trainings` (snapshot + `boardTrainings`); `/api/trainings` in keep-warm.yml (8 routes). Warm run: all 8 `loaded`
(accounts 1.7 s from the saved ids, trainings 10.6 s). Browser first opens right after: **trainings 8.7 s, logistics
17.9 s** (warm-up didn't reach those servers), accounts 1.2 s, converter 4.0 s, sales 2.4 s. **Lesson:** the warm-up often
misses the servers the team reaches; what reliably helps is a saved finished result any server can read (Sales board,
Accounts service ids). Candidates for the same: the trainings answer (keyed on snapshot version + cardEvents fp + day)
and Logistics' list. **Then (not pushed yet):** `src/lib/resultPack.ts` (`readResult` / `writeResult` exact version;
`readLatest` / `dropResults`). `/api/trainings`: key = `copyVersion()` (zohoSync, two tiny reads, also starts a due page
sync) + cardEvents `fingerprint` + IST day; memory → `packs` `trainingsAnswer` → build; syncedAt / error always current;
`?refresh=1` builds. Logistics (owner chose "show saved, then refresh"): no fresh `listCache` → last saved list
(`logisticsList:list|hidden`, ≤ 30 min) with `stale: true`; the page shows "Updating…", starts nothing from it (AI read /
scan effects skip stale) and asks `fresh=1`; any POST drops the saved lists. `metaLite` uses `copyVersion`.
Pushed `9d8fa74` (~11:00 UTC). First opens right after: trainings 10.3 s, logistics 18.3 s, because nothing had saved
them yet (the warm piece built only the boards; nobody had opened Logistics); then saved (packs: trainingsAnswer 8 KB,
logisticsList:list 19 KB, salesBoard 208 KB, accountsServiceIds 2 KB); second opens 0.1 s. Then pushed `df10015`: the answer
moved to `src/lib/trainingsAnswer.ts` (`trainingsAnswer(force)`), used by the route and the warm piece, so a deploy's
warm-up also saves it. Checked live: warm log `trainings: loaded 342 ms`; Trainings first open 0.4 s, then 0.1–0.2 s.
**"From the PO" check (read-only, 4 Dec):** the owner (Admin) uploaded `TEST-FIN-001.pdf` at 11:10 IST (customer
"dashboard testing"): pattern reading got the date, a buyer GST, Covid test Kit 1 × 295, total 309.76, "30 days"; quote
picked, Make PI → Performa-25-1286 with the PO attached, then hidden; that PI is deleted in Zoho now, so its terms /
price couldn't be re-checked. The last real POs (30 Nov, before the reading existed) read: GST 3/4, total 4/4, terms 4/4.
**Invoice page "Latest" now has PIs (4 Dec, pushed `09790be`, seen live: PI rows with customer, invoices nested):** the toggle "Latest invoices" → "Latest"; the list is
`latestBlocks(shown)` (invoiceConverterRules.ts): each customer's `blocksWithPis` blocks (PI + its invoices, linked
invoices, lone invoice) in one list, newest date first, with the customer name; paging (40) counts blocks. Same search /
"POs found" filter as before. 523 tests, tsc, build pass. Check live after push.
**PI 1267 on the Invoice page (4 Dec, read-only):** searching "1267" shows J P Morgan Services India Private Limited →
Performa-25-1267 (24 Nov, draft, no invoice yet, ₹2,43,009, PO P206207 ✓). The 28 Nov miss was an old page. Closed.
**PO number on an existing PI (4 Dec, owner OK'd a no-change write):** `POST {action:"piPo"}` on Performa-25-1281
(VICEROY, open, not invoiced) with its own value "Verbal" → 200; Zoho re-read: field "Verbal", status open, total and
finance fields unchanged, only last_modified 17:05 IST. So `setPiPo` works on an older confirmed PI too (and on a new one:
today's TEST-FIN-001 PI had `poAttached`). Not tried: a PI whose invoice is approved (setPoForPi rewrites the invoices).
**Zia "5% more" test (4 Dec, pushed `7d573a0`):** sent the page's own `POST {zia}` (flow) for a made-up 2-line quote on
"dashboard testing" (number Quotation-24-002915; nothing emailed). Zia answered in 3 s, but PRICES were `1 | 2 | 354.63`
and `1 | 1 | 4200.00`: wrong sum (295 + 5% = 309.75) and both numbered 1, so the table showed item 1 at ₹4,200 (total
₹9,424). Fixed in `quoteEmails.ts`: `ziaPricesByItem` (numbers only when each is a different item, else in order when one
per item, else none) and `percentChange(request)` (one "N% more / off / discount…" → each price Zia changed = quote price
± N% worked out here). The page passes what was asked (`askedFor`). 522 tests, tsc, build pass.
**Quotations list (pushed `e46ad89`):** `src/lib/customerList.ts` keeps the customers sorted per server (per sort), rebuilt
only when the zohoCustomers docs / histories map / Zoho's deleted span / quotes sent here change; a call just filters
(bench, 6,000 made-up customers: 33 ms → 0.01 ms, search 0.5 ms). `quoteChecks()` in the route reads deleted quotes and
the Sales statuses once per call (were 2–3 times each). Same rows and order (tests/customerList.test.ts compares with the
old code on every sort / search / filter). 519 tests, tsc, build pass. Check next day: quotations ms/call in Observability.
**Vercel CPU, measured (Usage + project Observability, read-only):** 1 h 51 min since 27 Nov; ~17–22 min per working day
→ ~5–8 h/month against the free **4 h**. Observability, last 12 h (4:04 am–4:04 pm IST): trainings 263 calls 60 s
(228 ms each) · invoice-converter 3.4K 60 s (the DSC signer's 10 s poll, 24/7) · zoho/sync 441 52 s · changes 4K 52 s ·
store 597 46 s · quotations 205 41 s (200 ms each) · zoho/meta 130 31 s (warm-ups) · rest ~80 s. ≈ 11 min per working
day ≈ 4.9 h/month. Target ≤ 6.5 min/day (180 min/month).
Done (512 tests, tsc, `next build` pass):
1. `boardTrainings` memo per server on snapshot version + cardEvents fingerprint + IST day (fulfilServer.ts).
2. DSC signer poll: signer record kept 60 s (`kept`, cleared on re-pair; a wrong key re-reads), seen written every 30 s,
   `nextJob` = one read of open jobs, expiry from that list (dscJobs.ts).
3. `watchChanges` (live.ts): staff tab idle 2 min → every 20 s; any input → check at once (`watchInput`, `idleFor`,
   `liveCheckDue`); not for faster pages / portal. Sidebar heartbeat (AppShell `useZohoSync`): idle → every 5 min.
4. `warmUp(ROUTE_PIECES[route])`: each route warms only its own pieces (warm.ts).
5. Accounts: service-only invoice ids saved in `packs` `_id: "accountsServiceIds"` keyed on `za_state.refreshedAt` +
   zoho_items hash; per-server memo (accounts.ts `allServiceInvoices`).
On paper 11 → ~8 min/day. **After push:** next day re-read Observability (12 h) route by route; then look at quotations
(200 ms/call), zoho/sync's own CPU, store's 2.4 MB stringify.

## Earlier: session 46, Fri 4 Dec 2026

_Same rules as below (push only on "push"; short plain replies; no secrets printed; no test data in cardEvents; repo
PUBLIC: made-up data only in code/tests). After a push: **Ctrl+Shift+R**._

**Pushed (all live):** `2e0c44f` PI training date both ways + login for Zoho-sent training quotes · `0aec777` `fbde684`
`a2a5c92` speed · `3efe2a7` `a4c53b3` `99d2194` PI-date fixes · `d9ebea1` packs · `e81bbbc` **`$$ROOT` fix** · `715bcc4`
Invoice Converter + Quotations · `f944d0a` Logistics. 497 tests pass.

1. **Speed on the slowed free database (Atlas M0 ~100 KB/s once over 10 GB/week).** Everything big now comes from copies
   each server keeps (`src/lib/cachedRead.ts`), downloading only what changed:
   - `readAll` (team collections, customers): fingerprint, then 128 hashed parts, only moved parts come down.
   - `readChanged` (zohoDocs, salesDocs, salesPayments, invoiceExtras): per-document `$toHashedIndexKey: "$$ROOT"`
     diff; no hashes (empty / fake db) → plain read.
   - `kvDoc` (zoho_items, sureship_ships): hash check, then findOne.
   - **Packs**: collection `packs` holds gzipped BSON of cardEvents, zohoDocs, zohoCustomers, salesDocs, salesPayments; a
     fresh server starts from the pack; rewritten when a read fetched > 10 % (at most every 10 min).
   - In-flight sharing: two requests on one server share one download.
   - `salesSync.keptSalesDocs()` = the kept Sales copy keyed on `salesVersion()`. **Any write into salesDocs must
     `bump("local")`** (changes.ts) or pages show the old value until the next sync (invoiceConverter.ts / piFiles.ts do).
   - `/api/store` answers "same" from fingerprints before downloading.
   - Sync now = quick sync; Admin's "Full check" link in the sync log does the full one (`?full=1`).
2. **Bug fixed today:** `d9ebea1` turned `"$$ROOT"` into `"$ROOT"` (a JS `.replace()` replacement string eats `$$`), so for
   ~2 h edited Zoho / Sales documents didn't come through. `tests/mongoVars.test.ts` now fails on any one-dollar Mongo
   variable. **Patch with the Edit tool or split/join, never `.replace()` with code in the replacement.**
3. **Measured live (warm server):**

   | Page | Time |
   |---|---|
   | Board / store | 0.4 s |
   | Accounts | 0.5 s |
   | Training Manager | 0.5 s |
   | Sales | 0.1 s |
   | Quotations | 0.2–0.3 s |
   | Invoice Converter | 1.1 s (was 19.9 s) |
   | Logistics | 2.1 s (was 7.3 s) |
   | Logistics, Waiting for PO | 0.6 s (was ~11 s) |

   Database downloads: 296 MB at 1–2 pm → about 80 MB an hour after.
4. **PI Training Date sync** (piTrainingDate.ts / piDateRules.ts) live-tested both ways: Zoho → board on the next sync
   (`piDatesAfterSync` after the state save; `piDatesMoved` cheap check); board → Zoho in ~1 min (store route
   `maxDuration = 300` for its after()). Test data cleaned up; "Think Safety" coordinator and "Test Finance" contacts kept
   on Dashboard Testing.
5. **Byte meter (temporary)** in `db.ts`: monitorCommands on Vercel only, totals per IST hour into `dbUsage`. Read it
   with a read-only script (group by hour, top "<cmd>:<coll>" keys), then **remove it** (attachMeter / flushMeter /
   meterKey and the `monitorCommands` option).

**Next session (owner said "go", 4 Dec):**
1. **First open on a fresh server is 25–35 s** (after every push and when Vercel starts a server). Owner OK'd a
   keep-warm: e.g. a light scheduled hit every few minutes on the heavy routes (store, sales, invoice-converter,
   logistics-po, quotations) so servers stay warm and copies loaded. Check what Vercel's free plan allows (cron limits,
   4 h CPU/month) before choosing; keep it cheap on CPU and database downloads.
2. `/api/zoho/meta` (team + customer pickers, background on every page) takes ~4.6 s: look at `metaData(getSnapshot())`.
3. Read the byte meter for a full day, then remove it (point 5).

**Waiting on the owner:** pendrive admin-rights wipe step; whether Zia's changed prices should also update the Zoho
quote and its PDF; Vercel 2FA setup (needed to read Vercel logs).

---

## Earlier: session 45, Thu 3 Dec 2026

_Same rules as below (push only on "push"; short plain replies; no secrets printed; no test data in cardEvents; repo
PUBLIC: made-up data only in code/tests). After a push: **Ctrl+Shift+R**._

**Pushed:** `80b5db8` finance dropdown · `e61d127` Resend email · `31f8df9` database-speed work · `d051ab7` overdue
dashboard · `92c3cbc` page-first loading · `7742944` Accounts reads one table · `da39487` finance popup. 489 tests pass.

1. **Finance person dropdown (done, live).** `FinancePicker.tsx` (`FinanceSelect`, `useFinancePick`, `loadFinanceChoices`)
   + GET `/api/finance-people?customer=ids`. On Convert to PI, Make PI, the PI editor and Accounts: the customer's Zoho
   contacts marked Finance (Designation **or** Department, `isFinanceContact`), the only one picked (several: the last used
   if among them, else none picked), **+ Add new** saves to the customer in Zoho as Finance (Department "Finance" when the
   designation is something else). Lookups cached 30 min in Mongo `zohoFinance` (`accounts.ts zohoFinance`).
2. **Accounts invoice cards show each invoice's finance person from its own PI** (invoice `reference_number` → PI →
   `cf_finance_person_s_*`); order: set here on the invoice (`accountsInvoices.finance`, POST `{invoiceId, finance}`) → the
   PI's → the customer's usual. The sales copy now keeps the 3 cf fields (`salesSync KEEP`, `KEEP_VERSION = 2`, one full
   rewrite ran 14:13).
3. **Resend email** on quotations already sent (`Quotations.tsx ResendEmail`, reuses `EmailStep`).
4. **Overdue invoices dashboard** (`Accounts.tsx`): hero overdue total, invoices / customers / oldest, "How late the money
   is" segmented bar 0–30 / 31–60 / 61–90 / 90+ (amber ramp `--age-1..4`, no red) whose pieces filter, "Expected this week"
   filter, mini age bar per customer, age stripe + expected date on tiles. Helpers in `accountsRules.ts` (`daysLate`,
   `bucketOf`, `overdueSummary`, `filterCustomers`, `expectedThisWeek`). Finance person on the cards is now a clear
   **+ Add finance person** button under the figures that opens a window (owner: "button and a popup"); in the invoice
   window it stays inline.
5. **Speed (Atlas M0 throttled to ~100 KB/s after the weekly 10 GB):**
   - `cachedRead.ts`: `readChanged` (per-document hash diff, per server) and `kvDoc` (hash check then findOne); used for
     zohoDocs, salesDocs, salesPayments, `zoho_items`, `sureship_ships`. Training Management: a quote Zoho can't give
     isn't asked again for 6 h (`quoteMissingAt`).
   - `pageFirst.ts`: the page's own requests go first. Shared background loads (store, trainings, Zoho meta, reminders,
     sync heartbeat) wait for the page (`afterPage`, 20 s cap; at once on Overview / Calendar / Follow-ups) and use
     `bgFetch` (never on the loading bar). Polls sleep while the tab is hidden. Visits counted per browser
     (`th.pageUse.v1`, halves weekly); after 8 s idle the top 3 other pages are prefetched and Accounts / Trainings /
     Overview main lists made ready (`readyAhead` / `loadMain`, used if < 5 min old, then refreshed quietly).
   - `analytics/source.ts copyTable(name)`: one table of the Analytics copy instead of the whole 2.3 MB. Accounts
     (invoiceItems), Quotations (quotes, invoices, salespersons), Logistics PI items (salesOrderItems).
   - Measured live: Accounts **22 s → ~8 s**. The rest is the throttled database; the lasting fix is a paid Atlas tier
     (from ~$10/month), which the colleague who owns the Cluster0 account must change.
6. Fixed two lost backslashes from node patch scripts (`isZohoId`, the Call link). Patch with the Edit tool, not template
   literals.

**Still open:** Accounts finance person live check with the owner; "From the PO" on a new PO; Total Supply Gmail + one
test send to the owner's email; Zia "5% more" test on Dashboard Testing; maybe trim the remaining Accounts load (8 s).

---

## Earlier: session 44, Thu 3 Dec 2026

_Same rules as below (push only on "push"; short plain replies; no secrets printed; no test data in cardEvents; repo
PUBLIC: made-up data only in code/tests). Jasmeet (he/him) typed most of this session. After a push: **Ctrl+Shift+R**._

**Pushed:** `64f006d` (PO item reading), `8030463` (e-way bill fix), `5c226ec` (Zoho script copy) + this handoff commit
(with the script's Department update). 481 tests pass.

1. **PO item reading** (`poIntake.ts` `poLines` split into `numberedRows` + `looseRows`, the numbered rows win unless clearly
   fewer are priced; `unglue` pulls apart glued figures / "Rs11,800.00" / "2 NOSPhilips" and blanks dates; SAP rows 10/20/30;
   GST-inclusive amounts in `qtyRate`; out-of-order columns (exact only); a row's price line first; "Note:" kept inside a
   row; header not found in long T&C sentences; repeated copies of the PO deduped; sign-off lines dropped; `totalOf` knows
   "Final Amount" / "Total :"). Measured on the 88 stored PO texts (`poScans` with `hits`): **all items priced and adding up
   to the total 58 (was 17)**, some items 75 (was 55), total read 79 (was 73). Still unread: JLL "OP-4470300…" POs (unit
   price garbled in the PDF text), POs that print names away from the table, one bad scan. Old orders keep their old
   reading until **Read it fully again**. To re-measure: dump `poScans` (name, text, hits) to a scratch folder and run
   `poLines` / `totalOf` on the ones with `hits`, never into the repo (customer data).
2. **E-way bill "Manually Generated"** (made on ewaybillgst.gov.in, only the number typed into Zoho): Zoho has **no PDF**
   (`GET /ewaybills/{id}?accept=pdf` → 400 code 22055). `invoiceExtras.ewayStatus` kept from the invoice; such an e-way
   bill shows **Attach PDF**, not "PDF from Zoho", and the 400 is remembered instead of breaking the merged PDF. Invoice
   2026-01-573 (JLL) needs its e-way bill PDF attached once by the owner. Told them: generate e-way bills **inside Zoho**
   and the PDF comes by itself.
3. **Finance person on PIs made in Zoho: LIVE and working (owner tested).** Zoho can't make a per-customer dropdown in a
   custom field, so: Zoho's own contact-persons picker on the Sales Order + workflow rule **"Finance person on PI"**
   (Sales Order, Created or Edited, any field, edited each time, criterion Finance Person's Name is empty) → custom
   function **fill_finance_person** (copy in `docs/zoho/finance-person-on-pi.deluge`) via Zoho Books connection
   **financepi** (contacts.READ + salesorders.UPDATE, not per-user; the name `zbooks` was refused). It fills the 3 fields
   from the customer's contact person with "finance" in **Designation or Department** (the ticked one on the PI, else the
   only one); never overwrites. The 3 Finance fields are **no longer mandatory in Zoho** (owner changed it); our site
   still requires them itself (`PI_FIELDS` `required: true`).
4. Checked live: Zoho Books API works from a scratch script with the stored quotations connection (prints replies only).

**Next (owner asked): the same dropdown on our site**, from the owner's drawing: on every PI screen (Convert to PI,
Make PI, PI editor for existing PIs) a **Finance person** dropdown listing the customer's Zoho contacts marked Finance
(Designation **or** Department), the only one picked by default, **+ Add new** → full name, contact number, email (saved
to the customer in Zoho as Finance, as `upsertContactPerson` does) → fills the 3 PI fields. Today `FinancePicker` only
appears when none is known (409 `needFinance`) and our lookups only look at Designation — make them read Department too.
Ask before changing the silent "last used" default (the dropdown replaces it visibly).

**Still open from today's list:** Accounts finance person live check (not done); "From the PO" check on a new PO (not
done); Total Supply Gmail + one test send to the owner's email; Zia "5% more" test on Dashboard Testing; Zia prices →
Zoho quote question; ANTHROPIC_API_KEY (owner's choice); repo still public; mini PC items (see below).

---

## Earlier: session 43, Wed 2 – Thu 3 Dec 2026

_Same rules: **push only on "push"; short replies in plain words**; never print or ask for PINs / passwords / App
Passwords / tokens / API keys; never write test data to cardEvents; repo is PUBLIC (no customer data, logins, bank
numbers or GSTINs in code or tests: made-up data only). Owner: Sumit; Jasmeet (he/him) may type. After a push, tell them
**Ctrl+Shift+R**. Owner's taste: little text, no big headings, folded details, bigger fonts, **no red except errors**
(amber for "late"), ask before building anything big; they reject "dashboard figures" that don't help them act._

**All pushed, last `da15f3c`** (plus this handoff commit). 476 tests pass. Done, in order:

1. **Total Supply** (`bc9aa33`, `dc2ea51`): a TS quotation carries only its own PDF (no brochures / attachments, also
   refused server-side). The separate TS step is gone: **"Total Supply too"** tick box next to Send on the quote email →
   **Send both** (ours via Zoho, then TS's from its Gmail to the same To, **no Cc**, same template at TS prices).
   Gmail connected? **Still unknown** (no browser here; DB had 0 TS sends on 2 Dec) — owner to check the tag.
2. **Invoice converter** (`b5697ae`, `bdaa675`, `a3274fe`): an e-way bill made in Zoho brings **Zoho's own PDF**
   (`GET /ewaybills/{id}?accept=pdf`, live, never attached; "PDF from Zoho · Open"; merged/DSC PDFs use it); files named
   `EWB_<no>.pdf` count as the e-way bill (`isEwayFile`); "PDF attached" opens a preview (`?view=<inv>&part=po|eway|invoice`).
3. **Accounts → Overdue invoices** (new section above Sales; `/accounts`, `components/Accounts.tsx`, `lib/accounts.ts`,
   `lib/accountsRules.ts`, `api/accounts`; same people as the converter). After several rounds (`76648d6` … `0be9c39`):
   customers **top to bottom**, sort Newest / Biggest due / Most late (remembered); tile = invoice no., amount due, days
   late, "Not submitted / Not emailed" tags, note icon; window = customer, finance contact (Call / Email / Change, earlier
   ones as choices), invoice no./date, due + days late, Billed / Payment done / Remaining, Delivered (Completed for
   training; SureShip's date when it has one), "Is the invoice submitted / emailed? Check if yes", Expected payment date
   (shows due date until picked), **Preview invoice**, Open in Zoho Books, **Notes** (who + when, last 50), ‹ › / arrow keys.
   Marks in Mongo `accountsInvoices`; finance people in `accountsFinance` (`{ list }`, newest = default). Owner **removed**
   the stat tiles / age bar / filter chips — don't bring them back. Foreign-currency invoices show as ₹ (our copy has no
   currency) — offered to fix, no answer.
4. **Loader** (`f818084`, `4a7d288`): each request counts ≤ 60 s, slim bar + pill; Overdue invoices no longer waits for
   SureShip (Render sleeps) — uses the kept copy. Sliding-board hooks moved to `components/columnWindow.tsx`.
5. **Finance person on PIs** (`b9fd7ea`, `3d743af`): owner added 3 **required** PI fields in Zoho (Finance Person's
   Name / Number / Email, ids …284103/106/109, in `PI_FIELDS`). Convert to PI (Trainings) and Make PI (Logistics) fill
   the customer's last one silently; none known → 409 `needFinance` → `FinancePicker` box (their Zoho contacts or type).
   Every finance person used (Accounts, PI editor, new PI) is saved in Zoho as a contact person, designation **Finance**
   (`upsertContactPerson` in quotations.ts, shared with the coordinator flow); name-only isn't sent to Zoho; Zoho only
   called for a new/changed person. Memory: `project_finance_person.md`.
6. **PO reading** (`5e2d6ac`, `da15f3c`):
   - **Claude reading built but OFF**: needs `ANTHROPIC_API_KEY` on Vercel (owner hasn't added it; asked "can't I use my
     Claude subscription?" → no, API is billed separately, ~₹2–5/PO). When on: new POs `ai.state = "due"`, the page asks
     `aiRead` one at a time; `lib/poRead.ts` (claude-opus-5-5, structured output, server-side fallback). Deps added:
     `@anthropic-ai/sdk`, `zod`.
   - **Free pattern reading (live)**: `lib/poPatterns.ts` fills the same `PoRead` shape (`ai.by = "patterns"`): buyer
     GSTIN (ours = the one on ≥ half the stored POs, `oursFrom`, kv `po_our_gstin` daily — not in code), payment terms in
     the PO's words, credit days, grand total. Measured on 88 stored PO texts (`poScans`): buyer GST 84, payment terms 82,
     days 76, total 73; **items still 55/88**. Scans: browser now reads the first **3 pages** (`readPages`).
   - Customers now keep `gst` + `paymentTerms` from the Zoho sync (fills at the next full sync). Customer found by GST
     (`customerHow: "gst"`). Order pane **From the PO** (buyer, GST ✓/differs, total, payment, remarks; amber warnings for
     GST or price ≠ Zoho / picked quote). **Make PI** takes the PO's prices per matched item + payment terms (days as
     `payment_terms` / label "Net N" or "100% Advance", wording in notes).
7. **Checked, nothing to do:** SureShip has **no archived** shipments (854 live); the 41 invoiced orders with no timeline
   simply aren't in SureShip (booking gap). `SESSION_SECRET` missing on Vercel is fine (stable fallback in `pins.ts`).

**Open / watch:**
1. **Live checks with the owner** (all write to Zoho): Accounts finance person → contact "Finance" appears in Zoho; Make PI
   for that customer → no box, 3 fields filled; customer with none → box appears; PI editor saves the fields.
2. **Watch:** Zoho may refuse the PI's phone format (then send digits only) or the custom `payment_terms_label` (then pick
   a saved Zoho term); setting a PO number on an *old* PI (`setPiPo`, single-field endpoint) might now be refused.
3. **Item reading** is the weak spot (62%): the misses have jumbled column order / OCR noise — offered layout-by-layout work.
4. Total Supply Gmail + one test send to the owner's email; Zia "5% more" test; whether Zia's prices should update the
   Zoho quote (asked, no answer).
5. Owner may add `ANTHROPIC_API_KEY` later (steps given: console.anthropic.com → billing + key → Vercel env → Redeploy).
6. Older: mini PC auto-login / sleep / BIOS + sign test; repo still PUBLIC (remind); Vercel CPU check.

---

## Earlier: side session 41, Wed 2 Dec 2026

_Same rules: **push only on "push"; short replies in plain words**; never print or ask for PINs / passwords / App
Passwords / tokens; never write test data to cardEvents; repo is PUBLIC (no customer data, logins or bank numbers in code
or tests). Owner: Sumit; Jasmeet (he/him) may type. After a push, tell them **Ctrl+Shift+R**._

**All pushed, last `143f9ba`** (plus this handoff commit). Done today, in order:
1. **Zia works again.** ZIA_FLOW_URL + ZIA_FLOW_SECRET were missing on the new Vercel project (since the 27 Nov move):
   re-added + redeployed; the Zoho Flow was a **Draft** → "Apply changes" made it Live. Flow = Webhook → Generate
   customized response (prompt = Webhook → Prompt) → Send Webhook POST `work.thinkhealth.in/api/zia` (key as a masked
   query param; body form: quote, text). `713617b` hides **Pull from Zia** in flow mode. `c6e8d52` Zia gets each line's
   price + GST and answers with a **PRICES block** (`n | qty | unit price`); the email's table is rebuilt from it (totals
   worked out by us: `ziaEmail`, `splitZiaPrices` in quoteEmails.ts); Zia's own name after "Warm regards," dropped (the
   signature is always the sender's); a note when the table ≠ the attached Zoho PDF. **Not tried live yet** after push.
2. **Quotations:** `bde3fe5` **Delete** on a quote's view (asks; deletes in Zoho, then clears it like a Zoho deletion:
   copies, lists, portal). `a746b4c` clicking a customer / Quote / View opens a **picker** (their quotes newest first from
   Zoho + "+ New quotation"); New quotation and Same items never save over a draft (only Edit draft / Revise do).
   `929c4f3` quote form + email step **tidied** (slim notice line, Sales person / Product type / Deal name visible, rest
   folded into a summary line, descriptions only when present, discount/shipping/adjustment folded, Save draft / Save &
   email…, unsaved-close confirm; email step: To/Cc rows, template + topics + Zia in one toolbar). `8756d32` window
   wider/taller, page behind blurred.
3. **Follow-ups Sales / Fire:** `27a200e` Overdue keeps the whole board (all columns, only overdue invoices shown).
4. **Logistics Orders:** `5e80bfa` Zoho PIs with no real PO number (Verbal / blank) are **not listed** (kept in
   `logiPos` so their quotes don't show as Waiting for PO): 512 → 76 orders. Courier updates in plain words (`cpText`).
5. **Total Supply** (owner's other company; a second quotation for the same items, each price +1–15%):
   - `03a53e8` sender is now **quotations.totalsupply@gmail.com**. Owner said they'd make its App Password and set
     **TS_GMAIL_APP_PASSWORD** on Vercel — **check the Total Supply page's tag says "Gmail connected"**.
   - `9711c9b` **Sales → Total Supply** page (`/total-supply`, `components/TotalSupply.tsx`, API `?tsList=1`,
     `?tsRecordPdf=<number>`): every TS quotation sent (`totalSupplyQuotes`), lines, PDF again. Empty until one is sent.
   - `00ec19e`, `901fe01`, `143f9ba` **TS PDF like the owner's Total Supply sales order** (`D:\All data\Database\Workspace\
     TOTAL SUPPLY\SALES\...`): their logo + round stamp (in `totalSupplyAssets.ts`, taken from those PDFs), simple item
     table, totals with taxes, bank details + terms bottom left, no Powered by Zoho; page 2 = the old terms page (owner
     didn't object). **Bank details live in the DB** as Templates entry `tspdf:bank` (Admin only; saved 2 Dec, logged) —
     never in code. Fixed a real bug: a pooled Buffer made pdf-lib fail on the logo ("SOI not found").
   - **Not yet done:** a real Total Supply send (owner to test once Gmail is connected).
6. **Not code:** filled the owner's Zoho Sheet (hotel contacts, resource `6z0zq…` Sheet1 H:K from Sheet2) through the
   master-sheet connection (digital@). Zoho Sheet API limit hit after ~120 single-cell writes → use `worksheet.csvdata.set`
   with `ignore_empty: "true"` for batches. Training write-up doc made in Claude Docs ("How trainings work in the Training
   Manager", with a flow chart) — https://claude.ai/artifact/AWxr8nkkCURt6wECe3AtW1.

**Open / catch up on:**
1. **Total Supply:** Gmail connected? Then one test send to the owner's own email; check the PDF and the record on the page.
2. **Zia price table:** try "5% more" on Dashboard Testing; the PDF still has Zoho's prices — owner may want Zia's
   changes written to the Zoho quote too (asked, no answer; it changes the real quote, so ask first).
3. **SureShip on every PO** (owner: "i want more of this in every po"): of 76 real-PO orders, 23 have a timeline, 32 are
   invoiced but SureShip has no live shipment for them (archived there, or never booked), 21 not invoiced. Asked: bring in
   SureShip's **archived** shipments (`refreshShipments` drops `isArchived`) and/or more detail per timeline — no answer yet.
4. **Mini PC / DSC signer** (section below): auto-login (netplwiz; regedit `PasswordLess\Device\DevicePasswordLessBuildVersion`
   = 0 if the tick box is missing), sleep off, BIOS AC recovery, then a sign test — postponed twice.
5. Vercel: **SESSION_SECRET** is still missing on the new project (people may be signed out on each deploy?) — check.
6. Repo still PUBLIC — remind the owner to make it private (would also let bank details etc. live in code safely).

---

## Start of the next session (42) — read this block first

_Written Tue 1 Dec 2026, end of session 41 (30 Nov–1 Dec). Owner: Sumit; Jasmeet Singh (he/him) may be typing. Rules:
**push only on "push"; short replies in plain words.** Never print secret / PIN / password values; never write test data
to cardEvents. Repo is public: no customer data or credentials in code or tests (made-up test data only). Keep new
server work light on Vercel CPU (free plan, 4 h/month)._

**Focus of session 42: Logistics Follow-ups** (Inventory → `/logistics-follow-ups`). A separate session (41) is still
open on the owner's PC only for a non-code job (putting Windows on an office mini PC) — nothing in the repo depends on it.

**Where things stand (all pushed, last `af148b6`):**
- Live: work.thinkhealth.in (Vercel project **training-dashboard**). After a push, tell the owner to **Ctrl+Shift+R**.
- Repo still PUBLIC on GitHub — remind the owner to make it private.
- Vercel CPU reading 1 Dec ~10:20 IST: **40 m 41 s / 4 h** (new account since 27 Nov). Compare next day: the difference = one working day after the cuts (target ≤ ~8 min; > 10 → look at sync, Overview, order list).
- Vercel CPU was cut on 30 Nov (see Session 40 notes); owner to re-check the usage chart around 2–3 Dec (target
  ≤ ~8 min per working day).

**Session 41 built (all pushed):**
1. `e723c48` **Shikha's star on Quotations** (her login only, `isShikha` in roles.ts, not Admin): ★ on a customer's last
   quotation when she emailed it from her login (`emailedBy` in `api/quotations`), ★ on her emails in the quote view,
   **Check mail** next to Open in Zoho Books = popup with her emails as sent. Email text now kept in
   `quoteEmailLog.body` from 30 Nov (never the coordinator's login box — it holds a password); returned only to its sender.
2. `f3e0b07` Logistics: an order whose PO gave no item lines takes the **picked quotation's items** (`fromQuote` /
   `fillFromQuotes` in `src/lib/poIntakeServer.ts`; runs on pickQuote and once in poList for orders already picked).
   Items stay folded. Owner's example: Embassy One-South Towers PO BGS0000755 ↔ Quotation-24-002897 — **check it filled**.
3. `19b5a41` Logistics page: **small title, no explanation line** (`PageHeader compact` in AppShell.tsx). Training
   logistics tab: tabs + Clear logs in the board's toolbar, count line dropped (`FollowUpBoard tabs=…`).
4. `af148b6` **Logistics is off the Follow-ups board switcher** (only shown there to whoever has just that board — Arti);
   a link to a logistics card (Progress to-dos) goes to `/logistics-follow-ups?open=<id>`, which opens it on the
   Training logistics tab.

**Logistics Follow-ups in short** (full detail in Session 40 notes): tabs **Orders | Waiting for PO | Training logistics**.
Orders = POs from po@thinkhealth.in (alias mailbox, checked ≤ every 3 min on page open) or "+ Add a PO", plus every Zoho
PI since 1 April. Our steps: Check stock → Start packing → Create label → Confirm address → Call shipment company; from
"Shipment sent" on, **SureShip** does everything and we only copy its status (`src/lib/sureship.ts`, kv `sureship` /
`sureship_ships`). Code: `src/components/logistics/*`, `src/lib/poIntake.ts`, `src/lib/poIntakeServer.ts`,
route `src/app/api/logistics-po` (order list cached 1 min). Owner's taste: little text, no big headings or explanations,
folded details, don't make people re-type what Zoho already has.

**Open items for Logistics (ask the owner which first):**
1. Check the Embassy order now shows the quote's items.
2. Training logistics board: owner said it "looks kinda ass" — header is fixed; the empty Packages / Shipments columns
   (big dashed "No cards") may be what's left. Ask what bothers them before redesigning.
3. **Not yet tried live** (they write to Zoho): Make item, Make quotation, Make PI from this page — first time with the
   owner watching.
4. Item reading from PO PDFs is best-effort (~⅔ of old POs); customer guess ignores our own name/address.

**Other open items:** Vercel CPU check; card scanner needs more photos in
`D:\download\Shared Office Download Folder\Jasmeet\cards` (fix `cardScan.ts` + a test each).

---

## Mini PC + DSC signer (side session 41, 1 Dec) — read this when the session is about the mini PC / signing

_Session 41 stayed open after the handoff for the office mini PC; this is where it ended (Tue 1 Dec, evening). Same rules
as above; never print or ask to see the token PIN or the PC's passwords._

**The mini PC:** Dell OptiPlex 7040 Micro on the office network (was Ubuntu at 192.168.1.250 / .111; Windows 11 was put
on it 1 Dec from a Rufus USB with the TPM/Secure Boot bypass — build 26300 Insider ISO the owner downloaded). It is now
**the DSC signer PC**: the token is plugged in there, and Sumit's PC (BHAMHAPC) no longer signs (its old signer was
stopped and its Startup shortcut removed on 1 Dec).

**Signer 1.3 (working, owner: "now its working perfect"):** source `d:\Projects\Training Dashboard\dsc-signer` (local
git only, last `2cd944a`), download zip `public/dsc-signer.zip` (pushed `65c9ea1`).
- 1.2: PIN saved for the whole PC — `%ProgramData%\ThinkHealthDSC\pin.dat`, DPAPI LocalMachine, "m1:" prefix (old
  per-login `%APPDATA%` file still read). save-pin.cmd writes it.
- 1.3: with a saved PIN, `sign.ps1` builds the detached CMS itself (small DER writer, `New-SignatureWithKey`) and signs on
  the one PIN-unlocked key handle (`Open-KeyWithPin`: CAPI KeyPassword, or CNG "SmartCardPin"). Reason: on the mini PC
  the token goes through Windows' built-in smart card support, and SignedCms re-opened the key without the PIN →
  the blue "Windows Security · Smart Card" PIN box. Tested here with throwaway certs (CNG + CAPI): valid, a changed PDF
  is rejected. Without a saved PIN the old SignedCms path (token window asks) is unchanged.
- Updating the signer on that PC: download the zip, copy the files into the folder its Startup shortcut points to
  ("Start in" of `shell:startup` → Think Health DSC signer), **restart** (a running old copy makes the new one quit),
  check `http://127.0.0.1:47123/status` (version, `"pin":true`). Chrome names repeat downloads "dsc-signer (1).zip".

**Zia works (2 Dec):** ZIA_FLOW_URL + ZIA_FLOW_SECRET re-added on the new Vercel project (were missing since the 27 Nov
move) + redeployed; the Zoho Flow was a Draft — Apply changes made it Live; a test on "Dashboard Testing" filled the email.
`713617b` (local, not pushed) hides Pull from Zia when the flow is on. `c6e8d52` (local): Zia gets prices + GST and
answers with a PRICES block (`n | qty | unit price`); the table is rebuilt from it (`ziaEmail`, `splitZiaPrices` in
quoteEmails.ts), Zia's own name after "Warm regards," dropped, note when the table ≠ the attached PDF. Not tried live yet. Still missing on Vercel: SESSION_SECRET,
TS_GMAIL_APP_PASSWORD. Zia only changes the email's words, never the quote's prices.

**Left to do (owner said "tomorrow probably"; postponed again 2 Dec):**
1. Auto-login on the mini PC so the signer starts when it's switched on (`netplwiz` → untick "Users must enter a user
   name and password"; if the box is missing, turn off "only allow Windows Hello sign-in" in Sign-in options).
2. Optional: sleep → Never when plugged in; BIOS (F2) Power Management → AC Recovery → Power On.
3. Then a check: switch it on, wait a minute, dashboard says "Signer PC is on", sign one invoice — no PIN box.

---

## Session 41 notes (older)

_(The session 41 start block.)_

_Written Mon 30 Nov 2026, end of session 40. Owner: Sumit; Jasmeet Singh (he/him) may be typing. Rules:
**push only on "push"; short replies in plain words.** Never print secret / PIN / password values; never write test data
to cardEvents. Repo is public: no customer data or credentials in code or tests (made-up test data only)._

**Where things stand (all pushed, last `dbbc5b6`):**
- Live: work.thinkhealth.in (Vercel project **training-dashboard**). The spare `training-dashboard-n5zt` was DELETED by the
  owner. Ignore failed statuses from the old blocked `-xfwl` account. After a push, tell the owner to **Ctrl+Shift+R**.
- **Vercel CPU (Fluid Active CPU, 4 h/month on the free plan)** was running ~12–13 min per working day (would run out in
  ~3½ weeks; the old account got blocked for this). Cut on 30 Nov: live Zoho sync every **10 min** (was 5;
  `LIVE_EVERY_MS` in `zohoSync.ts`), background tabs don't send the sync heartbeat (`AppShell.tsx`), Logistics order list
  cached 1 min (`api/logistics-po` `listCache`). Owner to re-check the chart in 2–3 days; target ≤ ~8 min/working day.
  Keep new features light on server CPU (cache, don't rebuild big lists per request).
- Repo still PUBLIC on GitHub — remind the owner to make it private.

**Session 40 built (details in "Session 40 notes" below):**
1. Card scanner: FSAI card fixed (`cardScan.ts` + test). Invoice Converter: × to remove other attachments / PI files,
   same-name files not attached twice. Sprints edit box no longer reset by the 30 s refresh. Fulfillment: generating
   certificates from Training Completed skips the gratitude step. Screen-fit fixes (laptops / phones).
2. **Logistics Follow-ups** (Inventory, `/logistics-follow-ups`, `src/components/logistics/*`, `src/lib/poIntake*.ts`,
   `src/lib/sureship.ts`, route `/api/logistics-po`). Tabs **Orders | Waiting for PO | Training logistics**.
   - Orders: POs from **po@thinkhealth.in** (connected 30 Nov, alias mailbox; checked ≤ every 3 min on page open) or
     "+ Add a PO", plus **every Zoho PI since 1 April** (`importZohoPis`, linked to its quote by reference). 5 tiles
     (New PO · Packing · Shipping · Needs attention · Delivered), list latest first, order pane = progress strip + one
     "Next" card + folded Items / Quote & PI / Packing steps + SureShip timeline.
   - Our steps (strict order): Check stock → Start packing → Create label → Confirm address → Call shipment company.
     **From "Shipment sent" on, SureShip does everything** (tracking, customer WhatsApp/email, delivery, thank you); we
     only copy its status and show which customer messages it sent automatically (booked / out for delivery / delivered
     = our thank you) + receipt.
   - **SureShip**: thinkhealth-logistics.onrender.com, login saved in kv `sureship` (via the page), shipments read
     ≤ every 30 min into kv `sureship_ships`.
   - Waiting for PO: goods quotes since 1 April with no order; "PO received" (file or verbal) starts the order.
   - **Not yet tried live** (they write to Zoho): Make item, Make quotation, Make PI from this page — first time with
     the owner watching.
   - Item reading from PO PDFs is best-effort (~⅔ of old POs); customer guess ignores our own name/address.

**Session 41 (30 Nov), not pushed:** Shikha's star on Quotations — her login only (`isShikha` in roles.ts, not Admin):
★ on a customer's last quotation when she emailed it from her login (`emailedBy`: `quoteEmailLog.by` = her name, or
`quotationsSent` byId + sent), ★ on her emails in the quote view, and **Check mail** next to Open in Zoho Books = popup
with her emails as sent. The message text is now kept in `quoteEmailLog.body` (from 30 Nov; never the coordinator's
login box, which has a password) and only sent back to whoever sent it. (Pushed `e723c48`.)
- Logistics: an order whose PO gave no item lines takes the **picked quotation's items** (`fromQuote` in
  `poIntakeServer.ts`: on pickQuote, and `fillFromQuotes` in poList for ones already picked; Items stay folded).

**Next:** the owner has a **new task** — start there. Open items if asked:
1. Watch Vercel CPU after 2–3 days; if still high, look at the heaviest routes (sync, pipeline, overview).
2. First real Make PI / Make quotation from Logistics Follow-ups with the owner.
3. Card scanner: more photos in `D:\download\Shared Office Download Folder\Jasmeet\cards` → fix `cardScan.ts` + a test each.

---

## Session 40 notes (older)

_(This was the session 40 start block, then its notes.)_

_Written Mon 30 Nov 2026, end of session 39 (27–28 Nov). Owner: Sumit; Jasmeet Singh (he/him) may be typing. Rules:
**push only on "push"; short replies in plain words.** Never print secret / PIN values; never write test data to cardEvents._

**Where things stand (all pushed, last `2f0d4a0`):**
- Live: `training-dashboard-zeta-ten.vercel.app` (+ work. / training.thinkhealth.in). Ignore failed statuses from `-xfwl`.
  The new account ALSO has a second project **`training-dashboard-n5zt`** building every push (double build use) — owner
  to check which project holds the domains and delete the extra one. After a push, tell the owner to **Ctrl+Shift+R**.
- Find POs auto-scan stays OFF (`PO_AUTO_SCAN = false`). Card scanner live (`card-scanner-sigma-two`), ~4–6 s per card;
  still only ONE sample card in `D:\download\Shared Office Download Folder\Jasmeet\cards` (reads fully right). No rule
  work possible until the owner adds more photos there.
- Repo still PUBLIC on GitHub — remind the owner to make it private.

**Invoice Converter — what session 39 built (see the bullets in the s39 block below for file/route details):**
1. A report whose name carries the PO number is an attachment, not a "second PO" (`splitAttachments`).
2. **DSC signing (replaces Zoho Sign's Merge & draft):** "Sign with DSC" queues the merged PDF (`src/lib/dscJobs.ts`);
   the **signer PC = Sumit's PC** (`d:\Projects\Training Dashboard\dsc-signer`, local git only, v1.1.0, auto-starts hidden,
   paired to work.thinkhealth.in, **PIN saved** via save-pin.cmd) picks it up, signs with the token (mToken, PantaSign
   Class 3 "SUMIT SHAH", valid to 19 Sep 2028), sends it back; it lands on the invoice as "Invoice <n> signed.pdf" and
   downloads for whoever clicked. Anyone with converter access can sign (owner's choice). Worked live (2026-01-589, -602,
   -609). Stamp: under the T&C "Bank Address" line on the invoice's first page. Signer log: `%APPDATA%\ThinkHealthDSC\signer.log`.
   If the page says "signer PC is off" or signing fails "token isn't plugged in": the pendrive is out / PC off.
   Setup for another PC: page → "Set up the signer PC" (Sumit/Admin), download `public/dsc-signer.zip` (rebuild with
   `node build.mjs <zip>` in dsc-signer after signer changes).
3. **Views:** grouped **By customer** (default) | **Latest invoices** (one list, newest first) toggle.
4. **One picker** for Download PDF and Sign with DSC: tick parts, numbered 1, 2, 3 = order in the PDF (Invoice, PO,
   E-way bill, PI, each attachment by its Zoho name — invoice's then PI's, same names once).
5. **Every PI is listed** (1,133, from salesDocs) with its invoices inside (`PiBlock`): PO number on the PI (+ its invoices),
   Attach PO PDF (PI + its invoices without one), + Add files to the PI, PI picker (PI / its invoices / its files).

**Session 40 (30 Nov), not pushed yet:** PI 1267 is in salesDocs and passes the page's search filter (server side OK);
PO save on a PI checked: `PUT /salesorder/{id}/customfields` answered "Custom Fields Updated Successfully" (same value
written back on 1267). Card scanner: 2nd card (FSAI, `1000145378.jpg`) fixed in `cardScan.ts` — "www. x" with a space,
Association/Federation/Council as company words, company line with a website on it, PIN not taken from phone digits,
branch-city lists ignored for city/state; test added.
**Logistics Follow-ups (new page, Inventory, 30 Nov):** POs from po@thinkhealth.in (Admin must connect it on the page —
not connected yet) or "Add a PO PDF" → `logiPos`. Items read off the PDF (`poIntake.ts`, best-effort; scans OCR'd in the
browser), matched like Sheet → Quotation (shares `boqMemory`), stock from Analytics. Case 1: customer's quotes ranked vs
the PO → pick → Make PI (PO number + PDF attached via `attachPiPo`). Case 2: Make quotation from PO (draft or emailed) →
"Customer accepted · make the PI". Then story steps ticked by hand (WhatsApp steps are just ticks for now).
Server: `poIntakeServer.ts`, route `/api/logistics-po`. Tested live read-only with 1046.pdf (26 lines, quote 98% match), test PO deleted.
Plan approved (`~/.claude/plans/fizzy-scribbling-feigenbaum-*.md`). Done since, NOT pushed: our steps stop at "Call
shipment company" (notes per step, amber 2 d / red 5 d waiting), then one "in Sureship" chip — **from Shipment sent on,
Sureship does everything; we only copy its status** (phase 5, waiting on Sureship access from owner). Ship-to address +
who to call shown at Confirm address. Same file twice refused (sha256), photo POs (OCR in browser), email-body POs.
Tabs: "PO orders" | "Training logistics" (Arti's board via `FollowUpBoard only="logistics"`; still on Follow-ups too).
**SureShip connected (30 Nov):** `src/lib/sureship.ts` signs in (POST /api/auth/login → JWT) and reads GET /api/shipments
(all, ~1.8 MB) at most every 30 min when the page opens; slim copy in kv `sureship_ships`, login in kv `sureship`
(saved via the page, never in code). Shipment ↔ order by `zohoShipment.salesorderNumber` (PI) or invoice number of that
PI. States: delivered = done; exception/followed up/unknown tracking/no update 5 days = needs attention; else on its way.
Filters "Needs attention" / "Delivered". Rules + tests in `poIntake.ts` / `tests/sureship.test.ts`.
**Redo (30 Nov, owner: "less cluttered, see all POs and progress"):** tabs Orders | Waiting for PO | Training logistics
(`src/components/logistics/`: OrdersView, OrderPane, SureshipTimeline, WaitingForPo, parts). Orders = 5 tiles (New PO ·
Packing · Shipping · Needs attention · Delivered, `orderStage()`), slim list (needs-work first), order pane = progress strip
+ one "Next" card + folded Items / Quote & PI / Packing steps + SureShip timeline with "Customer told · auto" from
`bookedNoticeSentAt` / `outForDeliveryNoticeSentAt` / `deliveryNoticeSentAt` (delivered message = our thank you) + receipt.
Zoho PIs since 1 April (all, verbal too) linked to their quote by reference; quotes without an order only in Waiting for PO
(`?openQuotes=1`). Strict step order kept (owner).

**Next:**
1. Owner checks the PI rows after Ctrl+Shift+R (on 28 Nov a search for "1267" showed nothing — that page was older than
   the 14:21 deploy; Performa-25-1267 IS in salesDocs, draft, J P Morgan India). If it still doesn't show, debug the
   `shown` filter / customer grouping in `InvoiceConverter.tsx`.
2. **Untested live:** saving a PO number on a PI (`setPiPo` → `PUT /salesorder/{id}/customfields`). If Zoho refuses,
   check the endpoint/body and fix.
3. Card scanner: wait for more photos; then fix `src/lib/cardScan.ts` + one test per card.
4. Ideas not built: PI rows in the "Latest invoices" view.

---

## Session 39 notes (older)

_(This was the session 39 start block.)_

_Written Fri 27 Nov 2026, end of session 38. Owner: Sumit; Jasmeet Singh (he/him) may be typing. Rules: **push only on
"push"; short replies in plain words.** Never print secret / PIN values; never write test data to cardEvents._

**Where things stand:**
- Live on the NEW Vercel account: **`training-dashboard-zeta-ten.vercel.app`** (+ work. / training.thinkhealth.in).
  Ignore failed statuses from the old blocked `-xfwl` project.
- **Find POs automatic scanning is OFF PERMANENTLY** (`src/lib/poAuto.ts` `PO_AUTO_SCAN = false`). The button still scans.
- **New separate app: card scanner** (owner: "a new application … sole purpose would be to scan"). No paid service.
  - Code: `d:\Projects\Training Dashboard\card-scanner` → GitHub `thinkhealthcareandsafety/card-scanner` (private) →
    Vercel project on the new account: **`https://card-scanner-sigma-two.vercel.app`**.
  - `POST /api/scan` with the image bytes → `{ text, lines, confidence, turned, ms }`. `GET /api/scan` = health check.
  - `read.js`: sharp cleans the photo, Tesseract (standard English model in `lang/`, 23 MB) reads it plain + cleaned,
    upright or turned 90°/270°, keeps the best way up. About 2 s per card. CORS only for work.thinkhealth.in,
    `training-dashboard-*.vercel.app`, localhost, 192.168.*.
  - The dashboard (`src/components/ExternalLeads.tsx`, `CARD_SCANNER`) sends photos there first (shrunk to 2400 px JPEG)
    and falls back to reading in the browser (`src/lib/pageRead.ts`) if the scanner can't be reached.
  - Labels are worked out in the dashboard by `src/lib/cardScan.ts` `parseCard()` (tests in `tests/cardScan.test.ts`,
    incl. the real Armor Fire card). Sample photos: `D:\download\Shared Office Download Folder\Jasmeet\cards` (only one
    so far, reads fully correctly).

**Next:**
1. Check the scanner deployed (open `/api/scan` on it; the first push was at the end of session 38). If Vercel shows a
   build error, read it and fix in the card-scanner repo.
2. Owner tries "+ Add a lead → Auto-Fill Via Picture" on real cards. Each wrong reading: put the photo in the cards folder,
   run it through the scanner, fix `cardScan.ts` rules (add a test per card).
3. Repo still PUBLIC on GitHub — remind the owner to make it private.

**Scanner FIXED 27 Nov** (builds had failed: includeFiles over 256 chars; live now, ~4 s per card). Old note: (504 FUNCTION_INVOCATION_TIMEOUT at 60 s; locally 2 s). Already tried: shipping
tesseract.js / -core files via `includeFiles` (vercel.json) and a 25 s start-up limit — still timing out. Last push adds a
40 s answer limit (best reading so far) and **`GET /api/scan?check=1`**, which reads a small test picture and lists how
long each step took: open it first to find the slow step (reader start, or each reading). Ideas: smaller picture
(1600 px), skip the cleaned reading, the fast model, or a CPU-heavier setting. The dashboard gives up on the scanner after
30 s and reads in the browser, so External Leads still works meanwhile.

**Invoice Converter (27 Nov, pushed):**
- New 6th column **"Other attachments"**: "+ Add" picks any files (many at once), each attached to that invoice in Zoho
  under its own name (`attachExtra`, multipart `which: "extra"`); the column shows only the names (`ConvInvoice.others`
  = files that are neither PO nor e-way bill).
- "Merged PDF" link → **"Download PDF ▾"** with 4 choices: Invoice / Invoice - PO / Invoice - Attachment / Invoice -
  PO - Attachment, in that order inside the PDF (`GET ?merged=<id>&with=po,others`; "po" brings the e-way bill too; no `with` = old merge, used by
  Merge & draft). Files that aren't PDF or picture are left out and named (`x-skipped` header).
- **Fix 27 Nov (s39):** a file whose name carries the PO number but isn't the PO (`WCC_…_6570080_…Report.pdf` on 2026-01-552)
  was dropped as a "second PO". Now `splitAttachments()` (invoiceConverterRules.ts): one PO (named "PO …" first), the rest are attachments.
- **Sign with DSC (27 Nov, s39)** replaced "Merge & draft" (Zoho Sign; `startDraft` kept). Same 4 choices → merged PDF
  (`x-sign-at` = stamp spot from `dscSpot()`) → **local DSC signer** on the owner's PC
  (`d:\Projects\Training Dashboard\dsc-signer`, local git only, `http://127.0.0.1:47123`, Node + `sign.ps1` .NET SignedCms
  with the token's cert from the Windows store; token window asks the PIN) → signed PDF uploaded (multipart `which: "signed"`,
  `attachSigned`) as "Invoice <n> signed.pdf" (older one deleted); `?signed=` downloads it; "Signed · Download" in the cell.
  Signed copy never counts as an attachment. Start: `Start DSC signer.cmd` or `install-autostart.cmd`. Chrome asks once to
  allow the site to reach this PC (local network access) — allow. Worked with the real token on 28 Nov (2026-01-602). Stamp
  spot (28 Nov): under the T&C "Bank Address" line on page 1 (`findBankLine`), else left of Authorized Signature.
- **DSC from anyone (28 Nov, s39):** `src/lib/dscJobs.ts` queue (`dscJobs`, `dscSigner` collections). Sign with DSC → `dscSign` queues
  the merged PDF; the signer PC (paired once: "Make this PC the DSC signer", Sumit/Admin, key → 127.0.0.1:47123/pair) polls
  `?dscNext` with `x-dsc-key` every 10 s day / 60 s night, signs with the PIN saved by `save-pin.cmd` (DPAPI, `%APPDATA%ThinkHealthDSC`),
  posts it back; the page polls `?dscJob`. Jobs fail after 30 min waiting / 5 min signing. Every converter user may sign (owner).
  Signer 1.1.0 running on this PC, NOT yet paired, PIN NOT yet saved (owner does both). Unattended PIN path untested until save-pin.
  Download: `public/dsc-signer.zip` (~200 KB, made by `node build.mjs <zip>` in dsc-signer; rebuild after signer changes).
  Page: "Set up the signer PC" (Sumit/Admin) = 4 steps (Node.js, download + install-autostart, Connect this PC, save-pin).
- **PI menu (28 Nov, s39):** under each invoice number "PI Performa-… ▾" (`PiMenu`): Download PI / Download PI - Attachment /
  + Attach to PI (any files, to the sales order in Zoho). `src/lib/piFiles.ts` (sales order from salesDocs by PI number, else invoice detail);
  route `?piFiles=`, `?piPdf=&with=others`, multipart `which: "pi"`. Not yet tried live.
- **One picker (28 Nov):** Download PDF and Sign with DSC open the same `PartPicker`: tick Invoice / PO / E-way bill / Attachments /
  PI / PI attachments; numbers 1,2,3 = order in the PDF. `?merged=&parts=pi,invoice,po` and `dscSign {parts}` (`partsFrom`, `mergedName`;
  old `with=` kept). DSC stamp goes on the invoice's first page wherever it falls (`mergeParts` returns `starts`). PI menu = attach + list only.
  Attachments are one tick each by their Zoho name (`doc:<document id>`, invoice's then PI's, same names once: `?mergeFiles=`, `attachmentChoices`).
- **All PIs in the converter (28 Nov):** `converterData` adds every non-void PI from salesDocs (`ConvPi`, `groupByCustomer(list, pis)`);
  `blocksWithPis` = each PI a block (`PiBlock`: PO number → PI + its invoices via `setPiPo` = PUT /salesorder/{id}/customfields (UNTESTED live),
  Attach PO PDF → PI + its invoices without one (`attachPiPo`), + Add files to PI, Download PDF picker `PiPicker` = PI / its invoices / its
  files via `?piMerged=&parts=pi,inv:,doc:`). Invoices inside a PI hide their own PI ▾ menu. Latest-invoices view has no PI rows.
- Owner signs merged PDFs with his DSC token (mToken CryptoID, PantaSign Class 3, valid to 19 Sep 2028) in Adobe Reader:
  unblock the downloaded file first (Protected View greys out "Digitally sign"); cert is in the Windows store, no PKCS#11 setup.

---


## Session 38 notes (older)

_Written Thu 26 Nov 2026, end of session 37 ("Master Session 1", 24–26 Nov). Owner: Sumit; Jasmeet Singh (he/him) may be
typing. Rules: **push only on "push"; short replies in plain words.**_

**Update 27 Nov (session 38):** back up on the NEW Vercel account (team workthinkhealth-1224, project training-dashboard,
**`training-dashboard-zeta-ten.vercel.app`**); work. + training.thinkhealth.in moved (thinkhealth.in deleted from the old
account); 12 env vars set (CRON_SECRET added by owner; also new GitHub repo secret CRON_SECRET, there was none before).
Pushed `240f0bd` (Reports button). Local: workflows → zeta-ten, `LoadBar.tsx` (bar + seconds, both layouts), live sync every
5 min (`LIVE_EVERY_MS`), customer/vendor folders hourly (`state.foldersAt`), margin memo 10 min. Push status check = the
new project's Vercel status context.

**Later on 27 Nov (all pushed, last `6d729d1`):** margin counts a cost of 0 / no cost as ₹0; payments join an invoice only
once its training card is merged in; **External Leads** (Sales; `externalLeads*.ts`, `cardScan.ts`, `ExternalLeads.tsx`,
`/api/external-leads`: by hand or visiting-card photos read in the browser, in-page camera, customer or vendor, Customer
type + Sector, made in Zoho Books on the live site only); phone layout (one-row bottom bar + More sheet, Sync in the top
bar). **Find POs automatic scanning is paused PERMANENTLY (owner: "pause it permanently") — `src/lib/poAuto.ts`
`PO_AUTO_SCAN = false`; never turn it on unless the owner asks. The button still scans.** The PO folder files were renamed
to their PO numbers from this PC (`Z:\Public Share\WORKSPACE\THCAS\PO\PO`, undo list `d:\Projects\Training
Dashboard\po-rename-undo-2026-11-27.json`). Vercel usage on 27 Nov afternoon: 50 s of 4 h.

**⚠ (was) THE SITE IS DOWN.** Vercel paused the old account (Hobby): **Fluid Active CPU 3 h 52 m / 4 h** used; "Unpauses in 29d".
All three addresses answer **402 DEPLOYMENT_DISABLED**, deploys fail with "Account is blocked." (incl. training.thinkhealth.in,
the client portal). Owner can't buy Pro now. **Plan agreed (26 Nov): a new Vercel account** (owner's new email, Hobby;
team "workthinkhealth-1224's…") importing the same repo `thinkhealthcareandsafety/trainingDashboard` (master), project name
"training-dashboard". Owner was on the "New Project" screen asking about environment variables when the session ended.
- **Env vars to paste** (values from the old project: Settings → Environment Variables, still visible while paused; local
  `.env.local` has only the first ten): ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, ZOHO_ORG_ID, ZOHO_API_BASE,
  ZOHO_ACCOUNTS_URL, MONGODB_URI, MONGODB_DB, CLEAR_LOGS_PIN, ADMIN_PIN, **CRON_SECRET**, **SESSION_SECRET** (if missing,
  everyone must sign in again), TS_GMAIL_APP_PASSWORD (Total Supply mail), ZIA_FLOW_URL + ZIA_FLOW_SECRET, PORTAL_BASE_URL,
  ZOHO_DAILY_LIMIT, any REPORT_* / ZOHO_MAIL_* set there. Never print values.
- **Domains:** remove work.thinkhealth.in + training.thinkhealth.in from the OLD project (Settings → Domains), add them to
  the NEW one. Cloudflare already CNAMEs to Vercel; if Vercel asks for a TXT verification, whoever controls the Cloudflare
  account (owner can't see it) must add it.
- **After the new project exists:** update the GitHub workflows' URLs (`.github/workflows/overview-report.yml`, zoho-sync)
  from `training-dashboard-xfwl.vercel.app` to the new address; GitHub secret CRON_SECRET must match; push recipe below now
  checks the new project's Vercel status context instead of "-xfwl".
- Told the owner honestly: a second free account to dodge limits is against Vercel's terms and may be blocked; the same app
  will burn 4 h again fast unless server time is cut.

**Local, not committed:** `src/app/(staff)/reports/page.tsx` — Reports load only after a button ("Display reports"; owner
wants the label **"Click to see reports"**). Build and tests passed.

**Owner's open requests (26 Nov), in order:**
1. Get live on the new account (above), then push.
2. Reports: nothing computed until "Click to see reports" (done locally, rename the button).
3. **A loader on every screen: a bar that fills, with the seconds counting**, so nobody thinks it's stuck.
4. **Cut server time** without changing what people see: live updates stay as they are (owner: "live update is fine");
   server runs the Zoho sync at most every 5 min although tabs check each minute; heavy sync steps (customer / vendor
   folders, PO folder) hourly; margin memo 10 min instead of 1. **Find POs: leave as it is, owner will discuss later.**
5. Repo is **PUBLIC** on GitHub (holds business notes incl. HANDOFF); owner told to make it private (GitHub → Settings →
   Change visibility). Check the push/status recipe still works after.

**Built this session (all pushed, last = `8d5b0fb`, NOT deployed after `65ecfca` because of the block):** themes on the
account + 6 new; Templates dashed boxes editable; customer folders (I148) + vendor folders in WorkDrive PURCHASE + backfill
(681 customers / 358 vendors) + same-name customers split inside ("City - GSTIN"); app icons from sites; Sprints people
filter; new task needs description, dates today → +7 days; all 71 Zoho apps on the home page + right-click Pin (per person,
uiPrefs `appPins`); apps A to Z with the dashboard first + heartbeat icon (`src/app/(staff)/icon.svg`,
`public/dashboard-icon.svg`; old Next favicon moved to `src/app/training/icon.ico`); "Think Health Dashboard" name; soft and
airy look (globals.css tokens, floating sidebar, sign-in, home, converter); Invoice Converter moved to Inventory; **Find POs**
(WorkDrive folder `metokf3e113be57704e23b82663cf7c1b9ab1`, strict number matching in `poMatch.ts`, scans read **in the
browser** with Tesseract from `public/ocr`, live scan log per scan with preview; `poFolder.ts`); attachments named with the PO
number count as the PO (`poFileTest`, invoice 2026-01-593); **margin report** (Overview top, Sumit / Ashish / Shikha /
Nikita / Admin only, 404 for others; `margin.ts`, `marginServer.ts`, `/api/overview/margin`; in Sumit's 7 pm PDF, sent from
learn@ because hello@ is Priyanka's mailbox). Excel "Sales driven marketing data" made for the owner in Downloads (not in repo).

**Still open from before:** Sprints: new tasks for people without a Zoho login add Priyanka (hello@) in Zoho; Admin adds
itself invisibly — owner hasn't said "stop it". "split vendors", "show the spellings", "build it", "remove it" (old worktree).

## Session 37's start block (done)

_Written Tue 24 Nov 2026, end of session 36 (23–24 Nov), for the next Claude Code session and the owner (Sumit; Jasmeet
Singh, he/him, sometimes types in these sessions — don't assume who is typing)._

**State.** **Live = `03b20c8`** on work.thinkhealth.in, training.thinkhealth.in and training-dashboard-xfwl.vercel.app (Vercel
`-xfwl` success, sites 200). Nothing local except this handoff. Push only when the owner says "push": `timeout 120 git push
origin master` from the **Bash tool** (it stalled silently once: confirm with `git fetch; git log -1 origin/master`), then
`curl -s https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/statuses` (the `-xfwl` entry;
there is no `gh` here) and curl the three sites. Standing rules: **push only on "push"; short replies in plain words.**

**Start checklist.** `git fetch`; `git status`; `git log --oneline origin/master..master`; `npm test` (**389** pass);
`npx tsc --noEmit -p tsconfig.json` (a stale-route error means delete `.next/dev/types`). Next.js is 16.4.6; the full build
passes and the security stop is gone.

**First: ask the owner (one AskUserQuestion round).**
1. **Customer folders (Sprints I148, due Thu 26 Nov):** has Admin reconnected WorkDrive? Items → any item → Add PDF → Zoho
   WorkDrive → **Connect again** → a new Zoho API console code with `WorkDrive.files.READ,WorkDrive.files.CREATE`. Then one
   new customer in Books, and check its folder in SALES. The owner said "we will do this later" on 23 Nov.
2. **Themes:** the owner asked "more themes?". Offered, unanswered: (a) the apps home page (`launcher.css`) follows the
   chosen theme (today only plain light / dark), (b) the theme saved to the account instead of the browser, (c) new themes.
   There are 24 today (9 light, 7 dark, 8 full); "25" in chat was a miscount.
3. **Not tried for real yet:** a real template save in the new editor; the first Zoho draft from Sheet → Quotation; the first
   Excel download with item pictures. Did any of them go wrong?
4. **Tidy-up:** remove the stale worktree `../trainingDashboard-next-upgrade` (branch `next-security-upgrade`; the upgrade is
   on master)? The owner never answered.

**Closed, don't raise again:** Zoho Sign (the owner signs by hand; see below), IndiaMart leads (I63, "skip the indiamart"),
e-invoicing (only if the owner brings it up). Jasmeet's open Sprints tasks on 23 Nov: I148 (in progress), I63 (on hold).

**Session 36 in short (23–24 Nov), all live:**
- **Next.js 16.4.6** (`29d6239`). Jasmeet was put on his 20 Sprints tasks (I88 left out).
- **Invoice Converter: Replace** an attached PO / e-way bill PDF (`a274f98`); owner: works.
- **Sheet → Quotation** (`31a6d14`, `28d8d06`, `03b20c8`): own page `/reports/sheet-to-quotation`; "Make Zoho draft"; **New
  items** tab (list only, the owner makes items in Zoho by hand; weak matches stay until confirmed); item pictures in the
  Excel download (`src/lib/xlsxPictures.ts` adds the drawing parts with Node's zlib, because SheetJS can't write pictures).
- **Apps home page** at `/` (`Launcher.tsx`, `launcher.css`): big icons, Training Dashboard first, then links Admin adds
  (`/api/apps`, collection `launcherApps`), opening in the same tab. Overview is `/overview`. The folders page inside Training
  Dashboard was built, then **dropped** ("scrape it, just keep the application page", `20bf78d`): the tile goes to
  `homeOf(member)` and `/dashboard` forwards there. Several looks were rejected first: the owner wants it minimalist.
- **Sidebar** in sections from `src/lib/apps.ts` (Overview / Sales / Inventory / Utilities), coloured icon chips, clean
  bottom. Sync now, sync log, theme palette, Analytics (Admin) and Sign out sit top right (`HeaderTools` in `AppShell.tsx`),
  also on Follow-ups.
- **Customer folders** (`b646008`, `src/lib/customerFolders.ts`): each customer created in Books after the first sync gets an
  empty folder in WorkDrive SALES (`yn5nx6650c0d9b6824a37b5d47b05db8a09fc`). Rides on the Zoho sync; state in kv
  `customer_folders` {since} and collection `customerFolders`; shown in the sync log. A same-named folder is reused. Does
  nothing until the reconnect. The sample CLIENT NAME folder stays. The owner chose an empty folder, new customers only.
- **Templates editor** (`9c4b7d1`, `FillInEditor.tsx`, `fillin.css`): `{codes}` show as boxes in plain words, "+ Add a
  detail", plain help. The saved text format is unchanged (`templateText.ts`).

**Zoho Sign, what we learned (24 Nov).** The API self-sign draft for 2026-01-562 opened with its boxes in the right place, but
**Finish said "Insufficient Zoho Sign credits"**. Files the owner uploads by hand finish free. Likely cause: anything made by
the API counts as an API envelope (Zoho's pricing page); no source confirms this exact case. The session 35 notes below that
drafts need no credits are true only for *making* one. Zoho's Full name box shows "Sumit Shah Shah" (the Zoho profile). The
owner picked "Always Sumit A Shah" for that box, then closed the topic: **Merge & draft is unchanged.**

**Known limits, not yet checked or fixed:**
- Templates: the words inside a dashed (optional) box can't be edited, only deleted. The editor was tested by typing and
  inserting in a preview, not by a save.
- Customer folders: the create call has only run against a stub. Chat said "about 15 minutes"; check the real sync timing. Two
  customers with the same name share a folder. `listFolder` reads at most 500 entries, so past that the same-name check
  could miss one.
- Pictures: checked in Excel with a sample of 3 real item pictures, not through `exportQuote` (there was no saved quotation).
  One or two Zoho calls per item at download; big sheets not timed on Vercel. Only PNG / JPEG / GIF.
- The Sheet → Quotation page and Templates were not opened signed in on the live site; only HTTP 200 was checked.

**Local-only things (not in git, excluded in `.git/info/exclude`):** `src/app/training/zz-preview/` (portal, `launcher`,
`templates`) and `src/app/(staff)/zz-shell/`. `launcher` and `templates` use made-up data; run `npx next dev -p 3998`. Never
commit them. Stop stray `next dev` node processes afterwards.

**Traps learned in session 36:**
- Patch scripts: write them with the Write tool and run them (heredocs break on apostrophes).
- `npm i` of a new package (exceljs) was **denied by the auto-mode classifier**: ask the owner before adding a dependency.
- `globals.css` is loaded only by the `(staff)` layout: a component's own CSS goes in its own file.
- The test DB fake has no `insertMany`, `deletedCount` or `matchedCount`. tsc refuses the regex `s` flag in tests: use `[^]*`.
- WorkDrive URLs need encoded brackets: set `page[limit]` with `searchParams`.

---

## Session 36's start block (history)

_Written Mon 23 Nov 2026, end of session 35 (20–21 Nov), for the next Claude Code session and the owner (Sumit; Jasmeet
Singh, he/him, sometimes types in these sessions — don't assume who is typing)._

**State.** **Live = `c1569b0`** on work.thinkhealth.in, training.thinkhealth.in and training-dashboard-xfwl.vercel.app (Vercel
`-xfwl` success, sites 200). Nothing local except this handoff. Push only when the owner says "push": `git push origin
master` from the **Bash tool**, then check `curl -s https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/statuses`
(the `-xfwl` entry) and curl the three sites. Standing rules from the owner: **push only on "push"; short replies in plain
words.**

**Start checklist.** `git fetch`; `git status`; `git log --oneline origin/master..master`; `npm test` (**378** pass);
`npx tsc --noEmit -p tsconfig.json`. A full `npm run build` on this PC stops at Next.js's own *SecurityFatalError* (16.4.3
has an advisory) after compiling fine; Vercel still deploys. `next dev` stops on its first start to show the same notice —
start it a second time (background).

**First: ask the owner (one AskUserQuestion round).**
1. **Training portal revamp** (live since 21 Nov): has a coordinator or participant used it? Anything to change? (Step by
   step, live podium leaderboard, "training confirmed" moment, navy quiz, My report with every answer.)
2. **Next.js 16.4.6 security upgrade**: ready in the worktree `../trainingDashboard-next-upgrade` (branch
   `next-security-upgrade`, package.json + lock changed, uncommitted; tests / tsc / build passed there on 20 Nov). Merge it
   into master? (It also clears the local build stop.) The worktree is based on `838e588`, so redo the bump on master
   rather than merging the stale branch.
3. **Jasmeet's 20 Sprints tasks** (24 found, 4 already show him): put him on them, keep thinkhealth.directory — the dry run
   was shown, **"write it" was never given**. Script: scratchpad `jasmeet-assign.ts` (gone with the scratchpad; rebuild from
   `zohoSprints.updateTask` with `users` + `was`).
4. **Zoho Sign "Sign yourself" draft**: did invoice 2026-01-562 (Tata, draft 58454000000145046) open as Sign yourself with
   the signature / date / name boxes, and did Finish work without credits? (Account has 0 credits; sending through the API
   is refused; drafts are free.)
5. **E-invoicing (owner asked 20 Nov, then "ignore")**: JLL invoices 541–544 and 555 are GST treatment *Consumer* with no
   GSTIN (so not IRP-eligible); 552's GSTIN `29888CL2089B1Z0` doesn't look valid. Only mention if the owner brings it up.

**Session 35 in short (20–21 Nov), all live:**
- **Zoho Sign → Merge & draft** (`74de69f`, `dcd59f3`): Invoice Converter builds the merged invoice + PO + e-way bill PDF and
  makes a Zoho Sign **self-sign draft** (`createDraft` in `zohoSign.ts`: POST /requests `self_sign:true`, then PUT the
  Signature / Sign date (dd/MM/yyyy) / Full name fields on the self action, `field_type_id` from GET /fieldtypes), placed
  left of the invoice's "Authorized Signature" label (`findSignLabel` / `signBoxes` in `pdfMerge.ts`), opened at
  `https://sign.zoho.in/zs#/request/new/<id>`. Never submitted. Names: letters, digits, spaces, `- _ . ( )` only ("·" refused).
  Owner: "Zoho Sign only" — no dashboard-drawn signatures.
- **Calendar** (`52f27f3`): everyone sees every entry (`seesWholeCalendar` true); changing / deleting / marking done stays with
  the maker, the people in it and full access (`canEditEntry`).
- **Sprints comments** (`aaeef6c`): a task's Zoho Sprints comments in its panel + "Add comment" (Ctrl+Enter). API (found by
  probing; not in the docs we could read): GET `/team/{t}/projects/{p}/sprints/{s}/item/{i}/notes/?index=1&range=N` (no
  `action`!), POST same path with `name` = HTML. Zoho writes it as the connected user (Admin), so the text starts with
  `<b>Full Name:</b>` and the dashboard shows that name (`commentHtml` / `commentsOf` in `sprintsRules.ts`). Edit / delete:
  in Zoho only (delete URL unknown). Cards show `commentCount`.
- **Invoice Converter → Sheet → Quotation** (`670f935`, owner: "BOQ was just an example"): upload any customer item sheet
  (.xls/.xlsx/.csv, SheetJS 0.20.3 from cdn.sheetjs.com) → item table found per sheet → each line matched to our Zoho items
  (`boq.ts`: recall + precision word scoring, make bonus, synonyms; weak = "check") → priced from the line's remembered rate
  (`boqMemory`), else our last quote / invoice, else Zoho rate → save (temporary quotations in `boqQuotes`) → Download Excel
  (their sheets + Rate / GST % / Amount / Our item + a Quotation sheet). Not done (ask if wanted): item pictures in the
  download; "make a real Zoho draft quotation".
- **GST year fill** done on 20 Nov (522 documents read, 0 left).
- **Training portal revamp** (`6607ae5`, `16f7b9f`, `e56bf67`, `c1569b0`):
  - Coordinator card = the progress track + **only the current step**: Decide (quote + What's included + Accept / Decline)
    → Register your team (what was sent while we confirm, "Are you attending too?" card, QR + link, list) → Training day
    (Start / End with an in-page confirm, big QR + present count, **live leaderboard**) → Completed (training report on top,
    leaderboard + WhatsApp share, figures, certificates, quiz report). One "Training details" fold; participant list folded
    on the day (still mounted: the live count comes from it); no tick boxes before the training day; New QR under "More";
    plain labels (Joined by link / Added by you / invoice). Header without programme icons; Our programmes folded.
  - **"Your training is confirmed"** full-screen moment once per training per browser (localStorage `th.confirmed.<id>`),
    then "Next, let's get your team registered".
  - **Leaderboard** (`Leaderboard.tsx`, shared): podium (gold / silver / bronze tints in `portal.css`) + ranked list, FLIP
    row animation, Live pulse; refreshed via `useLive(["work"])` and `watchChanges(url, 2000)` while a training day or quiz
    is on (`live.ts` takes an interval now).
  - Participant page = a **steps card** (Registered → Mark attendance ("open the link your coordinator shares, or scan the
    code") → Take the quiz → Your result → Good Samaritan certificate (email box right there if missing)); On / At / For on
    top before and after the training day, hidden on the day; the leaderboard first once they've sent the quiz.
  - **Quiz** in the portal's navy / Manrope (owner chose this over the AED campaign look); "3. What is…" on one line;
    "Question 3 of 30" + one progress bar + "My page" exit; no points or rank anywhere for participants (% and "24 of 30
    right").
  - **My report** lists every answer they chose (✓/✗ + right answer once revealed).
  - Quiz report "Time vs score": back to the scatter (owner tried columns, reverted), with legend, axis names, dashed pass
    line and one plain takeaway sentence.
  - Joining via the old `/join` link now **requires an email** (`join()` in `portalTrainings.ts`).
- One-off for the owner: `D:\Projects\BOQ - Security (filled).xls` (Make redone, pictures, Rate / Total) via Excel COM.

**Local-only things (not in git):**
- Portal preview with made-up data: `src/app/training/zz-preview/` (Preview.tsx + page.tsx), excluded in `.git/info/exclude`.
  Run `next dev -p 3998` and open `http://localhost:3998/training/zz-preview` (black stage bar at the bottom). Keep it
  excluded; delete if it ever gets in the way.
- `../trainingDashboard-next-upgrade` worktree (see question 2).

**Traps learned in session 35:**
- Dev React mounts twice: an "alive" ref cleared in a cleanup must be set back to true in the effect, or loads never land.
- Bash `node - <<'EOF'` / `node -e` scripts trip on apostrophes and `${}` here — write the patch to a scratchpad file with
  the Write tool and run it.
- Zoho Sprints notes endpoint 404s with `action=data`; omit `action`.
- Zoho Sign: API submit / self-sign "sign" calls need credits (5 credits ≈ $0.50 per envelope); drafts don't.
- `cdp-shot.mjs` screenshots the viewport only: pass a tall height for full pages.

---

## Session 35's start block (history)

_Written Fri 20 Nov 2026, end of session 34, for the next Claude Code session and the owner (Sumit)._

**State.** **Live = `c2862c2`** on work.thinkhealth.in, training.thinkhealth.in and training-dashboard-xfwl.vercel.app (Vercel
`-xfwl` success, sites 200; the other Vercel project "training-dashboard" stays pending — ignore it). Nothing local except
this handoff. Push only when the owner says "push": `git push origin master` from the **Bash tool**, then check
`curl -s https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/statuses` (the `-xfwl` entry)
and curl the three sites.

**Start checklist.** `git fetch`; `git status`; `git log --oneline origin/master..master`; `npm test` (**370** pass);
`npx tsc --noEmit -p tsconfig.json`.

**First: ask the owner (one AskUserQuestion round).**
1. **Did the PDF summary arrive** at 7 pm on 19 Nov (to sshah@)? One was sent by hand to thinkhealth.directory@gmail.com on
   19 Nov (first real run: PDF attached, no error). Ask if any table looks wrong (AED section, GST rates, "of which overdue"
   — fixed in `d1234cb`, Zoho's spelling is `Status.OverDue`). Logs: `[overview report]`, `[summary]`.
2. **GST year fill.** GST = each invoice's / bill's `taxes` since 1 April (`gst.ts`), read once and kept (`salesDetails` /
   `billDetails`, zohoDocs reused), 70 a run with this month's first — the FY figure is low for about a week and the PDF says
   "N not read yet". Offered a one-off fill (~600 reads, ~10 min, ≤60/min for Zoho's 100/min limit, writes only our copies).
   No answer yet.
3. **Jasmeet's 24 Sprints tasks** (4 open: I150, I63, I148, I183; 20 done). Only 4 show Jasmeet: 11 are owned in Zoho by
   thinkhealth.directory (now shown as "Thinkhealth"), 9 have no owner (only "Jasmeet - …" in the title). Offered: put Jasmeet
   on all (sprintAssign + hello@ in Zoho), drop or keep thinkhealth.directory, open only or done too — dry run first.
4. **45 older dashboard-only Sprints tasks** (people without a Zoho user): add hello@ in Zoho now (dry run first) or let it
   happen on each edit? No answer yet.
5. **Next.js security notice** (next dev stops once to show it): offer `next upgrade --agent=security` in a separate git
   worktree; the owner decides. Still open: Sprints priority shown as a label only now (the 3px bar is gone).

**Session 34 in short (19–20 Nov), all live:**
- **Permissions (owner's answers):** Arti / Vaibhavi see Quotations **view only** (`viewOnly` in `ACCESS`, `canQuote` = page
  and not view only; the server lets them read the list, `view` and `pdf` only). Shreya every board, Arti / Vaibhavi all
  Reports — as built.
- **Summary email = PDF of tables** (owner: "PDF only"): the email has the date and headline; `summaryTables.ts` (facts →
  sections of tables) → `summaryPdf.ts` (pdf-lib, Helvetica, "Rs" for ₹, drawn arrows). Every table: border, column lines,
  shaded heading and totals; a table of ≤14 rows stays on one page; a heading stays with its first table; footer + page
  number on each page. If the PDF won't attach, `sendMail({ needAttachments })` throws `NOT_ATTACHED` and the old HTML body
  goes instead.
- **GST summary** (owner's layout, side by side): tables for **this month** and **this FY**, in the daily summary too. Rows
  IGST 5/18/28, CGST 2.5/9/14, SGST 2.5/9/14 (+ any other rate after its tax), Total = IGST + CGST + SGST; columns Purchase
  (bills), Sale (invoices, not draft / void), Total = sale − purchase. Rate from Zoho's tax name ("CGST9"). Credit notes not
  taken off.
- **Sprints:** people without their own Zoho Sprints user (Anuj, Anushka, Prashant, Vaibhavi, **Jasmeet** — no longer
  thinkhealth.directory) are written to Zoho as **hello@thinkhealth.in** (= Priyanka's Zoho user, `meta.standIn`); the
  dashboard keeps the real person (`sprintAssign`, `standIn: true` hides hello@ on the card; picking Priyanka keeps her —
  `zohoOwners`). A new task with nobody picked goes to its creator. Board tidied (app buttons, status dot + count pill,
  cards: type + number, priority right, 3-line title, initials + first names, due never red in Done). Older: a task given
  to a member before their account matched a Zoho user follows them (`taskPeople`, `ownerChanges`).
- Zoho Sprints users (19 Nov): sshah (Sumit), hello@ (Priyanka), logistics@ (Arti), sales3@ (Pranjal), sales@ (Ashish),
  shikhadixit@, digital@ (Shreya), accounts.team@ (Nikita); client users vaibhav.thinkhealth, sagar.thinkhealth,
  thinkhealth.directory (all @gmail.com).

**Traps learned in session 34:**
- Node's type-stripping test runner rejects constructor parameter properties (`private x`).
- Bash heredocs with backticks / `${}` break: write node patch scripts with the Write tool.
- Scratch scripts against the real DB and Zoho: a loader in the scratchpad (`register` hook: `@/` → src, extensionless →
  `.ts`, `server-only` → empty, env from `.env.local`), run from the repo root with `NODE_PATH=$PWD/node_modules`. Read
  only unless the owner asked; a Windows "Assertion failed … async.c" line at exit is harmless.
- Staff UI previews: a temporary `src/app/(zz)/` root layout + page with mocked fetch, screenshot with
  `scripts/cdp-shot.mjs`; delete it (and `.next/dev/types`) before committing.
- Zoho Books invoice filter is `Status.OverDue` ("Overdue" is refused).

---

## Session 34's start block (history)

_Written Thu 19 Nov 2026, end of session 33, for the next Claude Code session and the owner (Sumit)._

**State.** **Live = `4049c85`** on work.thinkhealth.in, training.thinkhealth.in and training-dashboard-xfwl.vercel.app (Vercel
`-xfwl` success, sites 200). Nothing local except this handoff. Push only when the owner says "push": run `git push origin
master` from the **Bash tool** (PowerShell can't reach the GitHub login: "terminal prompts disabled"), then check Vercel
(`curl -s https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/status`) and curl the sites.

**Start checklist.** `git fetch`; `git status`; `git log --oneline origin/master..master`; `npm test` (**362** pass);
`npx tsc --noEmit -p tsconfig.json`.

**First: ask the owner (one AskUserQuestion round).**
1. **Summary email arrived?** Nothing of it has run on real Zoho. Ask if "Email the report now" (Overview, Admin) or the 7 pm send
   came, and whether any section says "Couldn't read this from Zoho (…)". If one does, read Vercel logs for `[summary]`. Unverified
   on real Zoho: `GET /itemdetails` (25 ids a call; falls back to `GET /items/{id}`), `response_option=3` on `/bills`,
   `/customerpayments` with `date_start` / `date_end`, `/contacts` sorted by `created_time`. The first send can read up to 70
   bills / invoices (kept in `billDetails` / `salesDetails`), so it may say "N not read yet".
2. **Permissions — three guesses to confirm** (owner's sheet, 18 Nov): Quotation "—" for Vaibhavi and Arti was read as **no
   access** (or view-only?); Shreya's Follow-ups "1" = **every board** (before: Fulfillment only); Arti and Vaibhavi's Reports "1"
   = **all Reports dashboards** incl. company sales (not just the Invoice Converter). Change only `ACCESS` in `lib/roles.ts`.
3. **Jasmeet's account.** Jasmeet (the developer, "that's me") has every page + Admin powers by name, but no member account
   yet: they add one on the sign-in screen ("+ Add new member", admin PIN). Then Zoho Sprints' `thinkhealth.directory` tasks
   (named "Jasmeet" in `sprintsMeta`) become theirs; I172 is on Admin.
4. Still open from before: **Sprints card priority bar** (impeccable flags the 3px left bar; keep it → owner approves
   `impeccable hooks ignore-value`, or show only the label); **Next.js security notice** (upgrade is the owner's call).

**Session 33 in short (18–19 Nov), all live:**
- **Daily summary email** replaces the PDF (`lib/dailySummary.ts` pure facts → subject + HTML; `lib/dailySummaryGather.ts`
  server; `lib/overviewReportSend.ts` sends the body only; `overviewReport.ts` deleted). Same schedule (Mon–Sat 7 pm IST, monthly
  on the month's last day), sender hello@ → sshah@, kv `overview_report` dedupe, "Email the report now". Headline line, then:
  **AEDs, pads, batteries and cabinets** (first, `lib/aedStock.ts`: active items only, kind via `topicOf` + "cabinet" in the
  name, Zoho Brand; in stock + value at cost, sold / bought this month and today; as a whole, per kind, per brand, cabinets no
  brand), quotations and invoiced (count, ₹, by person, vs last year's average day, biggest), month and FY pace, payments,
  outstanding both ways, stock in/out, new customers, today's / tomorrow's trainings, AED renewals in 30 days. One Zoho failure
  leaves only that section out with a note. Today's estimates / invoices are read live from Books at send time.
- **Overview**: FY charts stacked (Invoices under Quotations), no Running total / Each day switch; a **summary panel beside each
  chart** like the rows' remarks (`fyRemarks` in `overviewMath.ts`: so far vs last FY by now, count, average size, last 30 days,
  pace to year end).
- **Sprints people**: Zoho Sprints' **client users** (project users `type=2`: vaibhav.thinkhealth, sagar.thinkhealth,
  thinkhealth.directory) are read too, so their tasks show under Vaibhav Pachpute / Sagar Kadam (first-name match; Vaibhavi is
  separate). **38 tasks** titled "Anushka - …" / "Prashant - …" got that person in `sprintAssign` (dashboard-side, nothing
  written to Zoho; script was one-off, in the session scratchpad).
- **Permissions = the owner's sheet**: `ACCESS` in `lib/roles.ts` (first name → pages + Follow-ups boards). Full: Sumit, Nikita,
  Anuj, Jasmeet, Ashish, Shikha (+ Admin by id). Pranjal: Overview **self only** (`overviewSelf`; `/api/overview` sends his key
  + the company's before this FY via `onlySelf`), Quotations, Items, Follow-ups Sales + Fire. Priyanka: Trainings, Follow-ups
  AedSmartx. Shreya: Items, Follow-ups every board. Arti, Vaibhavi: Items, Follow-ups Logistics, Reports, Invoice Converter.
  Prashant: Items. Everyone: Calendar, Sprints. Newcomers: Calendar + Sprints only. Menu / pages / APIs use `canSee(m, page)`;
  Reports' data = `reportBoards` (the Reports column, not the boards); no-Overview people land on `homeOf(m)`. Admin powers:
  Admin, Shikha, Jasmeet (`isAdmin`).
- **Sign-in**: a grid of round initials + first names (`PersonTile` in `MembersScreen.tsx`), Admin with a shield.
- **Zoho calls** (kv `zoho_calls:<day>`): 631 on 18 Nov, ~1,200–1,400 on busy days, against the 2,500 cap. The count covers the
  board's sync only, not the quotations connection (summary email, quotations, Invoice Converter) nor Zoho Flow.

**Traps learned in session 33:**
- PowerShell here-strings break commit messages that contain quotes: write the message to a scratchpad file, `git commit -F`.
- Node patch scripts run from the **repo root** (relative paths); PowerShell's cwd drifts after `cd` in Bash — `Set-Location` first.
- Owner-asked live reads / one-off jobs: a scratchpad loader (`register` hook: `@/` → src, extensionless → `.ts`,
  `server-only` → empty, env from `.env.local`) runs `src/lib/*.ts` against the real DB and Zoho. Production reads were allowed
  when the owner asked for the data; dry-run before any write.
- Zoho Sprints: workspace users (`/team/{t}/users/`) need a scope we don't have (401); project users `type=1` = members,
  `type=2` = client users, `type=4` errors.
- `inrShort` rounds ≥ ₹10 L to one decimal (₹60.75 L shows as ₹60.8 L).

**Owner's rules learned in session 33:** the report is the email body only, plain words, ▲/▼ green/red, readable on a phone;
the AED / pads / battery / cabinet section comes first; permissions follow the owner's sheet exactly (ask when a mark is unclear).

---

## Session 33's start block (history)

_Written Wed 18 Nov 2026, end of session 32, for the next Claude Code session and the owner (Sumit)._

**State.** **Live = `663e348`** on work.thinkhealth.in, training.thinkhealth.in and training-dashboard-xfwl.vercel.app (Vercel
`-xfwl` success). Nothing local except this handoff. Push only when the owner says "push" (`git push origin master`, long
timeout), then check Vercel (`curl -s https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/status`)
and curl the sites.

**Start checklist.** `git fetch`; `git status`; `git log --oneline origin/master..master`; `npm test` (**352** pass);
`npx tsc --noEmit -p tsconfig.json`.

**First thing to build: the daily summary email (owner asked, not started — no code yet).** The report emailed to Sumit must
become a **summary in the email body, no PDF** (owner: "simple and concise, tells the whole story of our current foot in the
business"). It replaces the PDF that `bed42f1` sends (keep the schedule, sender and dedupe: `lib/overviewReportSend.ts`,
`/api/cron/report`, GitHub `overview-report.yml` 13:32/13:50 UTC, Vercel cron `0 14 * * *`, kv `overview_report`, from
hello@ to sshah@, daily Mon–Sat 7 pm IST, monthly on the month's last day 7 pm; Admin button "Email the report now" on the
Overview). Owner's picks (AskUserQuestion, 18 Nov):
- A one-line **headline** first ("Strong quoting day: ₹4.2 L in 12 quotations, 2.1× last year's average day; invoicing below
  average at ₹1.1 L in 3; ₹80 k collected"), then short sections, ▲/▼ green/red, readable on a phone.
- **Quotations sent** today: how many, ₹, by person (Sumit / Ashish / Pranjal / others), vs last year's average day
  (`vsLastYear(days,"all","day",on)`), the biggest one (customer, ₹, who). Data: `salesDocs` kind `estimates` (row:
  estimate_number, customer_name, total, salesperson_name, status, date; not draft).
- **Invoiced today**: the same from `salesDocs` kind `invoices` (not draft / void).
- **Month & FY pace**: month so far vs last year, where the month ends at today's pace, FY so far vs same days last FY
  (`overviewMath`: vsLastYear month/year).
- **Payments received** today: Zoho Books `GET /customerpayments?date=YYYY-MM-DD` (`booksApi`, scope is fullaccess): total,
  how many, top payers.
- **Total outstanding, receivable and payable**: one call each with `response_option=3`, which returns `page_context.sum_columns
  {total, balance}` — verified for `GET /invoices?filter_by=Status.Unpaid&response_option=3&per_page=1` (84 invoices, balance
  ₹60.75 L on 18 Nov); add `Status.Overdue`. Payables: `GET /bills?filter_by=Status.Unpaid&response_option=3` (filter values are
  in Zoho's bills spec; `response_option` on bills is unverified — fall back to paging and summing `balance`).
- **Stock in / out** today: in = bills dated today (line items via the bill's detail: item, qty, ₹); out = goods lines of
  today's invoices (`salesDetails` cache or `fetchDetail`). Optional "low on stock" (items `stock_on_hand` ≤ `reorder_level`).
  The Zoho Analytics copy also has stock tables (`stockIn`/`stockOut` in `lib/analytics/build.ts`) but refreshes every 6 h.
- **New customers** today: contacts created today — `GET /contacts?contact_type=customer&sort_column=created_time&per_page=50`
  (the list carries created_time; check), names.
- **Trainings**: today's and tomorrow's from `boardTrainings(await getSnapshot())` (`lib/fulfilServer.ts`; BoardTraining
  dates / trainers / people / customerName / training), like the ticker (`lib/ticker.ts`).
- **AED renewals**: pads / battery expiring in the next 30 days — `aedData(snap).invoices` → `parseAedLine` (`lib/aedParse.ts`
  batteryExpiry / padsExpiry) with the customer.
- **Monthly** version on the last day: the same sections for the month (counts, ₹, by person, payments, stock totals, new
  customers, trainings held), renewals due next month.
Build it as pure pieces (`lib/dailySummary.ts`: facts → HTML, tested) plus a server gatherer; one Zoho failure must leave
that section out with a note, not stop the email. Delete the PDF attachment path (`overviewReport.ts` can go or stay for a
download link — ask).

**Then ask / check with the owner:**
1. **Report email works?** Ask if "Email the report now" arrived. Scheduled sends need `CRON_SECRET` in Vercel (and GitHub for
   the 7:02 pm run; the Vercel 7:30–8:29 pm cron is the fallback).
2. **Sprints**: Admin must press **Connect Zoho Sprints again** (new scopes `SPRINTS_SCOPES` incl. items CREATE/DELETE and
   settings.READ) before create / move / edit / delete work. None of the two-way part has run on real data. P5 "GT - General
   Team Tasks" is a **Kanban** project: its items are found once by number (`multipledetails`), the board's hidden sprint is
   kept in kv `zoho_sprints.kanbanSprintId`. Ask for a screenshot after connecting.
3. **Sprints card priority bar**: the impeccable hook flags the 3px coloured left bar (side-tab) on every stop. Kept because
   the owner asked for a one-to-one copy of Zoho's cards; `impeccable hooks ignore-value` was **denied by the auto-mode
   classifier**. Ask the owner: keep the bar (then they approve the ignore) or show only the priority label.
4. **Zoho Sign**: API sends need Zoho Sign credits (bought separately, even on Zoho One). Owner said skip dashboard signing.
5. **Next.js security notice** on `next dev` / `next build`: upgrading is the owner's call.

**Session 32 in short (18 Nov), all live up to `663e348`:**
- **Invoice Converter**: invoices of the same PI (invoice `reference_number` = "Performa-25-1214", `piOf`) linked by a line
  with an arrow, "Add PO for all N" under Purchase order; a PO number / PO PDF saved on one goes to every invoice of the PI.
  **Writes to Zoho only on Save** (owner) — a page-load auto-copy was built and removed, it never wrote. PO write = `PUT
  /invoice/{id}/customfields` (singular) with body `{ custom_fields: [{ customfield_id, value }] }` (Zoho's invoices.yml;
  confirmed: owner's Save for all 4 on Performa-25-931 wrote PO 1000033706 to all four). New Zoho invoice field **"E-way Bill
  Number"** (`cf_e_way_bill_number`, id `982417000024432062`, hidden on PDF; made with the owner's OK): typed or read from an
  e-way PDF, written to Zoho. Five equal columns, spinners on every save, the All/Something-missing switch and the Zoho Sign
  setup box removed.
- **Sprints** (`/sprints`, its own sidebar item for everyone, not under Reports): the Progress tracker is **hidden entirely**
  (menu, red count, notices — `useProgressPulse(false)`, "Ask a teammate" — `HIDE_ASK` in CardModal; old links redirect).
  Zoho Sprints can't be framed (X-Frame-Options DENY), so the board is drawn from its API (`lib/zohoSprints.ts`,
  `lib/sprintsRules.ts`, `/api/sprints`, `components/SprintsBoard.tsx`, India API `https://sprintsapi.zoho.in/zsapi`): drag a
  card = status in Zoho; Create Task (name, description, tags, custom fields like Invoice Number / Sales Order Number from
  Zoho's field list, assignees, status, type, priority, dates); open a card to edit / delete; fits the screen. People: Zoho
  names cleaned ("Sumit Shah Shah" → "Sumit Shah", `cleanName`) and matched to members by first name (`peopleOf`); members
  not in Zoho Sprints can be assigned too (kept in Mongo `sprintAssign`); a new task is the creator's; **only Sumit, Admin,
  Shikha and Nikita see every task**, others see / change only theirs (`seesAll`, `mayTouch`).
- **Overview**: under the Daily row, Quotations and Invoices line charts (`OverviewFyChart`): x = days from 1 April, this FY
  to today vs last FY's 365 days, Running total / Each day; dotted lines = how many sent per day (7-day average, own right
  axis; hover = that day's count). `DaySums` now carries counts: `[₹ quoted, ₹ invoiced, n quotes, n invoices]`.
- **Report email** (`bed42f1`, to be replaced by the summary above): a PDF per person (`lib/overviewReport.ts`) daily and
  monthly.

**Traps learned in session 32:**
- Git Bash rewrites arguments that start with "/" into Windows paths: `export MSYS_NO_PATHCONV=1` before passing API paths.
- Bash heredocs keep breaking on quotes / `${}` in patch scripts: write them with the Write tool to the scratchpad, run with node.
  Check regexes afterwards (`\d` became `d` twice).
- `next dev` exits on its first start after the security notice — start it again (background), then preview.
- Zoho's official API specs: `https://www.zoho.com/books/api/v3/openapi-all.zip` (unzip; e.g. `invoices.yml`). Zoho Sprints'
  API docs are a JS bundle: `https://static.zohocdn.com/sprints/zsweb/js/apiDocument.<hash>.js` (hash from the chunk map in
  `main.v245.js`); entries are `{name, scope, method, url, request…, jsonresp}`; responses are id-keyed arrays + `*_prop` maps.
- PDFs can't be rendered with pdftoppm here; open them in headless Chrome with `scripts/cdp-shot.mjs file:///…pdf`.
- Previews that use `PageHeader` / `useSession` need a stand-in (no SessionProvider in `(zz)` layouts).

**Owner's rules learned in session 32:** nothing goes to Zoho unless someone presses Save; the Sprints board is a one-to-one
copy of Zoho's (no Backlog, "Create Task" for "+ Item"); Sprints is its own sidebar item called "Sprints"; reports by email
are a plain-words summary, not charts.

---

## Session 32's start block (history)

_Written Wed 18 Nov 2026, end of session 31, for the next Claude Code session and the owner (Sumit)._

**State.** **Live = `9c250f3`** on work.thinkhealth.in, training.thinkhealth.in and training-dashboard-xfwl.vercel.app. **Local, not
pushed:** `94893ef` (Invoice Converter reads the number from an attached PDF; Merged PDF download) and this handoff. Push only when
the owner says "push" (`git push origin master`, long timeout), then check Vercel `-xfwl`
(`curl -s https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/status`) and curl the sites.

**Start checklist.** `git fetch`; `git status`; `git log --oneline origin/master..master` (expect the 2 above); `npm test` (**339** pass);
`npx tsc --noEmit -p tsconfig.json`.

**First things to do / ask the owner:**
1. **Zoho Sign is blocked by its plan.** Merge & sign answered *"Zoho Sign: Upgrade Zoho Sign license to send documents via API."*
   The code is built (`lib/zohoSign.ts`, kv `zoho_sign`, collections `signers`, `invoiceSigns`) but can't send. Ask the owner:
   (a) upgrade Zoho Sign to a plan with API sends, or (b) sign on the dashboard instead: each signer draws or uploads a signature once,
   and the merged PDF gets that signature + full name + date at the bottom right of the invoice's last page (`pdfMerge.signSpot`
   already gives the spot). Until then every row has **Merged PDF** (unsigned, `GET /api/invoice-converter?merged=<id>`).
2. **Invoice Converter: first real use.** Never run against Zoho for real: the PO write (`PUT /invoices/{id}/customfields`), the
   attachment upload (`POST /invoices/{id}/attachment`), the attachment download (`GET /invoices/{id}/documents/{document_id}`, used by
   the merge), and reading text from PDFs on Vercel (`unpdf`). Ask how the first PO / e-way bill attach went; check Vercel logs
   (`[invoice-converter]`, `[quotations]`) if something failed. PO numbers appear only after the next **full** sync (9 am / 2 pm or
   Sync now): `salesDocs` started keeping `cf_purchase_order_number` and `has_attachment` today.
3. **"Purchase order PDF" field.** A colleague is adding it to Zoho invoices. When it exists (`list_custom_fields` entity=invoice),
   move the PO PDF from a normal attachment ("PO - <invoice>.pdf") into that field.
4. **Sync cap.** Live sync now costs ~5 Zoho calls a quick sync (`sharedChanges` lists each kind once for both copies). The cap is
   still 2,500/day (`ZOHO_DAILY_LIMIT`). Ask the owner for "Zoho calls today" from the sidebar Sync log on a busy day before raising it
   (the limit is shared with Zoho Flow and other connections). Webhooks can't be created by API, so they're not an option for us.
5. **Next.js security notice.** `next dev` and `next build` print "Your version of Next.js is affected by a known security
   vulnerability" and stop once (the build had already compiled; retrying passes). Upgrading Next is the owner's call: mention it,
   don't run anything on your own.

**Session 31 in short (17–18 Nov), all live up to `9c250f3` unless marked local:**
- **Overview (staff):** person tabs (Company · Sumit · Ashish · Pranjal · Shikha); Daily / Weekly / Monthly / Yearly rows: this period
  vs last FY's average day / week / month (year: same days); **salespeople vs the company's last year** (`VS_COMPANY` in
  `OverviewSales.tsx`; owner may ask to go back to their own); conversion; a bar each with a last-year mark; Remarks green/red; bigger
  type; month-by-month line chart for **this FY**, two bands (₹ above, conversion below), dots with values.
- **Portal, training over:** 5th step "Training completed" (green); thank-you moment once; certificates (paid only) + View report on
  top; leaderboard % + time, people with no score listed ("Have not started the quiz"); a note top right for each new pass; neon
  green tick instead of PRESENT; participants folded; **Close training** folds the panel to one line under "Closed trainings"; a new
  quotation shows first with "⭐ New training". Quiz report: full width; cards = Average score, Average time, First Aid Badges, Needs
  another look.
- **Participants:** email required when joining (asked before Present if missing); Good Samaritan certificate **only by email**, sent
  with a thank-you when the training ends, their report PDF attached unless they saved it (no download from their page; the old link
  answers 410).
- **Staff:** **Shikha has every Admin power** (`isAdmin` by name). AedSmartx: "Email and contact log" in the Training phase, and a
  **Call rejected** button counted separately (`aed_call_rejected`).
- **Invoice Converter** (Reports → under Progress tracker; full access + logistics): customers (current Zoho name) → invoices; PO
  number + PDF in one column, e-way bill number + PDF in one column (blue N/A up to ₹50,000); edit PO here; attach PDFs to the Zoho
  invoice; Merge & sign (blocked, see 1); **local:** number read from an attached PDF, Merged PDF download.
- **Sync:** one change listing per kind shared by both copies (~5 calls a quick sync instead of 8).
- **First live training (16 Nov):** checked; Good Samaritan emails went with the PDF; sheet rows in.

**Traps learned in session 31:**
- `next dev` exits on its first start after printing the security notice: start it again. Kill stray dev servers via PowerShell
  `Get-CimInstance Win32_Process` before `next build`.
- After deleting a `(zz)` / `zz-*` preview, delete `.next/dev/types` or `tsc` fails on the missing route.
- No Python on this machine. Write edit scripts with the Write tool and run them with node: `node -e '…'` and bash heredocs lose
  backslashes (`\b`, `\d` became a backspace / plain letters twice this session) — check regexes after any shell edit.
- Tailwind only sees whole class names: never build `lg:${X}`; write the full class in the source.
- Production DB reads from scripts are blocked by the auto-mode classifier unless the owner approves that read in the conversation.
- Zoho Books invoices: PO = custom field `cf_purchase_order_number` (id `982417000001000149`); the e-way bill number is only in the
  invoice's full record (`ewaybill_number`), not in the list; org id `60016330017`.

---

_Session 31, earlier (later pushed): **training over** (owner, 17 Nov). Track gets a 5th step "Training completed" (green,
`finishedOn` = board Completed / last day ended / last day passed); the coordinator sees a thank-you moment once, then certificates
(paid only, else "unlock once paid") + View report on top, results, leaderboard (% + time, no re-takes) with Share on WhatsApp, then
the training report; no QR, no CSV. Email required when people join (coordinator's Add yourself, QR register) and asked before
Present if missing. Good Samaritan cert + thank-you email go when the training ends (End on the last day; the coordinator's
results call also catches up), not at the pass; their report PDF (`lib/reportPdf.ts`) is attached unless they saved it
(`reportSavedAt`, quiz action "saved"); `claimCertificate` stops double sends. Template "certificate" is now the thank-you email
(new default subject/body with {report}); a copy saved earlier in Templates would override it._

_Session 31 (17 Nov), earlier: **live = `9fe6556`** (Overview: person tabs; Daily/Weekly/Monthly/Yearly vs last year with a
last-year mark on each bar; Remarks green/red; month-by-month line chart, quotations + invoiced above, conversion below; fits
1728×958). **First live training checked (16 Nov, CPR/AED/First Aid, read-only with the owner's OK):** 3 certificates; 2 emailed
**with the PDF attached**; 1 not sent (no email address on file); all 3 rows in the Zoho Sheet Good Samaritan tab (owner confirmed
the sheet). Step 4 below is done._

_Earlier in session 31: **live = `79c0aa7`** (Overview person tabs). Then, local: the Overview rows against last year (Daily / Weekly /
Monthly / Yearly: this period vs last FY's average day / week / month, the year vs the same days; conversion; two bars; Remarks).
The FY-so-far block and Pick dates were dropped (owner)._

_Last updated: Tue 17 Nov 2026 (end of session 30). **Was live = `d330aac`** on work.thinkhealth.in, training.thinkhealth.in and
training-dashboard-xfwl.vercel.app (Vercel `-xfwl` success; the owner said to ignore the other Vercel project). After it, **local and
not pushed**: `9708e52` (a "this year" period for the Overview), this handoff (`2781795`) and `771e157` (`scripts/cdp-shot.mjs`). Written for the next Claude Code session, and for the
owner (Sumit)._

**Read first:** this block; `docs/TRAINING_MANAGER_PLAN.md` → "Status", "As built", "What's left" item 4 (quiz, certificates, reports);
`DESIGN.md` (portal look: "Quotation", "Progress track", "One QR per training", "Confirmed panel order…", "Certificates for the
coordinator", "A participant's own report", "Attendance", "The quiz: its own world").

**Start of the next session (31). Do these first:**
1. `git fetch`, `git status`, `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected: 4 local commits (`9708e52`, `2781795`, `771e157`
   and this note), nothing behind. Push only when the owner says "push" (`git push origin master`, long timeout), then check Vercel
   `-xfwl` via `curl -s https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/status` and curl the site.
2. `npm test` (**322** pass) and `npx tsc --noEmit -p tsconfig.json`.
3. **DONE in session 31 (local commit "Overview: person tabs", not pushed yet):** person tabs, four period cards, FY block with
   day-vs-average bars, Pick dates card; tab kept in localStorage `th.overview.tab`. Was: restructure the staff **Overview** (`src/components/OverviewSales.tsx`): "it
   should be salesperson name as **tabs** and the rest reports go under them, not the other way around, like the daily, weekly,
   monthly, yearly etc". Build:
   - Tabs at the top: **Company · Sumit · Ashish · Pranjal · Shikha** (remember the choice in localStorage, try/catch).
   - Under the chosen tab, all at once (no period switcher): **Today** (vs yesterday), **This week** (vs the same days last week),
     **This month** (vs the same days last month), **This year** (FY so far vs the same days of last FY: `periods("year", …)` is built
     and tested in `lib/overviewMath.ts`), each a card with Quotations sent ₹ and Invoiced ₹ and ▲/▼ %. Then the **FY so far · day N**
     block (average a day, today vs average: `yearSoFar`). Keep the "on" date picker (look back at any day) and a **Pick dates** card
     (custom range vs the days just before).
   - **Shikha's tab:** only her month and year training goals (`TrainingGoals` in `components/Kpis.tsx`).
   - Staff dashboard look (tokens `card`, `text-ink`, `bg-surface-2`, `text-low`/`text-high`), both themes; preview with a `(zz)` root
     layout (see traps) at 1440 wide, dark and light, and a phone; one commit; tell the owner, push on "push".
4. Then ask the owner how the **first live CPR/AED/First Aid training** went and check, read-only (ask before any production DB read
   from a script): the Good Samaritan email arrived **with the PDF attached** (`portalCertificates.attached`), and rows appeared in the
   **Good Samaritan tab** of the master certificate workbook (`portalCertificates.sheetAt`; Vercel logs say "Good Samaritan rows added"
   or the Zoho Sheet error). Neither has run for real yet.

**Session 30 in short (16–17 Nov): all live up to `d330aac`.** One commit per item, oldest first:
- Queue: `b50b639` quote before Accept (`quoteSheet`, PDF via `GET /api/portal/training?pdf=`); `9ea4787` Cc sales@ only; `ff47c3b`
  guided Performa editor (`piMissing`, "!" marks, floating "N to fill"); `fc65d56` trainer rule (first picked who is ours, else Other);
  `1210cad` attendance before Start + quiz card; `51da718` PRESENT ink stamps / row light / count-up; `c69d7fc` progress track instead
  of state stamps; `8cd46c4` gap fixes; `b2c1bc7` certificates emailed at pass (not after End).
- After: `ae797e1` quiz card on every quiz training; `c34b2ba` participants only after Accept; `66cf5df` "50 people" not "pcs";
  `083b52e` training report after End (training time, present); `6daec13` **portal live refresh** (`/api/portal/changes`, 5 s);
  `84eb78f` confirmed panel QR-first + the coordinator is asked once to register themselves, then to get the team registered
  (`selfRegister`/`selfAnswer`, `selfAsk`, `teamAskedAt`); `72eff46` scroll-once fix; `36f05b2` **one QR per training** (attend link
  from Accept: registers before the day, Present on a confirmed day, closed after; Copy link / WhatsApp; join QR tab gone);
  `d6adb9a` quiz also on **every First Aid** training; `f86cdde`/`13d5cef` "You" row only for the entry the coordinator added
  themselves, "Attending too? Add yourself" once; `2e20680` quiz Next waits for a choice (no auto-advance).
- Reports: (several rejected rounds; the owner wants **visual, plain words, no jargon**) final = `e2808dd` + `3ccfc07`: **Generate the
  quiz report** → full-screen dashboard: KPI cards, score distribution, by topic, time vs score, 10×3 accuracy heatmap (red→grey→green,
  number on every tile), hardest first, then **one card per question with its own chart** (donut / split bar / the pictures) and a
  plain-words line (`insight`). Print / Save as PDF. Leaderboard rows show % and "Re-takes: N", no points.
- `6d5fbe9` once started, On/At/For + quotation + What's included fold behind "Show training details".
- Certificates: `3742ea0` participants get the **Good Samaritan certificate** (owner's design `assets/certificates/good-samaritan.pdf`,
  name over "Your Name here", number **IAGS-SN/001…** from `counters` "iags", atomic, kept per person; the PDF's page box starts 8.58 pt
  up); `9e21649` **official certificates only for the coordinator, only when fully paid** (`paidInFull`: invoices citing the
  Performa/quote, none owing, void ignored), per person (marked "Downloaded") or all as a ZIP (`lib/zip.ts`); `976aed4` Good Samaritan
  rows into the workbook's **Good Samaritan tab** (headers Certificate No | Name | Mobile | Email | Company | Training | Training Date |
  Location | Score % | TH Number | Issued On; once per certificate, `sheetAt`).
- `89a9014`/`bdc1ccf`/`697352a` **My report** for participants as a story: persona (CPR Rookie <70 / Certified Lifesaver / Emergency
  Maestro 100), speed vs everyone's average, 1–2 critical mistakes as learning moments after the reveal (lessons in `quizCprAed.ts`,
  sent only once revealed; **owner to review the lesson wording**). Owner said **no superpower/kryptonite**.
- `d330aac` **new staff Overview** from the owner's sketch (to be restructured into person tabs: step 3).

**Owner's rules learned this session:** pass mark stays **70%**, push people to retake (retakes only while the training runs; press End
once everyone passed). Quiz on CPR / AED / BLS / **First Aid** (not Fire Safety / Stress Management). Reports must be visual and in plain
words. Don't re-offer: staff session expiry / change-PIN; superpower/kryptonite; "hardest first" on the coordinator's plain question view
(he later asked for it inside the full report, which has it).

**Known gaps / to watch:** Zoho Mail attachment upload and the Zoho Sheet Good Samaritan append have never run for real. A drop-off
funnel and time per question can't be done (not recorded). `QuizResults.topics`, `discrimination` are computed but only topics are shown.
The portal sign-in panel still says "Propose a date…" (owner: leave it). HANDOFF §1 and §10 are history.

**Owner's side (waiting):** Gmail App Password for saletotalsupply@gmail.com; Zia steps in Zoho Flow; GoDaddy auto-renew; GitHub
`CRON_SECRET`; repo private (his call); delete the test Performa-25-1204 in Zoho; review the learning-moment wording.

**Traps learned in session 30:**
- Screenshots: headless Chrome `--screenshot` hangs/fires early on `next dev`; use the CDP script (Node 24 WebSocket,
  `--remote-debugging-port`, navigate, wait, `Runtime.evaluate`, `Page.captureScreenshot`).
  `--force-prefers-reduced-motion` shortens redirects. The script is committed: `node scripts/cdp-shot.mjs <url> <out.png> <w> <h> [waitMs] [js] [afterMs]`.
- Staff previews need their own root layout `src/app/(zz)/zz-x/layout.tsx` importing `../../globals.css` (theme via `?t=dark`); portal
  previews `src/app/training/zz-*`. Delete before committing. Stop `next dev` before `next build` (and kill stray node processes on
  port 3123 via PowerShell `Get-CimInstance Win32_Process`; a second `next dev` refuses to start while one runs).
- Turbopack can keep a stale module after a file is rewritten (`… is not a function`): restart `next dev`.
- No Python here. `node -e '…'` breaks on apostrophes/backticks in the code; write patch scripts to the scratchpad. Files committed with
  CRLF: normalise (`replace(/\r\n/g, "\n")`) before matching. `\w` inside a JS template literal becomes `w`.
- Next.js route files may export only route handlers: helpers go in `src/lib`.
- Tailwind arbitrary properties with `var()` don't generate; use `grid-cols-[repeat(var(--x),…)]`.
- `gh` isn't installed: Vercel status via the public GitHub API with curl.

**Session 29 in short (14–16 Nov): all live.**
- Checklist clean. training.thinkhealth.in resolves and serves HTTPS; the owner set `PORTAL_BASE_URL` and `a4cfc7f` (empty commit)
  redeployed both Vercel projects. "dashboard testing" card gone. Start training / quiz not yet used on a real training.
- `459ecc2` **Trainer Name ↔ Trainers picker follow each other** on the Performa (`trainerFromZoho`, `pickedForZohoTrainer`,
  `zohoTrainerFor` in `lib/performaRules.ts`; Undo changes resets both). Queue item 4 changes the rule again.
- `fda0948` **Quiz retakes + certificates by email** (rules: TRAINING_MANAGER_PLAN.md "What's left" 4):
  - Form marking (70% passes, 100% = badge). A fail retries while the training runs (`canRetake`), a pass is final; leaderboard =
    best try (`bestAttempts`), analytics = first tries (`firstAttempts`); attempts `portalQuizAttempts` _id `<training>:<TH>:<n>`.
  - Passed list + CSV (`passedCsv`) on the coordinator's Results and on Trainings (`QuizSummary`, with tries, certificate state,
    per-person PDF link `GET /api/training-management?cert=&th=`, **Send certificates** = `POST sendcerts`, fallback only).
  - Certificates (`lib/portalCertRules.ts` pure, `lib/portalCertSend.ts`, `lib/portalCertLater.ts`, `portalCertificates` collection):
    emailed from learn@ only after **End on the last day** (`endTraining` returns `certificates`; `certificatesLater` runs in `after()`,
    live site only), once each; PDF = `singleCertificate` (one A5 page, uploaded design, fonts from disk); number
    `FAT-OD/<dd-mm-yyyy>/<TH>`; date = last day present. No email → the pass screen asks (`saveParticipantEmail`, sends at once if
    ended). Download: `/api/portal/certificate`. Wording: Templates → Training Manager → "Certificate email" (`portal:certificate`).
  - Screens (Impeccable, campaign design kept): Try again, "Try 2" intro, "Your certificate" card, participant QuizPanel, coordinator
    Results; DESIGN.md updated.
- `36ca061` Impeccable ignore for the quiz pill's springy easing (the campaign's own design).

**Session 28 in short (13–14 Nov): all live at `1502f87`.** In order:
- `35933fd` **Performa confirm flow**: Convert to PI sits in the story's Performa box only; the draft has **Mark confirmed** and **Mark
  confirmed & send email** (Zoho `POST /salesorders/{id}/status/open`; unsaved edits saved first). The portal stamps Confirmed only then
  (`confirmed.zohoAt`); the date locks at Convert (`locked`). Trainings status: Accepted → Performa draft → Confirmed. Mark confirmed
  **schedules on the Training board** (`lib/boardSchedule.ts` pure, `lib/boardScheduleServer.ts`, live site only, `confirmed.board`).
  Drafts default to Business Type Services, Lead Source Direct.
- `07f7748` **Attendance (Step A)** + **live refresh**:
  - Attendance: `lib/attendanceRules.ts`, `lib/boardDates.ts` (board schedule per Performa, 60 s cache), `/api/portal/attend`,
    `/training/[number]/attend`, `components/portal/Attend.tsx`. Fixed printable QR (`attendKey`); mobile number only, phone remembered
    (cookie `th_att_<id>`); walk-ins (`walkin`); coordinator ticks a day that has come; `portalAttendance` (_id `TH001:YYYY-MM-DD`).
    After Mark confirmed the portal's dates follow the board.
  - Live refresh: `lib/changes.ts` (kv "changes": team / work / local; `bump`, `withBump`), `/api/changes`, `lib/live.ts` (one watcher per
    tab, every 5 s while visible; `useLive`). Most POST routes are wrapped in `withBump`. Store pull is 60 s (safety net).
  - **Zoho write-through** (`lib/writeThrough.ts`): quotes / Performas the dashboard changes are read back once and written into zohoDocs
    and salesDocs (`putZohoDoc`, `putSalesDoc`), then "local" is bumped. Snapshot version = `zoho_state.version × 1e6 + local`.
  - The story also reads training PIs/invoices from the pipeline (**the Sales copy leaves out training-only documents**).
- `5d35d66` **Trainers required at Mark confirmed** (picker; Zoho Trainer Name = the first, else "Other"; all on the board → reminders to
  our trainers only). Board's Training completed needs trainers. Story's Performa box green when confirmed (`piHint`).
- `ee239fb` Training card: no separate Change link while Change date is there.
- `2fc25df` **Deletions sync like changes**: each quick sync lists one kind's newest documents (`listNewest`, 1 call, kinds take turns)
  and removes what our copies hold in that span but Zoho no longer lists (`sweepDeleted`, `goneFromList`); never trusts an empty answer;
  more than 5 at once → left to the 9 am / 2 pm full check. A **Performa deleted in Zoho** reverts its training to Accepted.
- `ac722fd` **Deleted in Zoho clears the coordinator's side** (`lib/portalCleanup.ts`, after a Zoho GET confirms it's really gone): a
  deleted PI → back to Accepted, attendance ticks and QR cleared; a deleted quote → the training leaves the portal and Trainings (archived
  in `portalArchive`) and the login is deleted (signed out) only if it was their last training and `own` is false.
- `e682b47` + `2b5e822` **Quotations hides deleted quotes**: deletions are remembered (`zohoDeleted`; `noteDeleted`, `deletedIds`), and a
  quote missing from the Sales copy inside its window counts as deleted (`stillInZoho`; 15-minute grace for one just sent). Opening a deleted
  quote clears it everywhere instead of erroring.
- `c805f25` **Old follow-up task system removed** (`lib/followups.ts`, store followUps/removedTriggers, their types). The Mongo collections
  `followUps` / `removedTriggers` still hold data (dropping them was offered; permanent, only on the owner's word).
- `af8d9fa` **Phone pass on the board card popups**: `Shell` portals to `<body>` (the phone header had hidden the title and close button);
  the body grids are `grid-cols-[minmax(0,1fr)]` (Training card ran off the screen; same fix for Sales, AedSmartx, Logistics, Fulfillment);
  `Row` puts the label above the value below `sm`; document line, notes, section titles and AED dates fixed.
- `1502f87` **Start training + the quiz**:
  - The coordinator presses **Start training** on the training date (`startTraining`; `portalTrainings.sessions`); attendance and the quiz
    open only then. **End training** closes them (`endTraining`; **Start again** reopens). `sessionWindow` adds window states `waiting` /
    `ended`; `quizState` = none / open / closed / revealed (revealed after End on the last day, or once it has passed).
  - The quiz is the owner's Google Form "CPR-AED Quiz - by Think Health" (`lib/quizCprAed.ts`: 30 questions, pictures in
    `public/portal/quiz/`, 10 pts each, 70% pass, 100% = First Aid Badge, the answer key the owner confirmed). `quizFor` gives it to
    CPR / AED / Basic Life Support trainings. Rules in `lib/quizRules.ts` (score from answers every time, leaderboard by points then faster
    finish, per-question analytics). Attempts in `portalQuizAttempts` (_id `<trainingId>:<TH>`), one each, present people only.
  - Participant: `components/portal/Quiz.tsx` (via `?quiz=1` on their page; "Take the quiz" appears within 15 s of Start), in the
    **AED Readiness Campaign's design** (github.com/thinkhealthcareandsafety/aed-readiness-campaign) — `app/training/quiz.css` scoped
    `.qz`, fonts loaded in `[number]/[th]/page.tsx` only. Coordinator: navy "Training in progress" strip + live results (`TodayStrip`,
    `Results` in PortalDashboard). Staff: read-only results on Trainings (`?quiz=`). Routes: `/api/portal/quiz`, portal/training actions
    `start` / `end` / `results`.

**Owner said no to (don't re-offer):** staff sign-in expiry / change-my-PIN screen ("let staff keep the same PIN"). npm audit is
0 vulnerabilities (the old "Next 16.3 critical" note in §10 is stale).

**Open decisions (ask; don't build unasked):**
1. Attendance → the certificate list (people ticked present become the certificate names).
2. A quiz for other programmes (First Aid, Fire Safety): needs the owner's questions.
3. Drop the old Mongo `followUps` / `removedTriggers` collections (permanent).
4. Still on the shelf: tidy leftover quotations (Completed on invoice date), patch updates (Next 16.4.6, mongodb, nodemailer, tailwind),
   PI email templates for non-training items, a third quotation company.

**Owner's side (waiting):** the Cloudflare CNAME (optional); the Gmail App Password for saletotalsupply@gmail.com; the Zia steps in Zoho
Flow; GoDaddy auto-renew; a GitHub `CRON_SECRET` (the backup hourly sync); making the GitHub repo private (their call).

**Traps learned in session 28:**
- Bash heredocs break on node scripts with quotes, backticks or `${…}`: write the script to the scratchpad with Write and run it with node.
  Some files hold a literal BOM inside a CSV string; edit those lines with the Edit tool.
- `next build` accepts `export const POST = withBump(...)`.
- Never write to the live board's cardEvents from tests or local servers: `scheduleOnBoard` refuses outside production, and a local
  staff tab can record Zoho notices. For staff screens use a preview under `src/app/(staff)/zz-*` that mocks `window.fetch` (store
  answers `{ enabled: false }`, `/api/progress/presence` needs `notices: []`), render inside 390 px iframes (headless Chrome can't go
  below ~500 px), and delete it before committing. Portal previews go under `src/app/training/zz-*`.
- A dev server can outlive its task: before starting one, check for a running `next dev` (its log names the port and PID; 3045 was used
  last and is now stopped). Headless screenshots can't click: give a component a starting state only for the preview, then remove it.
- The board's Zoho copy only learns about deletions from `sweepDeleted` (newest 200 per kind) or the 9 am / 2 pm full check; **Sync now**
  forces a full check.
- `goneInZoho` matches "does not exist"; cleanup always confirms with a Zoho GET before clearing portal data (an item leaving Training
  Services must never wipe anyone).

**Session 27 in short (10–13 Nov): all live at `4b8e7d6`.** The Training Manager is complete end to end, plus the Performa, accept/reject,
live sync and many owner fixes. In order:
- `6e17c82` **Step 4, portal dashboard:**
  - the welcome (once after sign-in, tap/Esc to skip, none with reduced motion);
  - Your trainings, Our programmes and Stay connected;
  - **Templates → Portal content** to edit programmes, YouTube links, photos and social links (kv `portal_content`, `portalPhotos`; photos are made small in the browser).
- `9509c51` The owner's social links: website, WhatsApp +91 93560 80806, LinkedIn, Instagram, Facebook, YouTube playlist. Programme photos and videos are left empty on purpose.
- `c7bd832` **Steps 5–8:**
  - proposals (now "Accept");
  - participants: typed, Excel/CSV through `lib/xlsxRead.ts` (no package), and QR through `qrcode-generator@2.0.4`, the only new dependency;
  - TH numbers (`counters` "th", never reused);
  - participant pages behind a private `?p=` token;
  - the login box in training-only quote emails;
  - Send login on Trainings;
  - `PORTAL_BASE_URL`.
- `3fb9729` **Step 9:** the design finish review (2 rounds, by a fresh reviewer agent) and DESIGN.md.
  - Trainings come before programmes. One navy band holds the logo on a white plate and the 4-sign strip.
  - ISO sign grammar: CPR is a blue circle in `--sign-blue` #005387, never the action blue; Fire is an extinguisher; signs on navy have a white rim.
  - Stamps stack with dates. Real headings, no kickers. The warning colour is a token (`--warn`).
  - Welcome line: "Your trainings, managed in one place." (owner).
- `0651130` **Stress Management Training (Customised)** counts on the Training board. Item names are compared without "(I)", case, or the Customised/Customized spelling (`isQuoteTrainingItem`, `lib/zoho.ts`).
- `1e6fa2c` **Confirm → Performa** (`lib/performa.ts`, `lib/performaRules.ts`, `components/PerformaEditor.tsx`):
  - Draft sales order from the quote (`estimate_id`);
  - custom field ids, read 12 Nov through the Zoho Books connector:
    - `cf_purchase_order_date` 982417000008510351 (required)
    - `cf_trainer_name` …20925027
    - `cf_purchase_order_number` …03206201
    - `cf_training_date` …20925037
    - `cf_lead_source1` …20925014
    - `cf_business_type` …20925044
    - `cf_productt_type` …20925143
  - Dropdown options are kept exactly as Zoho spells them, stray spaces included.
  - The editor PUTs the draft. "Email the Performa" sends through POST /salesorders/{id}/email, from template `pi:training` (Templates → Performa emails).
- `23219b5` **Accept or reject:**
  - Accept needs date + "Course conducted at" + headcount.
  - Decline has an optional reason; Zoho marks the quote Declined; Reopen is on Trainings.
  - Stamps: Awaiting decision → Accepted → Confirmed / Rejected.
  - Rows glow green or red.
  - The story of a rejected quote is just Quotation (Sent) → Rejected.
- `6a537ed` **Trainings column sort** (click a header; asc/desc), kept per person in the new `uiPrefs` collection via `/api/ui-prefs` (key `trainingsSort`). Red now means only a coordinator's rejection, not an old quote declined in Zoho.
- `345e169` **New quotes show straight away.** A coordinator's quote not yet in the hourly copy is read from Zoho once and kept as `portalTrainings.quoteDoc` (portal, Trainings, join links).
- `4ff7867` **Live sync** (owner: "every minute, keep 2500"):
  - each minute 9 am–8 pm IST Mon–Sat while the dashboard is open;
  - paced by `paceAllowance` (400 at 9 am, rising to 95% of `ZOHO_DAILY_LIMIT`=2500 by 8 pm);
  - the mail-reply checks and training reminders stay hourly (`state.mailAt`);
  - quiet syncs are logged once an hour;
  - the GitHub Actions hourly cron stays as the fallback.
- `3684317` **Passwords:** every login email (quote or Send login) carries a fresh password, unless the coordinator chose their own (`portalLogins.own`, set by reset); then it gives only the link. `passwordForEmail` returns an `undo` used if the email fails.
- `4b8e7d6` **Coordinator fixes:**
  - "Decline the quotation" link in the login box goes to `/training/<number>/decline?k=` (`declineKey`); opening it changes nothing.
  - Accepting marks the quote **Accepted** in Zoho, and Confirm also checks it: Zoho refused to convert a Sent quote ("Only accepted quotes can be converted to sales orders").
  - Performa salesperson = whoever confirms, matched by first name to the salespeople on zohoDocs (Admin → Sumit A Shah).
  - The participant list always shows, with a current count.
  - **One person per mobile number** per training: repeats are skipped and counted.

**Key files (Training Manager):**
- Pure rules: `lib/portalRules.ts`, `lib/portalContent.ts`, `lib/portalEmail.ts`, `lib/performaRules.ts`, `lib/uiPrefs.ts`, `lib/xlsxRead.ts`.
- Server: `lib/portalAuth.ts`, `lib/portalTrainings.ts`, `lib/portalServer.ts` (content/photos), `lib/performa.ts`, `lib/portalHost.ts` (host rewrite, `portalBase()`, `portalPrefix()`).
- Portal routes:
  - `/api/portal` (sign-in), `/api/portal/home`, `/api/portal/training` (propose/reject/people/add/remove/newlink), `/api/portal/join`, `/api/portal/decline`, `/api/portal/photo`.
  - Pages: `/training`, `/training/[number]`, `/training/[number]/join`, `/training/[number]/[th]`, `/training/[number]/decline`.
- Staff:
  - `/api/training-management`: list; `?people=`, `?pi=`; actions coordinator / sendlogin / accept / pisave / piemail / reopen / decline.
  - `/api/portal-content`, `/api/ui-prefs`, `components/TrainingManagement.tsx`, `components/PerformaEditor.tsx`, `components/PortalContentEditor.tsx`.
  - The quote email in `/api/quotations` (`portalBox`).
- Portal UI: `components/portal/{PortalLogin,PortalDashboard,TrainingTools,Participant,DeclinePage,SignTiles,Qr}.tsx`, `app/training/portal.css`.
- Tests: `tests/{portalAuth,portalHost,portalContent,trainingPortal,performa,liveSync,uiPrefs,templates,trainingManager}.test.ts`.

**Open decisions (ask the owner; don't build unasked):**
1. **Schedule on the Training board at Confirm.**
   - It needs a `set_training_date` event on card `pi:<salesorderId>`, with `location` (certificate location: we have "Course conducted at"), `email` and `phone` (the coordinator's), `people`, and `trainers` (empty).
   - Risks: the new Performa's card only exists after the next sync (now about a minute), and a board date can start **reminder emails** (`lib/trainingReminders.ts`). Shikha uses the board live: never write test cardEvents.
2. PI email templates for non-training items ("training only for now").
3. A third quotation company (owner to decide).

**Owner's side (waiting):**
- Cloudflare CNAME `training` → `4145140deaae64f5.vercel-dns-017.com`, DNS only (grey cloud), added by whoever holds that Cloudflare account. Then `PORTAL_BASE_URL` on Vercel.
- The Gmail App Password for saletotalsupply@gmail.com (Total Supply emails can't send until then).
- The Zia steps in Zoho Flow: open the flow → **Generate customized response** → map the prompt to the webhook's **Prompt** → Save → switch On. If it fails, a History screenshot.

**How the owner works (keep doing this):**
- One item at a time. Restate structural items with defaults and wait for "yeah"/"yes".
- All questions go in ONE AskUserQuestion round.
- Push only on "push", with `git push origin master` in the foreground. Then check the GitHub status API for the commit and curl the live routes.
- Status updates for Zoho Sprints are one plain-text paste block: DONE / WAITING ON US / NEXT TO BUILD / SUGGESTIONS, each line with an owner in brackets.
- The portal must look premium for hotel clients. Use the Impeccable skill for portal UI, and keep DESIGN.md in step.

**Traps learned this session:**
- **Production DB reads from scripts are blocked** by the auto-mode classifier. Ask the owner, or read through the app's own pages. Zoho config can be read with the Zoho Books connector (`mcp__claude_ai_Zoho_Books__*`), org id `60016330017`.
- Zoho converts only **Accepted** quotes to sales orders. Use `setQuoteStatus(id, "accepted" | "declined" | "sent")` (`lib/quotations.ts`, quotations connection = full access).
- Mongo `$set` with a dotted key nests: `uiPrefs` keys have no dots.
- The hourly copy (`zohoDocs`) lags. Anything portal-facing that keys on a quote must fall back to `quoteDoc` (`snapshot()` in `portalTrainings.ts`).
- Edit scripts: write them with the Write tool. Bash heredocs break on `'` and backticks inside JS, and the `$1` in a replace string. Some files are CRLF, so a node `split/join` on multi-line text can miss; use the Edit tool for those (`lib/zoho.ts`).
- Headless Chrome can't go narrower than ~500px. Pass the screenshot path through `cygpath -w` on the full path.
- `TaskStop` on `next dev` can leave the server holding its port. Find the PID with `netstat -ano | grep :<port>` and `taskkill //PID … //F //T`. Each new dev server needs a new port; the last used was 3044.
- Preview pages with mocked data (`src/app/training/zz-*`) are for screenshots only. Delete them before any commit. `.impeccable/review/` is git-excluded locally.
- A colour `transition` on a toggle that swaps button classes can be captured mid-flight as a blank button: use `transition-none` on toggles. Re-keying the button breaks keyboard focus.

**(Done) Start of session 27 — old checklist:**
1. `git fetch`; `git status`; `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected: nothing either way.
2. `npm test` (**221** should pass) and `npx tsc --noEmit -p tsconfig.json`. If `.next/types` errors name the old paths (`src/app/calendar/page.js`
   and so on), they're stale: `npx next build` regenerates them. The staff pages now live in `src/app/(staff)/`.
3. **training.thinkhealth.in:** `nslookup training.thinkhealth.in 1.1.1.1`. On 12 Nov it didn't exist yet.
   - Vercel side: done by the owner on 11 Nov. The domain was added to this same project (Production) and shows "Invalid Configuration" until the
     DNS record exists.
   - Cloudflare side: still to do, by whoever manages thinkhealth.in's Cloudflare (the owner can't see that account). The record:
     **CNAME `training` → `4145140deaae64f5.vercel-dns-017.com`, DNS only (grey cloud)**, the same target as work.thinkhealth.in.
   - Once it resolves: `curl https://training.thinkhealth.in/` should give the title "Think Health Training Manager".
     `/Quotation-24-002787` should show "Training Quotation-24-002787". `/quotations` must show the portal, never the dashboard.
4. Read-only checks:
   - `portalTrainings`: the coordinators saved by quote emails. On 11 Nov there was one, Quotation-24-002787 · dashboard testing · Jasmeet.
   - `quoteEmailLog`: full records of every quote email sent from the dashboard since 11 Nov.
   - `portalLogins`: should still be empty, since nothing creates logins yet (step 8).
   - Don't print emails' bodies, phone numbers or any hash.
5. Ask the owner, in one AskUserQuestion round:
   - Is the Cloudflare record added?
   - Did the coordinator rename work? Sending to "dashboard testing" with Jasmeet should have turned the Zoho contact "think s" into "Jasmeet". I
     haven't seen it happen. If Zoho refused the empty last name, the error showed next to Send.
   - Should step 4 start?
6. **Next to build: step 4 of `docs/TRAINING_MANAGER_PLAN.md`.** Restate with defaults and wait for "yeah". Contents:
   - the welcome sequence;
   - Our Programmes as sign tiles;
   - Your trainings: the name without "(I)", the item description, the expected people;
   - the Stay connected cards (thinkhealth.in, LinkedIn, Instagram, YouTube playlist, Facebook; links in PRODUCT.md);
   - the staff **"Portal content"** screen to edit programme names, descriptions, YouTube links, photos and social links.
   - Then steps 5–8 in order. Step 8 creates logins with `issueLogin` and adds the login box to the quote email. Its link should be
     training.thinkhealth.in/<number> once that resolves, and work.thinkhealth.in/training/<number> until then.

**Session 26 in short (10–12 Nov), all live at `a101b19`:**
- **10 Nov, before the Training Manager:** each person's own signature (`4612c59`). Zia sends both key spellings, Quote/Prompt (`6a74414`): the
  owner still has to save the Flow steps, and the last run still failed. Member **Anuj Agarwal** with full access (`48aa15f`; PIN set by the owner,
  never stored). Brochure 404 fixed by `parseZoho`, which keeps 18-digit ids whole (`907a2e7`). Anuj off the Progress tracker entirely (`a97ca10`,
  `d3972db`; `hiddenFromTracker` in `progress/model.ts`).
- **Training Manager plan**: `docs/TRAINING_MANAGER_PLAN.md` (`f23f100`, `8977b9d`, `1e5b71d`) is the source of truth. PRODUCT.md is the
  Impeccable product record. `.impeccable/surfaces/src-app-training.md` is the design brief: the **Safety-sign** direction, seed `ea9867ba`, with a
  FINISH line still to discharge at the end (finish review, DESIGN.md, raster provenance). Owner's answers:
  - only training-only quotes get a portal;
  - mail is sent from learn@ through Zoho Mail;
  - the quote PDF stays in the first email and the login box is added;
  - no hotel logos and no AHA logo;
  - staff edit videos and links themselves;
  - the Zoho test customer is **"dashboard testing"**;
  - English, phone-first.
- **Step 1, the Trainings page** `/training-management` (`157950c`): built from `zohoDocs` training-only estimates (`isTrainingOnly`, travel lines
  aside). Now with the quotation story and the coordinator (`d606d0d`).
- **Step 2, the coordinator in the quote email** (`8154a71`, `2145896`, `ebcd064`, `f3e7d40`, `4f52ca0`):
  - **The box:** shown when the quote has a training topic. Name, number and email are required; a first name alone is enough, and the number
    must be a 10-digit mobile.
  - **"Same as original":** per field (All / Name / Number / Email), copied from the person ticked in To.
  - **On send:** `upsertCoordinator` adds the coordinator to the Zoho customer with designation Training Coordinator. If someone with that email
    exists, Zoho gets the typed name and mobile, and the designation only when theirs is empty.
  - **Recipients:** To is the coordinator; the others ticked are copied in Cc. Saved in `portalTrainings`.
  - **Also:** sales@ and sshah@ in Cc became untickable checkboxes (`ccOff`), and the reason Send is greyed out shows next to it.
- **Quotations, one quotation's view** (`2c5fa33`, `bcae9eb`, `d2a3bb5`, `26f10d5`, `1fd5e97`):
  - **Opening it:** clicking a customer row opens `QuoteView` for their latest quote (`?view=<id>`: estimate, Zoho comments, `quoteEmailLog`,
    coordinator, training flag). A customer with no quote opens the quote form as before.
  - **Sent details:** every email sent from the dashboard is kept in full from 11 Nov.
  - **New quotation** gives three choices in a centred pop-up:
    - Same items (`mode: "copy"`);
    - Revised quotation (`mode: "revise"`: same number, POST with `revise: true`, allowed for draft, sent, declined or expired);
    - From scratch.
  - **The story** (`lib/quoteStory.ts` `storyPhases`, `components/QuoteStory.tsx`): one box per phase, status inside, in a snake.
    - Every quote: Quotation → Performa → Invoice → Payment received. Links: the Performa's reference or Zoho's "converted to Sales Order X" line;
      the invoice's reference; payments by invoice id.
    - Training quotes add, from the boards (built in the browser with `usePipeline`, `buildBoard` and `buildFulfillmentBoard`, plus
      `set_logistics` events): Training scheduled, Training completed, Gratitude, Certificates, Sent to Logistics, Packed, Shipped, Received by
      client.
    - Zoho's automation lines are hidden behind "Show all".
  - **Pop-ups:** `Modal` in ui.tsx is now a portal on `<body>` (it drifted when the page scrolled). It locks page scroll, and has `size="xl"` and
    `top`.
- **Step 3, the portal sign-in** (`fe6ad0f`):
  - **Layout:** the staff pages moved into the route group `src/app/(staff)/` with the old root layout, same URLs. The portal has its own root
    layout, `src/app/training/layout.tsx` (Manrope, `portal.css`). Moving between the two causes a full page load, as the docs say.
  - **Pages:** `/training` and `/training/[number]` render `components/portal/PortalLogin.tsx`: a navy panel with the 4 sign tiles (`SignTiles.tsx`)
    and a white panel with the logo (`public/portal/think-health-logo.png`, from thinkhealth.in's Wix assets), the title and the form.
  - **Auth** (`lib/portalAuth.ts`, `/api/portal` GET + POST actions signin, signout, code, reset):
    - `portalLogins` (_id = email): password scrypt + salt, 5 wrong tries → 15 minutes locked; OTP hashed, 10 minutes, 5 tries, 3 an hour.
    - `portalSessions`: sha256 of the token, 30 days. Cookie `th_portal`: HttpOnly, SameSite=Lax, Secure on Vercel.
    - The reset code goes from learn@ through `sendMail`, and only from the live site.
    - The answers never reveal whether an email has a login.
  - **Logins:** none exist yet. They're created by step 8. A test login would be test data in the live database: don't make one without asking.
- **Domain** (`a101b19`): `src/proxy.ts` (Next 16 renamed middleware to proxy) plus `lib/portalHost.ts`. On training.thinkhealth.in, `/` →
  `/training` and `/<x>` → `/training/<x>`. The matcher skips `_next`, `api`, `portal` and favicon. Other hosts pass straight through.
- **Open points:**
  - FLAME University's Performa box shows "Not yet" although the deal is invoiced: the board doesn't mark it as `piSkipped`.
  - Packed, Shipped and Received haven't been seen with real data.
  - The Trainings page pop-up still takes a moment to load the story, because it fetches `/api/sales` and `/api/pipeline` in the browser.
- **Traps learned this session:**
  - The auto-mode classifier blocked one `git push` run in the background. Run the push in the foreground.
  - On Windows, `Stop-Process` on `next start` leaves the port held for a while: use a fresh port each time (3041 was the last).
  - A Windows lock stopped `git mv` of a whole folder. Moving the files one by one worked.
  - In a JS `String.replace` replacement, `$$` turns into `$`: use split/join.
  - sed with `\n` tripped the rm safety check. Write edit scripts with the Write tool.

**(Done) Start of session 26 — old checklist, kept for reference:**
1. `git fetch`; `git status`; `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected: nothing either way.
2. `npm test` (**199** should pass) and `npx tsc --noEmit -p tsconfig.json`.
3. Read-only checks as in step 3 of the session 25 block below, plus: `mailTemplateEdits` (has anyone saved a template yet? who, which key; don't
   print the text) and `mailTemplates` docs whose _id starts `quote:`, `ts:` or `topic:` (the saved wording). Script:
   `C:\Users\USER\AppData\Local\Temp\claude\3cbf5af64e28e316\132995ea-7ed6-4524-a11e-04d43d78e52f\scratchpad\checks.cjs` + `extra.cjs` (read-only).
4. Ask the owner: Gmail App Password for saletotalsupply@gmail.com? (Google refused the sign-in on 10 Nov, "We couldn't verify it's you": it has to
   be done from a device that's already signed in to that account, or after a few days from the same one. Only `TS_GMAIL_APP_PASSWORD` goes on
   Vercel, never the account password.) Did the test quote with brochures reach their inbox?
5. **Next, if the owner wants (nothing promised):** Zia (fix the Flow mapping or remove it; 2 asked, 0 answered), each person's own signature, a third
   quotation company. Restate with defaults, wait for "yeah".

**Session 25 in short (10 Nov), all live at `d499663`:**
- **Checks:** clean. 189 tests; DB 7.6 MB/s; sync OK, no salesError; 13 Zoho calls; itemEdits 20 (all brochure uploads by Admin, no real Edit or
  picture yet); totalSupplyQuotes 0; all 12 items with a brochure now have `brochureId`; Zia 2 asked, 0 answered; active sale merges 3,526 (3,520 on 5 Nov).
- **Overdue filter on Sales and Fire** (`4adbbb9`, owner's "yeah"): button beside the date filter, "Overdue · 54 · Rs.22.0L" on 10 Nov (Fire 3 · Rs.1.1L).
  On: only Invoice sent, most overdue first, date filter hidden and kept (not cleared), search works, the subtitle says what's shown. Rule:
  `overdueOf` / `overdueCards` in `sales.ts` (invoice card, past due, not `paidInFull`, not deleted or lost; same as the red chip, part paid counts);
  owed = Zoho's `balance`, else total less received. Reads only what's on the page.
- **Editable email templates (#4)**, owner's "yeah" to the defaults; 4 commits `8159d24` `f731827` `d562e84` `d499663`:
  - `src/lib/templateText.ts`: the language. `{name}`; `[ … ]` dropped when a `{name}` inside is empty; `{one|many}` (item paragraphs only).
  - `quoteEmails.ts` / `totalSupply.ts`: TEMPLATES, TS_TEMPLATES and TOPICS are now text (`TextTemplate`); two extra paragraphs `TOPIC_EXTRAS`
    (`aedTraining`: the "we can also train your team" offer when no training is on the quote; `generalOnly`). `buildQuoteEmail(..., overrides)`.
    Proven word for word against a snapshot of every email before the change (`tests/fixtures/quote-emails.json`, `topic-texts.json`).
  - `src/lib/templateStore.ts` + `/api/templates`: keys `quote:<id>`, `ts:<id>`, `topic:<id>` saved in `mailTemplates` only once changed (saving the
    built-in text deletes it); `aed_onboarding:<step>` / `fulfil_gratitude:<step>` edit those flows' own documents (Admin only; subject on step 0;
    the thank-you subject must keep "Thank you for hosting", Shikha's Zoho Mail filter). Unknown placeholders refused. Log: `mailTemplateEdits`
    (key, by, at, before, after; after null = reset). The saved flow docs matched the code's defaults exactly on 10 Nov, so Reset was safe.
  - `/templates` page (`Templates.tsx`, menu for `canQuote`): list (dropdown on phones), subject + message, placeholder chips, problems before
    saving, preview with a made-up quote (owner was told: not a real one) and a "no expiry date" switch, Save / Undo changes / Reset to built-in.
    Phone bottom menu: two rows of four. Email step: reads `?overrides=1` once, then fills; "Edit templates" link opens a new tab.
  - The AED / thank-you emails' `fill` is now `renderTemplate` (same result; `[ … ]` works there too).
  - **Not proven live:** no real save yet, and the email step with saved wording only in tests (it needs Zoho).
- **Traps:** `gh` isn't installed: deploy check with `curl https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/status`.
  Inline `node -e` with apostrophes or backticks breaks in the shell: write scripts with the Write tool. Browser checks:
  `overdue.cjs`, `tpl.cjs` (saves faked in the browser) in the scratchpad named in step 3.

**Start of the next session (25) — superseded by the session 26 block above:**
1. `git fetch`; `git status`; `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected: nothing either way (all pushed on 10 Nov).
2. `npm test` (**189** should pass; tests can't reach the network any more, see below) and `npx tsc --noEmit -p tsconfig.json`. If tsc complains about
   `.next/dev/types`, a dev server left them: `rm -rf .next/dev` (it's in .gitignore) and run it again.
3. Read-only checks: database speed (§9 #18), Sync log (also `salesError`), Zoho calls today, `itemEdits` (has anyone saved a real Edit or picture yet?),
   kv `zia:*` (`answeredAt`, don't print the text), `totalSupplyQuotes` (any real sends?), kv `zoho_items`: items with `brochure` should now also have
   `brochureId` (filled by the hourly sync on the new code; 12 had a brochure on 9 Nov, 0 had the id yet), and active merges on `sale:` cards (3,520 on 9 Nov).
4. Ask the owner, one line each: is `TS_GMAIL_APP_PASSWORD` on Vercel yet? Did the test quote with brochures reach their inbox (and any Zoho size error)?
5. **Next task: #4 editable email templates** ("we should technically be able to edit templates on the page"). Restate with defaults and wait for "yeah":
   where they're stored (a new collection or kv), who can edit, per-template subject and body with the `{placeholders}` the code fills today, a Reset to
   the built-in text, Total Supply's templates too or not. Then, if the owner wants: Zia (fix the Flow mapping or remove it), each person's own signature,
   an overdue filter on Sales, a third quotation company. Nothing else is promised.

**Session 24 in short (5–10 Nov), all live at `ef07c27`:**
- **Total Supply quotation:** built, can't send until the owner adds the Gmail App Password (`TS_GMAIL_APP_PASSWORD`) for **saletotalsupply@gmail.com**
  (spelling confirmed 9 Nov). Logo, stamp, bank details and signature still to come. Details in the block below.
- **Sales / Fire boards:** a payment card is now one invoice's share (`sale:payment:<paymentId>:<invoiceId>`); invoices of one PI fold into one card; Zoho's
  balance 0 counts as paid. All 3,469 old merges reverted (batch `session24-sales-fire-merges`), then Admin pressed Merge all on 5 Nov: 3,520 merges,
  exactly the dry run. Disney (#1978 across 404/405/406, 407 alone and unpaid) and Shanti Metal (624 with #682 + #1447's share) checked on real data.
- **Training board:** the same safeguard without breaking anything: `paymentCardIds` keeps `payment:<id>` for a payment that pays one invoice (all 48 saved
  ids and Logistics links unchanged); a card per share only when a payment pays several (none did on 9 Nov).
- **Items:** every member sees and edits everything (Edit, pictures, PDFs); only starting a quotation stays with those who quote. Add PDF: Local storage
  (up to 4 MB) or Zoho WorkDrive (own read-only connection, proven with one real 2 MB pick on the test item). The 1 MB rule is gone.
- **Brochures on quote emails** (main quote only, never Total Supply): ticked chips in the email step; the server reads each PDF from Books
  (`GET /documents/{id}`, proven read-only) at send time. **No real send yet.**
- **Add email:** says what's missing (Zoho needs first and last name); a @thinkhealth.in address is never saved on a customer (Move to Cc).
- **No. of People** can be corrected in Certificate details before a training is completed (`set_people`, no reminder run, undoable).
- **Prashant Sawale:** member created (PIN from the owner, never written down); no boards, no Follow-ups; Overview, Calendar, Progress tracker, Items.
- **Small fixes:** a `?open=` link to a Sales/Fire card opens it whatever board was last used; tests block `fetch` (`tests/register.mjs`), so none can
  call Zoho, Gmail or WorkDrive again.
- **Owner's side:** Gmail App Password; Total Supply files; remove the test cabinet PDF from Hot Water Bag Standard in Books; send one quote with a
  brochure to their own address; optionally try Item Edit and + Add picture on the test item.
- **Traps learned:**
  - **Pushing:** the permission check refused `git push` twice on 5 Nov even after "push it"; the owner added `Bash(git push origin master)` to local settings.
    Push with exactly `git push origin master`, on its own, and only after the owner says "push". Deploy check: curl the GitHub commit status API, then
    look for a new string in the live JS on both addresses.
  - Shell heredocs eat backslashes (`\d`, `\s`): write edit scripts with the Write tool. Many files are CRLF: scripts normalise to LF and back.
  - A temporary probe (an uncommitted route plus `next dev`) is the safe way to see a Zoho answer without reading tokens; remove it, then `rm -rf .next/dev`.
  - Browser checks: the Sales board starts on "This week", so clear the date filter (`aria-label="Clear the date filter"`) to find older cards; a popup
    screenshot taken too soon catches its fade-in and looks see-through: wait about a second.
  - Scripts from this session (read-only unless the name says otherwise): `C:\Users\USER\AppData\Local\Temp\claude\3cbf5af64e28e316\152de242-dd11-4a76-ac5f-b8d33a06213f\scratchpad`:
    `checks.cjs`, `dryrun.ts`, `disneyboard.ts`, `shanti.ts`, `salesview.cjs`, `tsstep.cjs`, `brostep.cjs`, `addstep.cjs`, `peopleview.cjs`, `wdstep.cjs`,
    `viewitems.cjs`, `openlink.cjs`, `shot.cjs` (PDF to PNG; puppeteer-core and pdfjs in its `r` folder). They WRITE to live, don't rerun:
    `revertsales.cjs`, `addprashant.cjs`, `wdpick.cjs`.

**Session 24 (5 Nov) — Total Supply quotation, pushed and live at `01b1670` (both addresses; also carries `7f3c139`), but it can't send: the owner doesn't have the Gmail App Password yet, and we wait for it.** Wins over the block below. Owner's words: "send yet another quotation from saletotalsupply@gmail.com" with the main quote's items, "each item increase its price by any random number between 1-15%", dynamic templates with lines changed, the PDF made from their Total Supply invoice (TS-INV-23-24-191), signed Parteek Nathani with 7417114450 under the name, number `Quotation-2026-11-05-001` ("yy/mm/dd/ID"; IST day, then one running number that never resets: "let it increase as much as it wants", kv `ts_quote_no`).
- **Code:** `src/lib/totalSupply.ts` (sums, tested against the invoice; templates; company details in `TS`), `totalSupplyPdf.ts` (pdf-lib, standard fonts), `totalSupplyAssets.ts` (logo, stamp: EMPTY), `totalSupplyMail.ts` (nodemailer → Gmail SMTP), route `?ts=`, `?tsPdf=`, POST form `tsEstimateId`, button in `EmailStep`. Each one sent: `totalSupplyQuotes`. Zoho is only read; the main quote is untouched and not marked Sent.
- **Before it can send (owner):** App Password for saletotalsupply@gmail.com (needs 2-Step Verification) in Vercel as `TS_GMAIL_APP_PASSWORD`, then redeploy. Without it the step shows prices and PDF, and sending is refused.
- **Still needed from owner:** logo and stamp files (the attachment never reached disk; extract them or get PNGs, put base64 in `totalSupplyAssets.ts`), Total Supply's bank details (none printed for now), final signature. Should the phone number also go on the PDF? It's only in the email for now.
- **Proven:** 162 tests; browser check with everything faked (`tsstep.cjs`, 1728×958 and 390×844); one real quote read through the local server and its PDF looked at, no writes. **Not proven:** a real Gmail send and a real number + record: nothing tried live. First send goes to the owner's own address only.
- **Choices to tell the owner about if asked:** topic paragraphs in the email are the main quote's word for word (only the templates are reworded); item SKUs aren't printed (Books' quote doesn't); a failed Gmail send skips a number. Owner was told once about cover-bidding risk and that it should stay off tenders and GeM; their call.

**Sales board, payments and split invoices (5 Nov), owner's "yes", live at `9074ef6`:** `sales.ts` (`payCardId`, `dealRef`, `dealInvoices`, payment folds). Dry run on real data: all money lands on cards, about 3,520 merges under the new rules, none left over. **Done:** all 3,469 old merges on `sale:` cards reverted straight in the database after the deploy (owner: "all old merges in the sales dashboard … same with fire safety dashboard and nothing else"), marked `revertedAt`, `revertBatch: "session24-sales-fire-merges"`, nothing deleted; read back 0 active, the 216 on other boards unchanged. To undo: `$unset` those on that batch, but the invoice→payment ones use the old id and no longer apply. **Done 5 Nov, 15:37 IST:** Admin pressed Merge all on both boards (3,520 merges, exactly the dry run). A `git push` needed a permission rule from 5 Nov: `Bash(git push origin master)` in local settings, run as a plain command. The Training board (`pipeline.ts`) got a safeguard on 9 Nov (`paymentCardIds`): `payment:<id>` as before for a payment that pays one invoice, so all 48 saved ids and the Logistics links stay; a card per share (`payment:<id>:<invoiceId>`) only when one payment pays several. None did on 9 Nov, so nothing moved. The old card id was `sale:payment:<paymentId>`, so one payment across several invoices became one card, and the last row read won. Example: Disney #1978 pays 2026-01-404/405/406 and shows only 406's ₹39,520; 45 payments, ₹66,17,730 not shown. Also Shanti Metal 2025-01-624: #682 ₹6,384 + #1447 ₹21,240 (its share sits on the 2025-01-571 card); Zoho balance 0, but ₹129.60 isn't a payment, so `paidInFull` is false. The plan: one card per invoice's share of a payment, so a transfer doesn't join separate deals; invoices of one PI fold together; unpaid ones stay in Invoice sent. Old events use the old id: translate them. Owner: "any payment recieved that has the reference to its invoic number will merge".
**No. of People in Certificate details (owner, 5 Nov: "they might want to change the number of people that came in the training before marking the training complete"):** a scheduled, not completed training's popup has a No. of People row (1 or more; shows the PI's count when it differs). Saves its own `set_people` event (people, before), not a `set_training_date`, so no reminder run and no date or trainer change; `scheduleOf` applies it, and Changes can undo it. The popup now opens over the page with a blur behind it.
**Prashant Sawale (5 Nov, live at `951f727`, member created on the live site with the owner's PIN; AED and Sales data answer 403 for him):** "should not have the access of follow ups for now". `boardsFor` gives him no boards, `hasFollowUps` hides the menu item and blocks the page and `/api/aed`. Overview, the ticker and Calendar stay (owner: "let him see"), so the training data they use stays readable. To give him Follow-ups later, change his line in `roles.ts`.
**Items for everyone (5 Nov, "let all users see the items"):** the menu link and page for all members. Then "all members should be able to edit and change everythings": every member can Edit (name, price, offer price, GST, HSN, identifier, stock, description), add pictures, add or replace PDFs from either source; each is in `itemEdits` with who did it. Only starting a quotation stays with those who quote (no ticks or Create quotation, the customer list isn't loaded). For them the server allows `?items`, `?item`, `?image`, `?wd`, the brochure and picture forms, `wdPick`, `editItem`; everything else stays refused. WorkDrive's Connect stays Admin's. They see prices, stock and quote counts.
**Add PDF from WorkDrive (5 Nov), built:** `src/lib/workdrive.ts`, `WorkDrivePicker` in Quotations.tsx, route `?wd=1&path=`, POST `wdPick`, PUT `workdrive`. Add PDF / Replace PDF open a choice, Local storage or Zoho WorkDrive. Own read-only connection, kv `zoho_workdrive`, scope `WorkDrive.files.READ`; Admin connects from the picker. Each folder in `path` must be listed inside the one before, from the root folder, so nothing outside it can be reached. The 1 MB rule is gone (owner, 5 Nov: "it doesnt really matter", the note on the Books field was their boss's): 4 MB from the computer (Vercel's limit), 50 MB from WorkDrive (a guard for one server call). Zoho may refuse a large file itself; no PDF over 1 MB has been tried yet. **Connected by Admin on 5 Nov; browsing the real folder works on the live site** (zohoapis.in, scope fine, 20 folders at the top, about 150 ms a folder; a folder outside it is refused). **The first real pick (5 Nov, Hot Water Bag Standard, owner's "go") failed safely with a 401:** the docs' download.zoho.in answers INVALID_OAUTHSCOPE to this scope; `zohoapis.in/workdrive/api/v1/download/{id}` gave the 2 MB PDF with the same token (read-only local probe, since removed), so `DOWNLOAD` uses it. **Proven at `77de5fd`:** the same pick then worked, a 2 MB PDF from AED Accessories, read back in Books on the Product Brochure field, price and 3 pictures unchanged, so Zoho accepts over 1 MB. That cabinet PDF is still on Hot Water Bag Standard (the test item): the owner can remove it. Not tried: 4 MB+ from WorkDrive. After it connects: browse, then first real pick on Hot Water Bag Standard only, read back in Books.

**Start of the next session (24) — superseded by the session 25 block at the top:**
1. `git fetch`; `git status`; `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected on 5 Nov: GitHub at `2c2d7e8`, this docs commit one ahead until the owner says "push".
2. `npm test` (**146** should pass) and `npx tsc --noEmit -p tsconfig.json`.
3. **What's live?** Vercel started no deploy for `7f3c139` (description in 4 lines) or `2c2d7e8` (empty, to trigger it): GitHub had an incident from 15:19 IST on 4 Nov, cleared by 5 Nov, and no status ever appeared on those commits. The next push should carry them. Check the live JS for `line-clamp-4` with "Show less" on `/items`. Confirm a push with `git ls-remote` and a deploy with the live site before anything that writes; `git push` also failed twice at random that day, and a retry worked.
4. Read-only checks: database speed (§9 #18), Sync log (also `salesError`), Zoho calls today, `itemEdits` (on 5 Nov only 2 brochure uploads, so Edit and Add picture have no real save yet), kv `zia:*` (`answeredAt`; none yet; don't print the text).
5. **Then the owner's new task, which they will explain themselves. Don't start it or guess it.** Their words so far, 5 Nov: "theres another company we have names Total Supply. so sometimes a buyer might ask for multiple quotations from us , you get me they want 2-3 quotations". Nothing is built and nothing has been checked about Total Supply, such as whether it's in this Zoho Books organisation or a separate one (a separate one would need its own connection). Restate it in numbered steps with defaults and wait for "yeah".
6. After that, QUOTATIONS-PLAN.md "Left to do".

**Session 23 in short (full notes in QUOTATIONS-PLAN.md "Left to do" and "Status, session 23"):**
- **Connection:** the quotations connection is now `ZohoBooks.fullaccess.all` (owner's choice after being told the risk): `POST /documents` refused narrower scopes. It writes to real Zoho data; `canQuote` and `hasFullAccess` guard the routes. A code only works with the Self Client that made it (`clientsToTry`).
- **Test item:** Hot Water Bag Standard, id 982417000007512064 (owner's pick). Its pictures are real. Reading items and small writes on it went through the claude.ai Zoho Books connector; uploads can only go through the live site.
- **Permission check:** it refuses a push unless the owner says "push" outright, and refused a bulk delete by file name. It also refused a broad stop of `next` processes.
- **Test server:** `node node_modules/next/dist/bin/next start -p 3001`, run in the background, stops cleanly with TaskStop. `npx next start` leaves it alive, and a stale server answers old code without any error.
- **Scripts:** `C:\Users\USER\AppData\Local\Temp\claude\d--Projects-Training-Dashboard-trainingDashboard\148008be-1f1b-4aed-aad3-a381c0827aa5\scratchpad`: `items.cjs`, `fit.cjs`, `edititem.cjs`, `addemail.cjs`, `addpdf.cjs`, `addpic.cjs`, `everything.cjs`, `location.cjs`, `connect.cjs` (browser checks, writes faked or aborted), `secretscan.cjs`, `state.cjs`, `conn.cjs`, `live.cjs`, `watch.cjs`. They use puppeteer-core from the session 22 scratchpad named in that block's traps. `uptest.cjs`, `realpdf.cjs` and `addtile.cjs` WRITE to live: don't rerun them. Temp folders can vanish; rebuild from these notes.
- **Editing:** Edit-tool anchors spanning lines fail on files with CRLF (`zoho.ts`, `kpi.ts`, parts of others). Use single-line anchors. Write edit scripts with the Write tool, and never chain a test that writes after a push without checking the push and the deploy (that left stray files on 4 Nov).

**Session 23 (4 Nov) — wins over everything below.** All pushed; `git log` has one commit per step. Vercel started no deploy for `574f4e7` (no status at all on the commit, after 30 minutes), so check what's live before trusting it: a picture request with a bad item id answers "Unknown item" on the new build, "Unknown quotation" on the old one. **Start from
QUOTATIONS-PLAN.md "Left to do"**, then its "Status, session 23" for how things work and where they differ from the plan. Plan steps 1-7 and brochures are built, plus
Add email, the Items page at `/items`, item Edit, Add PDF, Add picture, and the certificate name's Edit. The owner confirmed the quotations@ sender works. The push needs the
owner to say "push" outright: the permission check refuses anything vaguer, and it refused a bulk delete by file name. Traps: `TaskStop` on `npx next start` leaves the server alive and `Get-NetTCPConnection` can miss it, so start the test server
with `node node_modules/next/dist/bin/next start -p 3001` (which stops cleanly); a stale server answers old code without any error.
Admin's Reports hides the built-in tabs (per person, `/api/analytics/prefs`), so a new built-in tile isn't visible there.

**Start of the next session (23) — superseded by the block above:**
1. `git fetch`; `git status`; `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected: all at this
   docs commit (on GitHub only if the owner said "push" after it was written; before that, one commit ahead).
2. `npm test` (**110** should pass) and `npx tsc --noEmit -p tsconfig.json`.
3. Read-only checks: database speed (§9 #18), Sync log (also `salesError`), Zoho calls today (kv `zoho_calls:<IST day>`,
   limit 2500; 338 on 3 Nov, peak 981 on 31 Oct; it undercounts a little, being recorded with each sync).
4. **Zia:** did `/api/zia` get an answer yet? kv `zia:*` docs: `askedAt`, `answeredAt`, length of `text` (don't print the text).
   None had one on 3 Nov. The flow's failure is the owner's to look up (Flow → History); see QUOTATIONS-PLAN.md.
5. Then **QUOTATIONS-PLAN.md**, top to bottom. The owner said "yeah" to all of it; nothing in it is started. Ask for the Flow
   screenshot, but don't wait for it.
6. Open questions: QUOTATIONS-PLAN.md "Owner's side" (primary email also changing invoices' sender? Zia credits?).
   Unasked ideas: `salesDocs`' two newest estimates (982417000023535008, 982417000023585007) answered "Resource does not
   exist" from Zoho on 4 Nov: deleted test quotes, probably still in the Sales copy until a full sync; check they've gone.

**Session 22 (3–4 Nov) — newest; wins over everything below.** Owner's prompts, in order. Everything here is pushed and live.
- **Checks:** clean. Open questions answered: "its good as it is" (Training board order and the "Fire Safety" name stay).
- **"write quotation emails based on the items … templates … dynamic names … humanized … more flexible"** → `62c19df`:
  `src/lib/quoteEmails.ts`. 7 templates (the tone: New, After our call, Revised, Repeat order, Formal, Short, Reminder) + one
  paragraph per kind of item (`TOPICS`, `topicOf`: 17 topics from the Zoho identifier plus a few name checks, because identifiers are
  loose: AED trainers sit under All AEDs). Each is a chip that can be switched off. Pads / batteries only → Repeat order. Template
  dropdown in `EmailStep`, plus "Zoho's standard email". Changing template after typing asks first.
- **Zia, in five rounds.** Owner wanted Zoho's own Zia, not paid AI ("we cant spend anything") and not Gemini's free tier (it may use
  customer data). Zia has no API in Books or Mail.
  - `73da866`: Send to Zia leaves a brief as a draft in **learn@'s Zoho Mail** (owner's pick; alias on Shikha's mailbox), addressed to
    itself; Pull from Zia finds the newest draft by quote number. Worked live. Owner: "i dont want to open zoho mail".
  - `6073299`: **Zoho Flow** can run Zia (Zia Utilities → Generate customized response). `src/lib/ziaFlow.ts`, `src/app/api/zia/route.ts`
    (no sign-in; key checked; only a quote asked about within the hour). Env `ZIA_FLOW_URL` + `ZIA_FLOW_SECRET` on Vercel, set by the
    owner. Without them the draft way stays. The email step checks every 3 s for 2 minutes. **Still failing inside Flow**, cause unknown:
    needs the owner's History screenshot.
- **`d4621cb`** paragraph spacing; **`523d99d`** the owner's full signature on all templates and on Zia's emails; **`84e415d`** no more
  "Quotation Quotation-24-…" (Zoho's numbers already say it); **`87a4247`** the message box follows the theme ("burning my eyes"): inside
  it every colour is forced to the theme by CSS only, so Zoho's black text stays readable and what's sent keeps its own HTML.
- **Last prompts, not built:** see QUOTATIONS-PLAN.md (sender + always-CC + signature per person, item table, same trainer on the same
  date, Overview date button, average invoice KPI, Items page, quote from items, brochures).
- **Traps learned:**
  - Zoho's call to read the quote email answers much more than the route passes on (`from_emails`, `from_address`, `cc_mails_list`,
    `emailtemplates`). To look: temporary uncommitted `_raw: j`, then revert. Never read stored tokens directly.
  - The browser check of the email step: `C:\Users\USER\AppData\Local\Temp\claude\d--Projects-Training-Dashboard-trainingDashboard\d3418fdb-315b-455a-be79-3440f23e8d36\scratchpad\emailstep.cjs`
    (`node emailstep.cjs W H theme flow|mail`; theme = `light` or e.g. `dark-midnight`). Local `live` is false, so it fakes `live: true` on
    the list GET and every POST in the browser, takes the first customer (some have no emailable contact), and accepts the "Send
    another?" dialog. It needs that scratchpad's `node_modules` (puppeteer-core); copy from an older one if missing.
  - Stopping `next start` by PID shows as a failed background task (exit 255). That's expected.
  - `next build` output changes while a server runs from it; stop the server first.
  - Quote email `Save and email` opens `EmailStep` from `QuotePopup`; `compose` is built where `EmailStep` is rendered.
  - The Flow webhook URL holds a key (`zapikey`) and the owner pasted it in chat: don't copy it into files, commits or replies. The Desktop file
    `zia-secret.txt` holds `ZIA_FLOW_SECRET` unless the owner has deleted it.

**Start of the next session (22) — superseded by the block above:**
1. `git fetch`; `git status`; `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected: all at this
   docs commit (pushed only if the owner said "push" after it was written).
2. `npm test` (**99** should pass) and `npx tsc --noEmit -p tsconfig.json`.
3. Read-only checks: database speed (§9 #18; 7.1 MB/s on 3 Nov), Sync log (also `salesError`), Zoho calls today (kv
   `zoho_calls:<IST day>`, limit 2500 — the item list is now read hourly, ~6 calls, and new Sales documents' lines up
   to 30 a sync), Sales copy (kv `sales_state`, `salesDocs` ≈ 1,920 / 1,050 / 1,060).
4. **Fire Safety board** (new): kv `zoho_items` items with identifier "Fire Blankets" (16 on 3 Nov, compared without
   case); live `GET /api/sales` → `fire` (47 documents on 3 Nov: 31 quotes, 10 sales orders, 6 invoices) and the Fire
   Safety tab's header counts. `salesDetails` grows by the Books line reads (≤ 30 a sync, documents from the last 14
   days the Analytics copy doesn't have yet) — it should stay small.
5. **Calendar "Mark done"** (new): meetings / events dated from 3 Nov (`ENTRY_DONE_FROM`) whose day passed without
   `doneAt` → Shikha's red "Mark done" to-dos. Only one entry existed on 3 Nov (29 Oct, before the cut-off).
6. Training dates: no `set_training_date` with a malformed value should appear any more (the server refuses them since
   `eb6b5fd`). The one bad one (Tata Motors Pune, "20206-11-03T11:00") was reverted by Priyanka and re-set to 4 Nov 10:00.
7. Then the owner's next pick. Open, unasked: should the Training board also sort by recency (only Sales was asked)?
   Keep the board name "Fire Safety" now that the identifier is "Fire Blankets"? The Sales flag cut-off question is
   moot (both Merge alls pressed).

**Session 21 (3 Nov) — newest; wins over everything below.** Owner's prompts, in order (every one pushed and live, one
commit per step, §11 before each push; push from Git Bash; deploy checked with
`curl https://api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/commits/<sha>/status` — no `gh` CLI here):
- **Checks:** `22083e5` was unpushed (pushed with the first fix); 90 tests; DB 7.1 MB/s; Sync log clean. The owner had
  pressed **Merge all flagged twice**: 30 Oct 2,650 merges, 3 Nov 08:06 IST 812 (798 Invoice ↔ Payment).
- **False "no longer in Zoho Books" notices** (found in the checks, "yes go ahead"): `zohoNotices` judged Sales
  (`sale:`) merges against the Training board's `exists` → 2,650 false `zoho_change` events on 31 Oct (log clutter, no
  card moved). `0e803ee` (pipeline skips `sale:` merges), `8a40232` (store route refuses `zoho_change` on `sale:` cards;
  `tests/store-route.test.ts`; fake db gained `bulkWrite`, fake auth `memberIdOf`). Then, with the owner's "yes", the
  2,650 were **archived to `cardEventsArchive`** (`clearedScope` "false Zoho Books notices on Sales cards (31 Oct)",
  `clearedBy` "Claude (owner OK, session 21)") and deleted (guard: kind + by "Zoho Books" + all `sale:` ids).
- **Sales popup** ("looks ugly and congested … customer details | IDs and dates … in a table", then "align everything
  properly, fit in one window", "all this stuff at the bottom, move it up"): `6371663`, `2129b75` — `SalesModal.tsx`:
  left column Customer details (`CustomerFold`, one line until clicked, open while editing; `Compact` exported from
  CardModal) · Sales person · Payment · Notes; right Merged · IDs & dates (`DocsSection dense`). Each column's last box
  stretches. The document fills the rest (xl: flex column, `h-full`): a ruled table (number columns `w-px nowrap`),
  "N items", ≥ 15rem then scrolls inside under a sticky header; totals + Ship to beside it (19rem → 17rem column).
  Fits 1728×958 without scrolling; 1366×768 scrolls a little.
- **"sort it all by recency"** → `1eda9b2`: Sales columns newest first (`recentFirst` in sales.ts: docDate, or
  customerSince for Potential Customers; same day → higher number, numeric compare).
- **"by default it should show this week"** → `ec6727e`: the Sales (and Fire) board's own date filter starts at
  `thisWeek()` (DateFilter.tsx, Mon–Sun, chip "This week"); other boards unfiltered; "This week" shortcut in the range.
- **Meetings / events can be marked done, "also shikha's responsibility"** (restated in 4 points; owner "push it … also
  remove the tracker for admin, duh" = yeah) → `764d91d` (CalendarEntry `doneAt` / `doneBy`; entry popup Mark done /
  "✓ Done · Reopen" + Undo; tick on the calendar; red dot when past and unmarked — `entryOverdue`, `ENTRY_DONE_FROM`
  in roles.ts), `4757ee6` (todos.ts: Shikha "Mark done", tone bad; Work done "Meeting done" / "Event done"; the to-do
  route reads entries from 3 Nov + done ones; `tests/entries.test.ts`), `11f37c5` (no status card / to-do list /
  matrix row for Admin — kept in the matrix only while an open request involves Admin).
- **"Invalid Date" on Priyanka's tracker** → Priyanka typed year "20206" on 2 Nov; "20206-…" sorts after today so
  `dateAllowed` passed it. `eb6b5fd` (`dateAllowed` needs a 4-digit year, ≤ 2 years ahead; server `goodTrainingDate`
  refuses malformed `set_training_date`). Then "postponing not working … why does it let you add 6 digits" →
  `edbbc44`: **every date box has a `max`** (Chrome then keeps the year to 4 digits — tested: 222222 → 2222);
  `maxTrainingDate`, `MAX_DATE`, `dateProblem` (CardModal) — the AedSmartx Schedule / Postpone / Change date box and the
  calendar's New AED training say why the button is grey; a broken stored date no longer pre-fills. The Training
  board's `DaysPicker` is click-only. Priyanka fixed Tata Motors herself (4 Nov 10:00).
- **"each person should see their things first"** → `b1a170c`: calendar days list your own (ownsTraining /
  ownsEntry) first, you first in the legend. The tracker already put you first.
- **"turn off whatsapp messages for priyanka. only keep mail"** → `47892ee`: `WA_PEOPLE` without her, `waFor` in the
  send loop (a saved number is ignored).
- **Fire Safety board** ("a separate fire safety dashboard … sales diff, fire safety diff … item identifier"; plan in
  5 points, "yessir" = defaults) → `968b035`, then "item identifier: fire blankets, ive changed it" → `19c56b0`, then
  "they dont show up" → `af59399`:
  - BoardKind **`fire`** (roles.ts; same people as Sales — full access + Pranjal); FollowUps: `fireMode` is a
    `salesMode` (same cards `sale:<kind>:<id>`, popup, tools), no Potential Customers column, title "Fire Safety".
  - Which documents: salesSync.ts `docItems()` = document → item ids from the **Analytics copy's Quote / Sales Order /
    Invoice Items** (`analyticsItems()` reads the three `za_tables` docs directly, memo per `za_state.refreshedAt` —
    `quoteItems` is in `STOCK_TABLES`, which `copyTables` skips unless asked; the item id there is **"Product ID"**,
    "Item ID" is the line id), plus zohoDocs lines and `salesDetails`. `fireItemIds()` = items whose identifier is
    `FIRE` ("fire blankets", no case). `salesData().fire` = document keys; `SHAPE` 3; memo key includes the Analytics
    refresh. syncSales reads lines of new documents the copy lacks (≤ `LINES_BATCH` 30, last `LINES_DAYS` 14) into
    `salesDetails`.
  - sales.ts `fireDeals()` (union of quote ↔ PI ↔ invoice by reference, payments by invoice, board merges) and
    `splitForBoard()` (a customer merged into a fire deal stays off Sales' Potential Customers). Tests in sales.test.ts.
  - zohoSync.ts: **the item list is read again hourly** (`ITEMS_EVERY_MS`), counted as a change only when it differs.
- **"these item rows should be movable … hold n pull them up n down"** → `945c38c`: Quotations lines have a ⠿ grip
  (pointer drag with a drop line; arrow keys), from two lines on; the order is the quote's order in Zoho.
- **Traps learned:**
  - The auto-mode classifier **refused pressing Sync now on the live site by script** — ask the owner to press it.
  - Edit scripts through heredocs / `sed` / `node -e` **lost regex backslashes three more times** (`\d` → `d`). Write
    edit scripts with the Write tool; grep the result for the regex afterwards.
  - `next dev` hangs on the Sales board (3,000+ cards) — browser checks use `next build` + `next start -p 3001`; stop it
    by PID afterwards (Get-CimInstance … `trainingDashboard` + `next`).
  - Browser scripts: the boards page is **`/follow-up`**; the Quotations list opens a quote from each row's **Quote**
    button; type into a date box after clicking its first segment.
  - Puppeteer + Chrome: a date box without `max` accepts 6-digit years.
- **Still to do / ideas:** none asked. Owner-side list unchanged (CRON_SECRET, hello@ reconnect, Classic Citi rows,
  Zoho Mail filter, gratitude wording, JW Sahar rows).

**Start of the next session (21) — superseded by the block above:**
1. `git fetch`; `git status`; `git log --oneline HEAD..origin/master` and `origin/master..HEAD`. Expected: all at this
   docs commit. More than one Claude session has pushed to this repo before — always check before committing / pushing.
2. `npm test` (**90** should pass) and `npx tsc --noEmit -p tsconfig.json`.
3. Read-only checks: database speed (§9 #18), Sync log (look for `salesError` on the lines too), Zoho calls today
   (kv `zoho_calls:<IST day>`, limit 2500), **Sales copy** (kv `sales_state`: `version`, `fullAt`; `salesDocs` ≈ 1,900
   estimates / 1,050 sales orders / 1,050 invoices; `salesPayments` — the first fill reads 150 paid invoices a sync,
   853 were left on 30 Oct, so it should be done; `/api/sales` → `pending` should be gone).
4. **Did the owner press "Merge all flagged" on the Sales board?** Count `cardEvents` with `kind: "merge"`, `mode: "all"`
   (read-only). If yes, invoices whose payments were read later have new Invoice ↔ Payment flags — pressing it again
   merges those.
5. **Open question to the owner (unanswered):** Sales board — instead of merging history, should documents dated before
   a cut-off (suggested 1 Oct 2026) start without flags? Moot if they pressed Merge all.
6. Then the owner's next pick. HANDOFF §5 has no table for session 20 — the prompts are in the block below.

**Session 20 (30 Oct) — newest; wins over everything below.** Owner's prompts, in order, and what came of them (all
pushed and live; every commit one step, §11 before each push):
- **Checks** (start of session): clean — GitHub = live `2f72793` (`bac217d` had been pushed by then), 69 tests, DB
  7.3 MB/s, Sync log ok, `za_catalog` 106 tables, `reportFields` / `reportParams` empty.
- **"yeah"** to the Tableau list a/b/c with defaults → built:
  - **a) Quick table calculations** (`97bfdd6`): value pill ⋯ → Show as Running total / % of total / Difference /
    % change / Rank. `src/lib/analytics/tablecalc.ts` (`applyTableCalcs`, run at the end of `runQuery` after totals,
    down the rows as shown, per series with a split; comparison gets the same; totals: running = total, % = 100, others
    none). `Spec.calcs` (measure key → calc). Sentence / title name it ("Revenue (running total)"). KPI trend lines
    drop `calcs`. Tests `tests/tablecalc.test.ts`.
  - **b) ⋯ → Edit report… on every tile, KPIs too** (`946dc25`): the team's version of a built-in tile = Mongo
    **`reportTileEdits`** (`_id` "<tab>.<tile>"), `src/lib/analytics/tileEdits.ts` (`applyTileEdits` on `builtIns` in
    Reports.tsx — so it shows on its tab, edited tabs, My dashboards, the library), route
    `/api/analytics/tile-edits` (GET all; POST `hasFullAccess`, same dataset only; DELETE = Restore original). Builder
    `tile` mode: data fixed, "Save for the team", analysis tiles lock rows / values. "edited" chip; KPI band / canvas
    numbers got a ⋯ (`KpiHead`). Saved reports on a dashboard: Edit for author / Admin. Dashboard `Tile` gained
    `ref` (custom.ts `toDef`) and `edited`. Tests `tests/tileEdits.test.ts`; **test loader fix** (`tests/register.mjs`:
    the extension regex lost its backslash inside a template string — "tileEdits" passed for a .ts file); fake db
    `replaceOne` keeps `_id` like Mongo.
  - **Reports crash guard** (`73131c0`): an `/api/analytics` answer without `datasets` (401, 503) showed "This page
    couldn't load" — now shows its message. Was latent on live too.
  - **c) ECharts 5.6 → 6.1.0** (`6170d4d`, npm audit 0): **`features.LegacyGridContainLabel` must stay in `core.use`**
    (Chart.tsx) — without it v6 lays out `grid.containLabel` its new way (wider label column, thinned axis amounts).
    Checked every Reports page vs live v5 (pixel diff + side by side); left: v6 hides an axis amount that touches its
    neighbour, shows a few more letters of long names.
- **"push"** ×2, then: **"training scheduling is shikha's work and should show in her tracker"** → Progress tracker
  to-do for Shikha: PIs Ready to schedule → "Schedule the training" (`3ffd908`); **"moving any Flagged card in training
  dashboard is shikha's work"** → every Training-board flag group → "Review & merge", once per group (`79f61a6`).
  `src/lib/progress/todos.ts`.
- **Quotations feedback** (owner tried it live; "the customer creation is working, good work mate") → `aceb7fc`:
  - Save and email → back → reopened → Save and email made a **second quotation**: opening a customer whose newest
    quote is a **draft** now continues it (banner, "Save the draft"; POST `estimateId` → `updateQuote` = PUT
    `/estimates/{id}`, only while still a draft of theirs; ZohoBooks.estimates.UPDATE was in the scopes from day one).
    "Went to them N days ago" counts only sent quotes; the email step marks `quotationsSent.sent`.
  - Email message box white with dark text in every theme. New customer form in sections (Company / Contact person
    / Address), salutation before first name, no "More".
  - Deleted customers / quotes hidden: `zohoLatest()` in the route — Zoho's newest 200 contacts + estimates (2 read
    calls, 10 min) — ours created in that span but missing = deleted. Older ones leave with the full sync.
  - Quick sorting: A–Z / Z–A / last quote newest / oldest / biggest / last bought / never quoted; headings sort.
- **"make a sales dashboard too …"** (plan restated in 8 points, owner: "push all of it … big brain time" = yeah) →
  `2366f10`…`6a1ba7a`, then **"I want to see their quote status too"** → `2c97a1f`:
  - **Roles:** `BoardKind` `sales`; full access gets it; **Pranjal Nikalje** (`/^pranjal\b/`) = Sales only, plus
    Quotations via `canQuote` (AppShell nav, quotations page + route). **Pranjal was added on live 30 Oct** (POST
    `/api/members/pin` like the admin screen, with the PIN the owner gave — not written here); checked: Sales 200,
    Quotations 200.
  - **Renames:** Training board's Leads column = **"Potential Leads"**; Sales = **"Potential Customers"**.
  - **Data — `src/lib/salesSync.ts`:** its own copy, never zohoDocs (§11 #7): Mongo **`salesDocs`** (list rows trimmed
    to `KEEP` fields), **`salesPayments`** (per invoice, `/invoices/{id}/payments` — the token can't list customer
    payments), **`salesDetails`** (one document's full detail, read when a card opens, kept until it changes), kv
    **`sales_state`**. Runs inside `runSync` (zohoSync.ts) in its own try/catch → Sync log `sales` / `salesError`.
    List pages only: quiet hour 3 calls; full check (9 am / 2 pm / Sync now) `listAll` ~25 calls; payments ≤ 150
    invoices a sync (`PAY_BATCH`). **Training-only** documents (every non-travel/freight line a Training Services item,
    judged from zohoDocs' lines) stay off; mixed ones are on both boards. `salesData()` memo keyed
    `SHAPE|sales version|zoho version` — **bump `SHAPE` when the data shape changes** (server memos on `globalThis`
    survive dev reloads). `/api/sales` (boards include sales) and `?doc=<kind>:<id>`. First fill: local Sync now on
    30 Oct (179 calls).
  - **Board — `src/lib/sales.ts`** (`buildSalesBoard`, pure, `tests/sales.test.ts`): card ids **`sale:<kind>:<id>`**
    (`kindOfId` in pipeline.ts reads them; roles `boardOfCard` → "sales"). Flags: Lead ↔ Quote, Quote ↔ PI (reference),
    Lead ↔ PI, PI (or quote) ↔ Invoice by reference — **no training step** — Invoice ↔ Payment once paid in full.
    Declined quote = Deal lost. Columns Potential Customers → Quotations → Performa invoice → Invoice sent → Payment
    received → Deal lost. Pipeline helpers (`apply`, `absorb`, `leadDraft`, `docDraft`, `applyCustomer*`,
    `sortEntries`, `Draft`) are exported for it. MergeModal: a `sale:` invoice merges with its payment without a
    training step. Cards show amount (`ZohoQuote.total` / `ZohoPI.total`, Sales only) and status chip (`docStatus.ts`).
  - **Popup — `SalesModal.tsx`:** the Training popup minus the training block + **DocumentSection** (items with
    description, HSN/SAC, qty, rate, GST %, amount; sub total, discount, shipping, each tax "CGST 9%", total; **Ship to**
    = a `<details>` heading). Number by kind (an invoice also carries its sales order's number).
  - **Status chips** (`src/lib/docStatus.ts`): Quotations page last quotation (status from `salesDocs`,
    `freshQuoteStatus()` re-read only when `sales_state.version` changes) and Sales quote / PI cards.
- **"light with light, dark with dark … no need to keep them experimental"** → `c022220`: the full themes (`full: true`
  in AppShell `THEMES`) sit in the Light / Dark groups; the full Plum is "Plum night". Ids unchanged.
- **"these are so many, just give me a merge all button"** → `18a73b7`: Sales toolbar **Merge all flagged**
  (full access) → `mergeAllSteps` (sales.ts): Quote → its PI, Lead → newest quote (else PI), PI / quote → the invoice
  citing it, Invoice → newest payment; one card into one card. Confirm shows counts (30 Oct: 2,650 = 923 / 805 / 852 /
  70); events are ordinary merges with **`mode: "all"`**, Undo takes all back; tracker Work done counts them once
  ("Merged all flagged cards ×n"). Checked with saves blocked: 2.3 s, no flags left. ~920 invoices cite no PI and stay
  unflagged in Invoice sent.
- **Traps learned this session:**
  - **Sign-in is cookie-based** (`th_session`): browser scripts must `page.setCookie` as well as set `th.session`,
    else the first API call is a 401.
  - `next start -p 3001` leaves an orphan child after the task is stopped — stop it by PID (Get-CimInstance; don't
    touch the dev server's own `start-server.js`).
  - Edits through `node -e` / heredocs still mangle `\` and quotes — write edit scripts with the Write tool; replace
    with `s.split(a).join(b)` after normalising CRLF.
  - Checking "is it live" by grepping page chunks doesn't work for code behind sign-in — poll an API route that's new
    in the push instead (e.g. `/api/sales`, `/api/analytics/tile-edits`).
  - Never put a member's PIN (or any secret) into HANDOFF.md or a commit.
- **Still to do / ideas:** the Sales flag cut-off question (step 5); Training-board quote cards could show the status
  chip too (owner asked only for Quotations + Sales); KPI names truncate sooner on phones since the ⋯; Tableau extras
  only if asked (level-of-detail, > 2 dimensions, field from a field); owner-side list unchanged (CRON_SECRET,
  hello@ reconnect, Classic Citi rows, Zoho Mail filter, gratitude wording, JW Sahar rows).

**Session 19, afternoon — the Tableau-style report builder (session 20 above is newer; this wins over what's below):**
Owner's words (30 Oct): "I should rather have columns and attributes … rows, columns, color, labels, tool tips,
filters, ability to add aggregated columns, or parameters … these are all the tables in my Zoho Analytics … read from
Zoho Analytics directly … remove what's there and add these tables instead". Plan agreed as an 11-point list, then
"yeah"; `REPORT-BUILDER-PLAN.md` is the first (older) version of it.
- **Security:** Next.js 16.3.5 → **16.4.3** (`1b928dd`, critical next/og RCE + cache advisories) + `npm audit fix`.
  **Left:** ECharts moderate XSS — needs 5 → 6 (major), its own step with a chart-by-chart browser check.
- **Builder screen** (`Builder.tsx`): three panes — Data (dimensions Aa / dates ◷ / measures # / Your fields ƒ /
  Parameters) · Build (shelves Rows, Columns (crosstab), Colour, Values, Label, Tooltip, Filters, When + live preview +
  a "You'll get …" sentence, `describe.ts`) · Format (Title, Subtitle, Axis names, Names, Chart, How many, Order).
  A new report starts empty. Several values with no split = one card each; mixed units with a split = a table.
- **Zoho tables as the data** (`tables.ts`, `tablesServer.ts`, `joins.ts`; mostly the other session):
  - "Pick a Zoho table": catalog = every table / column / type / link from Zoho's metadata (`viewDetails`), kv
    **`za_catalog`**; read in 85 s passes (`partial` until done) and **re-read only when Admin presses "Refresh from
    Zoho"** — owner: "I don't want to overuse the Zoho tokens". Hidden: Users, User Details, SMS Notifications, System
    Mails; personal columns (Zoho `isPIIColumn`, e-mail / phone) never reach the catalog. Money-out / bookkeeping
    tables Admin-only (`ADMIN_TABLES`).
  - A table's rows are copied the first time a report uses it (`za_tables` `_id` "zt:<view id>", gzipped) and again
    after 6 h; linked tables (Customer ID → Customers …) load only when a report uses their columns; "+ Add a related
    table" joins up to 2 more (keys "zt:<main>+<rel>…", nothing counted twice — `joins.ts`).
  - Invoices / Quotes / Sales Orders / Bills open with a removable "Status is not Void / Draft" filter (`STATUS_COLUMN`).
  - Any date column groups by Day / Week / Month / Quarter / FY; "When … by <date column>" (`Spec.dateField`).
  - Measures: Sum / Average / Min / Max / Count / Count distinct on the pill (`TABLE_AGGS`); "Total BCY" etc.
  - Old saved reports on the ready-made data still open and edit; new ones are Zoho tables only. The older
    "every column copied" layer (`extras.ts`, `za_state.columns`, `c8c2ca1`) is still in the code for those.
- **Calculated fields** (`calc.ts`, `/api/analytics/fields`, Mongo **`reportFields`**, `7b4d303`): "a number, only
  where …" (`filtered`) or two numbers combined ÷ − + × "as % of" (`combine`) — picked, read back as a sentence; used
  as `calc:<id>`; made by `hasFullAccess`, changed / deleted by the maker or Admin. A field can't use another field yet.
- **Parameters** (`params.ts`, `/api/analytics/params`, Mongo **`reportParams`**, `ParamControls.tsx`, `f5ae851`):
  number / word / date / list; filters follow one (is / at least / at most; dates on or after / before); `param:<id>` is
  a number in a field; `Spec.params` = the run's values (each viewer's own — dashboards keep them in ViewState with the
  saved filters and views; a box per parameter the page uses).
- **Labels** (`labels.ts`, `Spec.text`, `bac217d`, local): title / subtitle / axis names take `{total} {period} {top}
  {max} {rows} {filters} {today}` and `{<parameter name>}` via "+ Insert a value…"; Names renames columns / numbers
  (tables, legends, tooltips, CSV). Unknown tokens stay as typed.
- **Sales target = one team target** (`34d5e9e`): "Each person's share of the team target" uses the ₹50 L monthly goal
  (kv `reports_goal`, one-off months too); the per-person "Sales targets" popup was removed (owner: "sales target is
  50 lakh per month", option a).
- **Checked:** 69 tests (`tests/{extras,tables,joins,shelves,calc,params,labels,describe}.test.ts` …); browser checks
  of each step at 1728 (+390 for the shelves) — scripts in this session's scratchpad (rebuild from §9): builder,
  calcui, paramui, labelui, sweep (every page), p5browser (every Reports tab). Field / parameter saves were answered
  inside the browser test — **no test fields or parameters were written** (`reportFields` / `reportParams` are empty).
- **Traps learned:** files are **CRLF** in the working copy since the pull — edit scripts must match on `\n` after
  normalising; Next 16.4 allows **one dev server per folder** (a stale one on :3000 answers for all — find it with
  Get-CimInstance Win32_Process, don't kill another session's); Git Bash rewrites "/path" CLI args (MSYS_NO_PATHCONV=1);
  heredocs with odd quotes break the Bash tool — write scripts with the Write tool.
- **Still to do (owner's Tableau list):** quick table calculations (running total, % of total, difference / % change,
  rank); **⋯ → Edit report… on every dashboard tile, KPIs too**; later: level-of-detail, > 2 dimensions, a field built
  from a field; ECharts 6. Owner-side: CRON_SECRET GitHub secret (steps given 30 Oct), #150 live quote test (skipped),
  hello@ reconnect, Classic Citi rows, Zoho Mail filter, gratitude wording, JW Sahar rows.

**Session 19, morning — Fri 30 Oct:**
- **Nikita Shah** (member `zetm337p`) = same access as Sumit: `nikita` added to `hasFullAccess` in `roles.ts` (+ the
  "Admin, Ashish, Shikha, Sumit and Nikita" texts). `04b336f`. She is *not* a trainer / reminder / WhatsApp recipient.
- **Reports — Save / Discard** (`46fed8e`, owner: "whenever I apply a filter … a save option … if on a view, save the
  view"): once period / compare / Show by / filters differ from what's saved, the toolbar shows Unsaved changes ·
  Save · Discard. On a dashboard = my own saved filters (`reportPrefs.saved.<dash>`, POST `/api/analytics/prefs
  {dash, saved}` / `saved: null` = Reset; mirrored in localStorage `th.reports.saved.<dash>`; the tab opens with them).
  On a view = a "View: name ×" chip, Save view / Save as new view… / Discard. Views now live in `DashboardView`
  (one prefs fetch per tab). Tests: `tests/prefs-route.test.ts`; the fake db handles dotted `$set` / `$unset`.
- **Reports phase 5 (§10 #162) — all built and live** (`876e8ac`…`1e3f773`), every number checked against the raw
  `za_tables` rows (scripts in the session scratchpad — rebuild from §9 #17):
  - Quotes & team → **Follow up** (quotes `waitAge`, analysis `followup`) and **Against target** (analysis `vsTarget`:
    each person's revenue and share of the team goal × months so far, part months by days — see the afternoon block;
    the per-person targets first built here were replaced the same day).
  - Money → **Coming in** (invoices `dueBand` / `dueWeek`, measures `due30` / `due90`) and **Purchase prices**
    (analysis `priceAlerts`, Admin: latest bill vs bill before, ≥ 5 %, ≤ 3×, catalogue goods only).
  - Customers → **Call them** (analyses `dueMonths` + `renewals`: certificates = last training invoice + 2 years —
    Zoho's "Training Date" is on 20 invoices only; training lines = group Training Services or an un-catalogued line
    named training / course / BLS; pads every 2 years, batteries every 4) and **Customer value** (analysis
    `customerValue`, variant `bands`).
  - Products & stock → **Stock health** (stock `idle`, `orderBand`, `orderIn`, `sold365`; `deadValue`, `turns`;
    `LEAD_DAYS` = 30; below-zero items left out of order-by) and **Lead sources** (`newRevenue`, `perNewCustomer`).
  - Trainings → **Against target** (`Tile.target`: fixed monthly line, 10 trainings / 300 people, Month only).
  - An empty tile now shows its analysis's own note instead of "Nothing here…".
- **Checked 30 Oct:** database 4.6–8.4 MB/s; both crons ran (9:17, 9:34); 38 tests pass.
- **Next (superseded — see the afternoon block):** the Next.js upgrade is done; phase 6 became the Tableau-style builder.

**Update — Fri 30 Oct morning (older than session 19 above):**
- **After the session-18 docs (`2d6e2f2`), a cloud session built §10 #150 and pushed it** (live): `8924740` tests use
  the fake db however `lib/db` is imported; `3f39f9e` #151 (Type + Sector + last name to Zoho, `CUSTOMER_FIELDS`);
  `3d37345` one-screen new customer (Business / Individual, GSTIN → state + PAN + GST treatment, `src/lib/gstin.ts`,
  "More" for salutation / work phone / street / PIN; tax-exempt not offered — Zoho needs an exemption id); `6be4365`
  after Save → Download PDF (`GET ?pdf=`) and an email step (`GET ?email=` = Zoho's template; To / Cc / Subject /
  message; Zoho's PDF attached; + 10 files ≤ 4 MB; Send = multipart → Zoho `POST /estimates/{id}/email`, marks it
  Sent; production only); `2f3b049` keyboard-first items + the last sales person remembered (`th.quotes.salesperson`).
  The quote already opened straight after "Create customer" (step 3).
- **Checked 30 Oct 9:15 IST (all read-only):** local = GitHub = live `2f3b049`; `npm test` 32 / 32; database 6.9 MB/s;
  Sync log ok (Admin full sync 9:13 IST today; quick syncs hourly yesterday); the daily Vercel cron ran 27–29 Oct at
  9:17 (reminders) and 9:34 IST — **today's hadn't shown yet at 9:14, check it after 9:35**; **Quotations connection
  reconnected by Admin 29 Oct 16:50 → `newCustomers: true`**; master certificate sheet ok; `quotationsSent` still only
  the deleted 28 Oct test (no real quote from the page yet); stored dashboards: `my-admin` and the owner's edited
  Defibtech tab ("AEDs, PADs, BATTERIES"), both canvas shape.
- **Next, in order:**
  1. **#150 first live test (owner):** make a quote for a test customer → Save and email… → send to
     sshah@thinkhealth.in with one small attachment. Then check in Zoho (and read-only here): the quote is **Sent**,
     the email arrived with Zoho's PDF + the attachment, Send to CRM / Reminder Frequency / Reminder Date / Product
     Type / Deal Name / sales person landed, GST + total match the popup. Also try "+ New customer" with a GSTIN (Type,
     Sector, PAN, GST treatment should land in Zoho). Fix what fails — nothing else in #150 is left.
  2. **Reports phase 5** (§10 #162 — new business reports): restate with defaults, wait for "yeah".
  3. Phase 6 (#163), leftovers (#164), the canvas-gaps question (#164).
  4. Owner-side list below (item 12) is unchanged except Quotations (done).

Read this end to end before touching code. It records:
- what the owner asked for (every prompt, all eighteen sessions — §5);
- the business rules that came out of it, and how the code works **now**;
- what was verified, and what is still open.

**§11 "Changing things without breaking the live site" — read it before the first edit.**

Plans:
- `ANALYTICS-PLAN.md` — Reports. **§11 = the advanced-reports plan** (27 report ideas, the owner's decisions, build
  order, status line at the top). **All of §11 is built and live**, the three ⚠ reports too (#25 margin, #26 freight,
  #27 stock — built in session 17 from new Zoho Analytics tables). §3 "Reports — session 15", "Reports + database —
  session 16" and **"Reports — session 18"** describe the code. Phases 5–6 (new business reports, builder wells,
  export, scheduled email) are listed in §10 #162–#163.
- `ANALYTICS-SCHEMA.md` — every Zoho Analytics table / column.
- `PROGRESS-TRACKER-PLAN.md` — the Progress tracker, built in session 14 (§3 "Progress tracker").
- `MONDAY-PLAN.md` — the older backlog; "My day" is now largely covered by the tracker's Everyone's to-do, and renewals
  are still waiting.

**Start of the next session (19) — do these first:**
1. **`git fetch` / `git status` / `git log -3` / `git log HEAD..origin/master`.** Expected: GitHub = live = `6dfab55`
   (or the docs commit right after it, if the owner said "push"). **More than one Claude session pushes to this repo**
   (a cloud session pushed `f8a9c37` mid-session 18) — always check `HEAD..origin/master` before committing or pushing.
2. **Database speed** with the §9 #18 script (`speed.cjs`): 4–8 MB/s = fine (7 MB/s on 29 Oct); ~90 KB/s = Atlas
   throttled again (§3 "Reports + database — session 16").
3. **Sync log** — all ok on 29 Oct since the move to Mumbai (`bom1`). A failed cron → Vercel's cron logs first.
4. **Quotations connection:** `GET /api/quotations` → `connected.newCustomers` was still **`false`** on 29 Oct — Admin
   must **Reconnect** (scope line ends in `ZohoBooks.contacts.CREATE`; #150 step 8 may add an email scope). The master
   certificate sheet is working again (reconnected; `GET /api/sheet?check=1` has no `error`).
5. **Has a real quotation been made from the page yet?** Read `quotationsSent` (read-only). None by end of 29 Oct (the
   one test quote was deleted in Zoho). If one exists, check it in Zoho (`get_estimate`): Send to CRM / Reminder
   Frequency / Reminder Date / Product Type / Deal Name, GST + total vs the popup, notes + terms, sales person.
6. **The owner's next task is §10 #150** (quotation flow). **It was restated as 8 numbered steps (written in #150
   "Restated 29 Oct") and is waiting for the owner's "yeah"** — don't build before it. Step 1 = #151 (live bug).
7. **Then Reports phase 5** (§10 #162 — new business reports: restate first), phase 6 (#163), leftovers (#164).
8. **Tests:** `npm test` (26, Node's own runner, no packages; `tests/register.mjs` maps `@/lib/db` and `@/lib/auth` to
   `tests/fakes`, so tests never touch live data). Run them before every push alongside §11.
9. **Pushing:** from the **Bash tool (Git Bash)**: `git push origin master` (PowerShell can't sign in). Push only when
   the owner's latest message says so; a fix made after their "push it" needs a new one. Commit messages via
   `git commit -F` / `-m`. §11 checklist every time (tsc, `next build`, `npm test`, `scan.cjs`, browser check).
   The owner is short on credits: keep replies short; when they say "push it … immediately", do build + scan + push
   in one step and report in a few lines.
10. **Gotcha (session 18):** code written through `node -e` or heredoc template strings **loses regex backslashes**
    (`\d`, `\b` became `d` or a backspace character, twice). Write snippets to a file or use the Edit tool, then grep
    the changed files for stray control characters (`grep -nP '[\x00-\x08]'`).
11. **Waiting on the owner** (ask only if relevant): which Reports filter "didn't change the reports" (#159); whether
    the canvas must keep gaps above items (#164); Tata Motors Pune AED "Training not required" (26 Oct); Diana
    Builwell W Goa / Sierragold Heights still "Mark completed or postpone".
12. **Still owner-side:** Admin Reconnects Quotations, `CRON_SECRET` GitHub secret, reconnect **hello@**, 4 Classic
    Citi test rows in the master sheet, Zoho Mail forwarding filter (#25), real gratitude wording (#29), JW Sahar's 20
    rows (#41).

**Session 18 in one paragraph (29 Oct, one long day):**
- **Checks:** clean (database 7 MB/s, Sync log ok since Mumbai, certificate sheet working again, Quotations still
  `newCustomers: false`, no real quote made).
- **Defibtech tab** (Admin only; the owner renamed their copy "AEDs, PADs, BATTERIES" on the canvas): Overview, All
  items, AEDs / Pads / Batteries, Purchases (bills), Stock (month ends); Show by Week / Month / Quarter / Year; item /
  brand / item-status filters; quote sent / accepted / declined / conversion. New datasets `purchases`, `stockLevel`,
  `quoteItems` (new Zoho Analytics table "Quote Items"); Margin gained zohoItem / brand / kind / itemStatus. **Margin
  fix:** units taken from ~₹0 stock adjustments (6 Jul 2026) are costed at the average bill price — this FY's margin
  32.6% → 28.8%.
- **Reports phase 1:** "Not filtered by …" on tiles; filter lists narrow to the other filters; empty tiles say so;
  "Your own dates…"; no Compare on All time; builder filters is / is not / contains + mixed per-unit warning; one quote
  vocabulary (Accepted / Declined / Expired / Waiting, "Conversion rate"; no answer in 90 days = Expired — #160 done);
  Zoho catalogue item / brand / kind / status on sales + stock with Item / Brand filters; one spelling per customer
  (`nameKey` — #160 done).
- **Filters shared by every tab** (`th.reports.state`); a dashboard's own starting filters = its `scope`
  (`th.reports.scope.<tab>`).
- **Dashboard editor**, in four goes the same day: pages of 4 places (`4ba293e`…`2c459c4`) → in-place rooms, 8 a page
  (`63557f0`) → **a canvas** (`f5b5059`: owner "a big box container … place my report anywhere … resize by holding its
  edge … a kpi could be 4x2 too"). Built-in tabs editable / restorable / hideable (Admin), "+ New dashboard", the
  builder's "Put it on", My dashboard on the same editor.
- **Incident:** the canvas went live while a dashboard saved on the pages-of-4 version existed → **Reports crashed for
  everyone** ("This page couldn't load"). Fixed by `f8a9c37` (cloud session, owner "push it to master"): the route
  passes every stored dashboard through `upgrade` (custom.ts). Lesson in §11 #18.
- **Tests** (`d0f652b`, `8dbad8a`): `npm test`, 26 tests, fake db/auth.
- **Phase 3:** 11 tabs → 8 (`80613e6`; old ids are `ALIASES`), "What changed" line per tab.
- **Phase 4:** chart Lines (average / lowest / highest / target / trend / forecast next 3) + green / red by rule
  (`ee74ed8`), drill-down year → quarters → months with ← Back (`210d4c5`), 12-month trend lines in number cards
  (`6dfab55`).

**Session 17 in one paragraph (28 Oct, one long day):**
- **Reports:** the three ⚠ reports are built and live — Stock now (Products tab), Freight and Gross margin (new Margin
  tab, Admin only); the Zoho Analytics refresh copies tables in turns (fits Vercel's 120 s); bigger text and charts
  in the page's font (they were drawing at 10 px); an answer cache (browser 10 min, server); Key numbers now also
  shows the tab's first two charts.
- **Speed:** Vercel functions moved from Washington (iad1) to **Mumbai (bom1)** next to Atlas and Zoho — warm calls
  650 → 78 ms. Every page uses the whole window when zoomed out.
- **AedSmartx:** "Mark email sent" for Priyanka's emails sent from Zoho Mail directly (counts +1, Undo).
- **Quotations (new page, under Overview; Admin, Ashish, Shikha, Sumit):** every Zoho customer; a popup like Zoho's
  quote form (mandatory Send to CRM + Reminder Frequency, sales person, product type from the items, deal name,
  stock + GST per item, totals worked out like Zoho, notes + terms); "Browse items" catalogue with Zoho's item
  pictures; "+ New quotation" (from scratch, or a new customer created in Zoho first). Its own Zoho connection
  (the only one that writes to Zoho Books). **Not one real quote made through it yet.**
- **Certificates:** a Reconnect path for the master sheet when Zoho drops its sign-in.
- **Overview:** bars and lines in the theme's Reports colours.

**Session 16 in one paragraph (27–28 Oct):**
- **Checks:** clean (GitHub = live `7814162`; Sync log ok; 0 open tracker requests).
- **Finished session 15's work:** training value for trainings on payment cards (#127 — 55 of 56 valued, each FY
  training checked against its Books invoice; the 4 differences are exactly the travel-expense lines); `next build` +
  browser check of the Customers / Products tabs, which found and fixed three bugs (a comparison by segment dropped
  ₹93 L of last year's revenue; the seasonality heatmap lost 5 months to "Others"; phone axis labels overlapped).
- **Built:** **My dashboard** (each person picks their reports; restated with 5 questions → "yes go ahead"); the
  **India map** (#18, DataMeet outline, CC BY 4.0); **pages in Reports** (owner, mid-turn: "add pagination… only fetch
  data when clicked").
- **Incident:** owner's screenshot "its not loading… too much load" → the free Atlas cluster was over its weekly
  transfer limit (every open tab re-downloaded the whole change log every 15 s). Fixed: fingerprint cache + "nothing
  new" pulls, Reports copy read once per refresh and stored gzipped (6.2 MB → 0.55 MB), board only when a report needs
  it, and a failed DB connect no longer breaks a server for good. Throttle gone by the next morning.
- **Pushes:** 3 (`7814162..857114d` = six commits, then `efb56d0` + `bbb061e`, then `207d0d5`). Owner's words: "yes go
  ahead", "go through the plan and continue with the next step", "commit all 6" (= push them), "push it to github" ×2,
  "update the handoff prepare for next session".

**Session 15 in one paragraph (27 Oct):**
- **Morning checks:** all clean (git = GitHub = live `b81bab6`; 1 tracker request, resolved; Sync log 5 ok + 2 not due;
  Reports copy refreshed 08:45, 0 saved reports).
- **Research + proposal:** 27 report ideas mapped to our data (✅ / ⚠ / ❌), questions with defaults → **"yessir"** = all
  defaults (ANALYTICS-PLAN §11). Data facts found: sector / customer type blank on ~1% of revenue; Oct 2026 so far
  ₹59.27 L before tax / ₹63.46 L incl.; this FY ₹50 L (before tax) reached in 4 of 7 months.
- **Built and pushed (`0af501b` + docs `7814162`, live):** (a) ₹50 L goal meter; (b) calmer Reports layout; (c) 7 more
  KPIs; (d) compare (last year default / period before / two groups / none), is / is not / contains / value-range
  filters, saved views, "Change this chart", what-if; (e) Growth, Team & pipeline, Collections tabs (10 reports).
- **After the push:** the meter now follows the theme + 6 new experimental themes (`d456670`, local only); second batch
  of reports (Customers, Products, training economics — uncommitted, see step 1).
- **Pushes:** 1 (two commits). Owner's words this session: "yessir", "next" ×4, "push it to github", screenshot "the
  color should change with the themeeee, also add more experimental themes i like them", "continue", "write a handoff".

**Session 14 in one paragraph (26 Oct):**
- **Morning checks:** Tata reminder sent, then marked not required; Diana / Sierragold still open; Reports copy from
  23 Oct, 0 saved reports.
- **Plan:** the owner pasted a spec for a "progress-tracker" page (team activity / dependencies / "Unblock Me") →
  `PROGRESS-TRACKER-PLAN.md` (spec traced S1–S26, assumptions A1–A38, open decisions D1–D16). It moved under Reports;
  defaults accepted ("build it come on").
- **Built, then changed by the owner the same day:**
  - requests (4 categories, ping after 4 h, red after 24 h, resolve / withdraw / reopen, threads), the
    who-waits-on-whom matrix, header counts, team status cards, notices, "Ask a teammate" on every card header;
  - **Everyone's to-do** (per person, read from the boards);
  - check-ins **removed** ("don't need") and **Work done** added instead (auto record from the change log);
  - an **(i)** explainer and a sidebar icon (aligned twice: indented looked wrong → in line with the other items);
  - **tagging**: @mentions + "waiting on you" give a **red count until you reply or resolve**;
  - the "Progress tracker →" link removed from the Reports tabs.
- **Pushes:** 6 (`b63aebb` session 13 handoff, `09c4495` tracker, `f899c00`, `7448dfe`, `909f3d0` tagging, `b81bab6`).

**Session 13 in one paragraph (21–22 Oct):** morning checks — WhatsApp had started on its own (5 sent 20 Oct 16:01, 4 on
21 Oct 07:59), all 21 Oct reminders sent and recorded. Then, all pushed and live: **fixed** the "Ready for training" popup
(had no contact-number row → could never schedule); **scheduling only in a popup** (Schedule / Postpone / Change date /
To be decided) with a **"No. of People" check** (tick or correct; the checked number wins everywhere — `peopleOf`);
**themes** (Change theme: 9 light + 7 dark gradients, then Appearance removed and 2 **experimental full themes** — Plum,
Smoky coastal — that recolour cards and text); **Training box** concerned person / email / number on their own lines;
**step tracker** on every board's card; **calendar "+"** on empty days (Overview popup via portal); **Zoho Analytics
connected** (Admin popup, read-only; 475 items read) and **ANALYTICS-PLAN.md / ANALYTICS-SCHEMA.md** written; **Reports
Phase 1** — semantic layer + query engine + Sales / Trainings / Quotes dashboards + builder + saved reports, data from
the Zoho Analytics copy of all of Books (checked: Oct 2026 = 49 invoices, ₹59.04L incl. tax in both); polish after owner
feedback: same-days comparison, Others as a note, Nikita Shah merged, Edit / Delete on every saved report, colours per
chart → per theme (Plain / Black = mint bars), Table → Chart fix, bigger text, builder via portal. 22 pushes in all
(`8eaea44` … `b88fb24`). Wrote the owner's Zoho Sprints status for 22 Oct.

**Session 12 in one paragraph (20 Oct):** morning checks — all 3 first reminder emails went at 08:18 IST (the owner's
page load started a sync), filed in /Sent/Training Reminders; two were a day late (no sync after the 19 Oct push, no
`CRON_SECRET`), Diana's 2-day email skipped by the catch-up rule; Diana's quote is a real new one (30 Jun), not a
leftover. **Overview:** the meter ticks got a "today" label + hover/tap note, and a **revenue forecast** (month end =
invoiced + booked PIs / quotes ≤ 15 days old; later months = last year × this FY's growth, ~+3 %; FY ~₹17.6L vs ₹17.1L)
with a Trainings | Revenue switch on the trend card (`fd2e449`). **WhatsApp through Anantya** — found their API (dashboard
Integrations → API Key / API Docs; Swagger at apiv1.anantya.ai), built the Admin popup (Calendar → WhatsApp: key, numbers,
template pickers, "Text to create" + phone preview, test send), per-person sending on the email days, Sync log + cron log
lines; templates went v1 → v2 (readable layout) → v3 (+ contact number) → **v4 (+ type of training, 11 values, picked)**.
**Concerned person's contact number** per training (required to schedule and to complete; order location → name →
email → number), and the **type of training** in the reminder email. Pushed `98381ce`. Wrote the owner's Zoho Sprints
status + suggestions and a dashboard description. **Open:** WhatsApp hasn't sent on the live site yet (#2 above).

**Session 11 in one paragraph (19 Oct):** checked live state (all pushed, both addresses on `3f82378`; 0 failed syncs /
mail errors since 17 Oct; Sat 17 Oct afternoon syncs missing — nobody online + no `CRON_SECRET`; only one training
scheduled since 15 Oct: FLAME Performa-25-1110, whose old-style alias "Arwa Hyderabadwala" would have printed as the
location — **Shikha fixed it the same day** to "Flame University, Pune", Arwa as concerned person). Found **every
training invoice this FY already has a board completion** (21 = 21), so nothing to back-fill → owner chose **team year
counts from Oct** (60 trainings / 1,500 people this FY). Folded AedSmartx **Item description** while Contacted.
Rebuilt the **Calendar**: own calendar per member (server-filtered; Admin/Shikha/Sumit/Ashish see all), a **colour per
person** (external trainers grey, one "External trainers" legend entry), click a legend name = that person's calendar,
training chips with training + trainers, a **training card** in the calendar (at a glance, notes, money, docs,
certificate stage, late / clash warnings, the board's actions + change log), **+ New** (Training with a deal picker and
the Ready-for-training rows, AED training, Meeting / Event with Who incl. Everyone), page fits 1728×958; **bottom-right
reminder popups** (today + tomorrow, picked people only, 30 s, ×, once a day per member on the server, click opens the
card on its board, the next waits until it closes); **"Training completed" shows only once quote+PI merged, location and
email set**; board opens a card from `?open=`. Pushed `72486bb`, `3af5c58`. Then built the **training reminder emails**
(learn@ → trainers, 5/3/1 days, postponement email, filed in Shikha's "Training Reminders") — **not pushed**.

**Session 10 in one paragraph (15–17 Oct):** certificates printed the date / number / location in a dark teal
(`#0E3F51`, hard-coded in our layout — the templates' own colours never reach the print) that printers turned light
blue → **pure black** in the dashboard (`5d167c2`) and the certificate-generator app (`17853af`, pushed together with its
unpushed TypeScript rebuild `44795c9`). Audited every alias entry and found the root cause of the wrong locations: the
"alias for certificates" was **one per customer name, latest wins on every card** (Chalet's four hotels shared one), plus
two lists that drift (aliases vs. certificate alias) and no input checks. The owner redefined the model → built
**certificate location name + concerned email per training** (required to schedule, server-enforced, locked once
certificates are made; older trainings keep what they printed — no data rewrite), **alias = anything they're called** and
**concerned person's name = only a person**, both optional, editable from the Customer section on every board, with
duplicate / typo / "looks like a hotel" checks (`a25a72f`). Removed Shreya's 6 dummy gmail entries (archived first).
Fixed the **Overview maths** (revenue −59 % was part month vs. whole month → −3 % like for like; "Behind by 0.6"
trainings; a 16-day "next 15 days"; past-dated trainings counted as scheduled; Priyanka's trend from April) and added a
ticker **"Mark completed"** reminder (`f642de7`). Wrote the owner-view feature review → `MONDAY-PLAN.md` (`3f82378`).
work.thinkhealth.in went live. First real runs seen: Shreya's first **two-day batch** (Synopsys, 22 certificates,
15 Oct 12:26) and the first real **gratitude reply ★** (12:04).

**Session 9 in one paragraph (14 Oct):** did the three approved items — deleted the **8 false "no longer in Zoho Books"
notices plus a 9th** written that morning by a never-reloaded tab (direct Mongo delete, guarded by id + kind; not refused),
live gratitude greeting **"Dear {person},"**, Priyanka's targets **5 AED trainings a month / 60 a year, her year counted from
1 Sept** (35 this FY); the **server now rejects false Zoho notices** (both cards still in its Zoho copy) — pushed `40cb462`.
Then: **work.thinkhealth.in** set up in Vercel, waiting on Cloudflare DNS (step 4); **Fulfillment Generate popup** — BLS
trainings default to the Basic Life Support design (others CPR/AED/First Aid), the suggested design **glows gold**, the strip
shows the **training name**, Admin **Replace designs**; **AedSmartx** — Priyanka **picks the email template**, and **replies to
her emails (hello@) star the card** with Shreya's reply popup (hourly check, `src/lib/aedReplies.ts`); the owner's **new
certificate templates** printed blank (colour profile in a separate PDF object) → `certBackground.ts` fixed, old designs
backed up, new ones uploaded as Admin and checked through the live code — pushed `9459193`. Live data untouched by tests
(every check used blocked writes, mocks, or a fake reply injected in the browser only).

**Session 8 in one paragraph (13–14 Oct):** found why deletions in Zoho didn't show (only the 9 am / 2 pm full checks see
them) → **Sync now runs the full check**; found and fixed **false "no longer in Zoho Books" notices** written by tabs waking
from sleep (8 entries still in the log, #44); **certificates per training day** (multi-day trainings: names per day, each row
and certificate carries its day — replaces "last day" rule); **alias + concerned email mandatory** to schedule, plus an
optional **concerned person's name**; Fulfillment: **"Have a list? Click here to Generate Certificates"** from Training
Completed (no gratitude email) and a **cleaner board + card** (state pills, 4-step tracker); **Overview, Calendar and ticker now
come from the boards** (targets 10/120 trainings and **300/3000 people**, coming up in 15 days, Priyanka's own AED Overview,
stale follow-up items gone). Four pushes (`01f028c`, `4745553`, `ca83971`, `3e57bb2`), all live.

**Session 7 in one paragraph (12–13 Oct):** connected the master sheet (taught "SN" as the serial column; **SN and
certificate no. count separately** — the sheet's certificate numbers run 7 behind SN); the first PDFs printed the A4
Photoedit template squashed into one slot → the dashboard now takes the certificate picture out of the template like the
owner's certificate generator (`certBackground.ts`) and prints exactly like it; polished the **Generate** popup, the
**Fulfillment card**, the **Ready for training** / **Certificate details** popups and the **Review & merge** view (scales with
the number of cards open); added **Mark as Completed** (Fulfillment, done before the dashboard → Sent to Logistics) and
**Completed on invoice date** (Training board, invoices up to 31 Jul 2026: training completed on the invoice date, then PI →
Invoice → Payment received merged in one step); column colours **#FFAC00** (Training scheduled) / **#26B0D2** (Training
completed); fixed the flower loader and a blank Review & merge after PI → Invoice. Five pushes, all live. A direct Mongo
cleanup of Shreya's test entries was **refused by the safety classifier** — the owner used Clear logs instead.

**Session 6 in one paragraph (10 Oct):** rebuilt Shreya's **Fulfillment board** around a **gratitude email** and
**certificates**: Training Completed → **Gratitude Email Sent** → Certificates Generated (**In process / On hold**) → Sent to
Logistics. The email goes from **learn@thinkhealth.in** (an alias of Shikha's mailbox) via Zoho Mail and is filed in her
**"Gratitude Emails Sent"** folder; a Zoho Mail filter (owner sets it) forwards replies to **digital@**; the hourly sync finds
replies and puts a **★ on the card**. **Generate Certificate**: paste names → pick one of two designs → preview of the rows as
they'll sit in the **master Zoho Sheet** → Generate appends them (serial continues) and makes the PDF **in the browser** (code
copied from the owner's certificate-generator app) with a slow **flower loader** → Download moves the card on. Pushed
(`2156f46`). Then the owner found **Clear logs → Everything** had been used by mistake **twice** — both **restored from the
archive** (§5 #145–#146) — and asked for a **"type Confirm"** lock on clearing everything (built, tested, see step 1).

**Session 5 in one paragraph:** gave Priyanka's AedSmartx board a **Contacted** column (In process → call log, contacts by
customer name, email check) and **onboarding emails sent from Zoho Mail** (hello@thinkhealth.in — first contact, then two
reminders as replies in the same thread; templates in MongoDB; Admin connected the mailbox, the owner received a test);
fixed **Clear logs** to work on every board; made **contact numbers / emails customer-wide** (like aliases); **locked the
customer name** (it's their Zoho identity); team changes now show within **15 s**; **Training not required is purple**. All
pushed and live (last commit `1738416`).

**Session 4 in one paragraph:** checked the Zoho sync (data matched Zoho exactly; GitHub's hourly job never ran — no
`CRON_SECRET`) and added a **Sync log**; built the **Logistics** board for Arti; added **per-person permissions** enforced on the
server; made **undo run forward on every board** (with a confirm popup); made **aliases apply to every card under the customer's
name** (`b146419`).

---

## 1. Where things stand

> **History (as of session 18).** For where things stand now, read the top block. Live: work.thinkhealth.in, training.thinkhealth.in
> and training-dashboard-xfwl.vercel.app (Vercel project `-xfwl`, the only one that matters).

- **The app is LIVE: https://training-dashboard-xfwl.vercel.app** (Vercel, since 5 Oct 2026). Vercel redeploys
  **every push to `master`** — so a push is a production release for the whole team. Only push when the owner asks.
- **GitHub:** `thinkhealthcareandsafety/trainingDashboard` (**public** repo), branch `master`, last pushed commit **`6dfab55`**
  (29 Oct afternoon — live on both addresses). Nothing else local except the session 18 docs commit.
  Session 18 (oldest first; full list `git log --reverse 0eb65d4..6dfab55`):
  - `b3b60a1`…`216c3bd` — **Defibtech tab** (prices, Show by, Purchases, Stock, All items, item filters, quote KPIs);
  - `77a1d5b`…`9f46106` — Reports phase 1 (not-filtered notes, narrowing filter lists, own dates, quote vocabulary,
    Zoho item / brand, `nameKey`);
  - `f363415` — one set of filters for every tab;
  - `4ba293e`…`2c459c4` — team dashboards on the server, editor (pages of 4 places), "Put it on", My dashboard on it;
  - `63557f0` — edit in place, rooms; `f5b5059` — **the canvas**; `f8a9c37` — old saved dashboards read as the canvas
    (fixed the live crash);
  - `d0f652b`, `8dbad8a` — `npm test`;
  - `80613e6` — 11 tabs → 8; `ee74ed8` — chart lines; `210d4c5` — drill-down; `6dfab55` — trend lines in numbers.
  Session 16 (oldest first, one commit per step — owner's rule):
  - `d456670` — goal meter follows the theme + 6 experimental themes (from session 15);
  - `2a94484` — Customers + Products tabs, Trainings → Training economics (+ the 3 browser-check fixes);
  - `7b2ff08` — training value for trainings on payment cards (#127);
  - `bb387fa` — **My dashboard**;
  - `25a5e6b` — **India map** (#18);
  - `857114d` — database: download team data only when it changed (fingerprint cache, "same" pulls);
  - `efb56d0` — Reports: gzipped copy, board only when needed, readable errors;
  - `bbb061e` — **Reports pages** (only the open page is fetched);
  - `207d0d5` — database: retry a failed connection instead of keeping it.
  Session 15: `0af501b` — Reports (goal meter, layout, KPIs, compare / filters / views, Growth / Team / Collections) ·
  `7814162` — docs (ANALYTICS-PLAN §11 + session 14 handoff).
  Session 14 (oldest first):
  - `b63aebb` — session 13 handoff + analytics plan status;
  - `09c4495` — **Progress tracker** (one self-contained commit);
  - `f899c00` / `7448dfe` — sidebar item alignment;
  - `909f3d0` — tagging (red count until reply / resolve);
  - `b81bab6` — remove the "Progress tracker →" link from the Reports tabs.

  Session 13 (22 pushes, oldest first): `c1aa959` schedule popup + people check + themes v1 · `e94d50c` handoff ·
  `bfed393` light / dark themes · `8eaea44` Training box lines · `0afbfe2` step tracker · `66230d3` experimental themes,
  Appearance removed · `89a7655` calendar "+" · `c58fd75` Zoho Analytics connection + plans · `5b623b7` Reports Phase 1 ·
  `a9e2716` / `98b44c5` period picker (owner's `pl-5`, own arrow) · `1b67e25` Edit / Delete + colours · `9c64aaa` theme
  colours, mint, Table → Chart fix · `1bd3873` mint on Plain / Black · `b88fb24` bigger text, builder portal.
  Session 12: `fd2e449`, `98381ce`. Session 11: `72486bb` (calendar, popups, year from Oct, Training completed gate, AedSmartx fold), `3af5c58` (external
  trainers, legend filter, deal list). Session 10: `5d167c2`, `a25a72f`, `f642de7`,
  `3f82378` (+ certificate-generator repo `44795c9`, `17853af`). Session 9: `40cb462`, `9459193`. Session 8 commits: `01f028c`,
  `4745553`, `ca83971`, `3e57bb2`. Session 7: `cb906d4`, `7025bbe`, `3a5b002`, `85f13c2`, `633f1ec`.
- **Zoho Mail is connected** for **hello@thinkhealth.in** (Admin did it on 8 Oct through the dashboard's *Connect it* popup;
  token in Mongo kv `zoho_mail:hello@thinkhealth.in`). The owner received a **[TEST]** first-contact email. Threaded reminders
  (reply API) are **not yet confirmed** in real use — see §10 #20.
- **learn@thinkhealth.in** (gratitude emails) connected 10 Oct, **master Zoho Sheet** connected 12 Oct (as digital@; worksheet
  Sheet1, ~2135 rows, columns DATE · TRAINING LOCATION · SN · CERTIFICATE No · COURSE · NAME), **designs** `bls` / `fa`
  uploaded 12 Oct (kv `zoho_mail:learn@thinkhealth.in`, `zoho_sheet:master`, Mongo `certDesigns`). Check existence only —
  project `_id/connectedAt/connectedBy`, never the token fields.
- **Clear logs accidents (10 Oct):** "Everything" was cleared by mistake on **3 Oct 11:31 IST** and **10 Oct 12:14 IST** (both
  as Admin + PIN). Both were **restored from `cardEventsArchive`** in session 6 (§5 #145–#146); live `cardEvents` had **210**
  entries afterwards. The archive rows carry `restoredAt` (or `restoreSkipped` for ones the team had redone).
- **After every release** the team must press **Ctrl + Shift + R** once: the app is a single-page app, so an open tab keeps the
  old code until a full reload (this is why "confetti works for me but not for others" happened).
- **Zoho sync** was broken from Mon 5 Oct 3 pm to Tue 9:19 am (automatic syncs depended on page visits + one daily cron, and
  failures were silent). Fixed in session 3 (§3 "Zoho copy + sync"); verified the live site synced on its own at 10:00:17.
  On 7 Oct the Mongo copy matched live Zoho record by record (0 differences). Since 7 Oct ~10 am every sync is in the
  **Sync log** (sidebar). Syncs currently happen only while someone has the site open (+ Vercel's daily 9 am cron) — the
  GitHub hourly job skips until the `CRON_SECRET` repo secret is added (§10 #11).
- **Database:** MongoDB Atlas cluster **Cluster0** (the cluster in `MONGODB_URI`), database `thinkhealth_dashboard`
  (**free M0 tier**: ~13 MB of data, but only **10 GB of data out per rolling 7 days** — over that, Atlas slows it to
  ~90 KB/s; it happened on 27 Oct, see §3 "Reports + database — session 16"). It is **not** the "Directory" cluster the owner sees in their own Atlas project — Cluster0 sits
  in another project/account; a colleague added `0.0.0.0/0` to its IP access list for Vercel.
- **Stack:** Next.js **16.3** (Turbopack) + React 19 + Tailwind v4 + MongoDB + Zoho Books (India DC).
  `AGENTS.md`: this Next.js differs from training data — read `node_modules/next/dist/docs/` before Next-specific code.
- **People using it (real, live data):** Shikha Dixit, Ashish Dalal, Sumit A Shah (all boards), **Priyanka** (AedSmartx
  trainer), **Arti Sirohi** (Logistics — AED deliveries and certificate shipping; she already moved Paccar to *Received by
  Client* and Heritage Village Goa to *Shipments* on 7 Oct), **Shreya** (certificates — Fulfillment board), and **Admin** (the
  owner). Their changes live in MongoDB `cardEvents` — **never write test data to the shared database** (see §9).
- **Four boards** on `/follow-up`, picked with the **Board** switch (Training · AedSmartx · Fulfillment · Logistics): the
  **Training follow-ups** board (9 columns), the **AedSmartx Training** board (5, Contacted added in session 5), the
  **Fulfillment** board (4 since session 6: Training Completed · Gratitude Email Sent · Certificates Generated · Sent to
  Logistics) and the **Logistics** board (6, session 4). Plus the Dashboard (`/`) and Calendar pages.
- **How the boards chain together:** Training board (deal: lead → quote → PI → training scheduled → **training completed** →
  invoice → payment) ⇒ every completed training appears on **Fulfillment** (certificates) ⇒ cards Shreya marks **Sent to
  Logistics** appear on **Logistics** (Arti: merge with the fully paid payment → pack → ship → received). AED invoices (Zoho)
  ⇒ **AedSmartx** (Priyanka: delivered → contacted → AED training) and Logistics' *AED Delivered Status* column. Every board
  is Zoho data + the shared change log; nothing is written back to Zoho Books.
- **Permissions (owner's list, 7 Oct — `src/lib/roles.ts`, enforced by the boards AND by `/api/store`):**
  Priyanka → AedSmartx only, everything except marking delivered · Arti → Logistics only, everything there · Shreya →
  Fulfillment only, everything there · Ashish, Shikha, Sumit → all four boards, every action · Admin → everything, and the
  only one who can clear logs · anyone else → Training. The server refuses a new change outside your board/actions.
- **Reverting:** your own changes only (Admin: anyone's); Revert / Undo / Unmerge / Restore / Unhide / Undo delivered show only
  on your own. **Undo runs forward on every board** (`src/lib/cascade.ts`): reverting a step also reverts the later steps of
  that flow — following merges (e.g. reverting *Training scheduled* also reverts *Training completed* and the invoice / payment
  merges after it), even when someone else made them; a popup (`RevertConfirm.tsx`, from the store's `pendingRevert`) lists
  them first. Notes and edits are never rolled back; other boards' steps aren't either (they stop applying, and return if the
  step is redone). The server allows a revert of others' entries only as part of such a cascade of your own.

---

## 2. Running, deploying, secrets

```bash
npm install
npm run dev                          # http://localhost:3000 (also http://192.168.1.69:3000 on the office LAN)
npx tsc --noEmit -p tsconfig.json    # typecheck — there is no test suite
npx next build                       # production build (passes)
```

- The owner often says "run it" / "run it locally" → start `npm run dev` in the background and give both links.
  Background commands are killed after ~10 min, but the Next server usually keeps running (check with curl before restarting;
  a second `next dev` refuses to start while one is running).
- **Secrets live only in `.env.local`** (gitignored) and in Vercel's Environment Variables:
  `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_ORG_ID`, `ZOHO_API_BASE`, `ZOHO_ACCOUNTS_URL`,
  `MONGODB_URI`, `MONGODB_DB`, `ADMIN_PIN`, `CLEAR_LOGS_PIN`; Vercel also has `ZOHO_DAILY_LIMIT` (2500) and `CRON_SECRET`.
  Optional: `SESSION_SECRET` (changing it signs everyone out); `ZOHO_MAIL_API` (default `https://mail.zoho.in`),
  `ZOHO_MAIL_CLIENT_ID` / `ZOHO_MAIL_CLIENT_SECRET` (fallbacks for the Connect popup — not set; the popup's values are stored in
  Mongo kv instead). Documented in `.env.example` (no values).
  **Zoho Mail credentials are NOT env vars:** each mailbox's client id/secret + refresh token live in Mongo kv
  `zoho_mail:<address>` (written by `POST /api/mail/connect`, Admin only; never returned to the browser). Never print them.
  Same for the **master Zoho Sheet** (session 6): kv `zoho_sheet:master` (resource id, worksheet, client id/secret, refresh
  token; written by `POST /api/sheet`, Admin only). Optional env `ZOHO_SHEET_API` (default `https://sheet.zoho.in`).
  The **certificate designs** (PDFs with the trainer's signature and company seal) live only in Mongo `certDesigns` — never
  commit them (both this repo and the certificate-generator repo are public).
  Every Zoho connection is made the same way: **api-console.zoho.in → Self Client → Generate Code**, signed in as the account
  whose data is used, with the scope the popup shows; the code + that Self Client's Client ID/Secret go into the popup (each
  Zoho account has its own Self Client). The auto-mode safety classifier **refuses** scripts that read stored Zoho tokens
  from Mongo to call Zoho directly ("credential exploration") — don't try; go through the app's routes.
  **Never print, copy or commit secret or PIN values** — a push was once blocked because a PIN had been written into
  this file; scan diffs for PIN digits before every push.
- Git identity is repo-local (`thinkhealthcareandsafety` / `sshah@thinkhealth.in`). Follow the session's commit-attribution reminder.
- **Deploy** = push to `master` (Vercel builds automatically). `vercel.json` crons: `30 3 * * 1-6` (9:00 IST Mon–Sat)
  → `/api/cron/sync`, and (session 11, **not pushed yet**) `0 3 * * *` (~8:30 IST every day, Sundays too) →
  `/api/cron/reminders` (training reminder emails). Vercel Hobby allows daily crons only — they fire anywhere within that
  hour; both need the Vercel env `CRON_SECRET` (set). Check after the push that Vercel accepted two crons.
- **Hourly scheduler** = GitHub Actions `.github/workflows/zoho-sync.yml` (`32,50 3-13 * * 1-6` UTC) → `/api/cron/sync`. Needs the
  repo secret **`CRON_SECRET`** (same value as Vercel's); without it the workflow just logs a warning. A failed sync answers 502,
  so the run fails and GitHub emails the repo owner. The workflow calls `/api/cron/sync?source=github` so the Sync log labels
  it. **Checked 7 Oct: the secret is missing** (both runs on 6 Oct skipped; the public API shows runs + annotations:
  `api.github.com/repos/thinkhealthcareandsafety/trainingDashboard/actions/runs`). The owner was told where to add it.
- **To make the hourly checks reliable** (Books sync + gratitude replies), the owner must add the GitHub secret — steps given on
  10 Oct: Vercel → project → Settings → Environment Variables → copy `CRON_SECRET`; GitHub repo → **Settings** tab → Secrets
  and variables → Actions → **New repository secret** `CRON_SECRET`; then Actions → *Zoho sync* → **Run workflow** (green = ok).
- Dependency added in session 13: **`echarts@5.6.0`** (exact; Apache-2.0) — Reports charts only, loaded with dynamic
  `import("echarts/core")` + the Bar / Line / Pie charts, Grid / Tooltip / Legend, Canvas renderer (`Chart.tsx`
  `loadEcharts`), so no other page ships it.
- Dependencies added in session 6: `pdf-lib@1.17.1`, `@pdf-lib/fontkit@1.1.1` (certificates, used in the browser only).
  Fonts in `public/certificate-fonts/` (Great Vibes, Montserrat Bold Italic, Open Sans Bold Italic — SIL OFL, licence files there).
- Dependencies added in session 3: `canvas-confetti` (+ `@types/canvas-confetti`). `npm audit` flags **Next.js 16.3 (critical)**
  and `source-map-js` (high) — pre-existing, not fixed (upgrading Next is a separate, careful job).
- No Python on this machine; use Node for scripts. When editing with scripts, beware `\b` inside JS template strings
  (becomes a backspace) — the Edit tool is safer for exact replacements.

---

## 3. How the code works now

### Data flow
```
Zoho Books ──(src/lib/zoho.ts: client, fetchers, mappers)──► src/lib/zohoSync.ts ──► MongoDB copy
                                                                 │  zohoDocs, zohoCustomers, zohoPayments, kv
browser ──(cookie)──► /api/pipeline · /api/aed · /api/trainings · /api/zoho/meta ──(read the copy, no Zoho calls)
browser ◄──► /api/store (team data: cardEvents, members, …; 15 s pull + on tab focus, diff push; server stamps who did what)
browser ──► /api/mail/aed ──(src/lib/zohoMail.ts, templates src/lib/mailTemplates.ts)──► Zoho Mail API (mail.zoho.in)
                 └─ records the sent email as an `aed_email` event in cardEvents (server only)
browser ──► /api/mail/fulfil (gratitude email, from learn@) ──► Zoho Mail; files it in "Gratitude Emails Sent"; `fulfil_email`
hourly sync (zohoSync.runSync) ──► gratitudeReplies.ts reads learn@'s Inbox ──► `fulfil_reply` events (★ on the card)
browser ──► /api/certificates (preview / append) ──(src/lib/zohoSheet.ts)──► Zoho Sheet API (sheet.zoho.in) ──► `fulfil_certs`
browser ◄── /api/certificates/designs (PDF from Mongo) → src/lib/certPdf.ts makes the certificates PDF in the browser
```
The Fulfillment routes rebuild the card on the server (`src/lib/fulfilServer.ts`: Zoho copy + change log → `buildBoard` →
`buildFulfillmentBoard`) instead of trusting what the browser sends.

### Fulfillment: gratitude email, replies, certificates (session 6)
Files: `src/components/followups/FulfilCerts.tsx` (all the UI: actions under the Training box, gratitude popup, reply popup,
Generate popup + flower loader, Connect sheet popup, Upload designs popup), `FulfillmentModal.tsx` (the card),
`src/lib/gratitudeReplies.ts`, `src/lib/zohoSheet.ts`, `src/lib/certificates.ts` (numbering, name parsing, the two designs),
`src/lib/certPdf.ts` (PDF), `src/lib/fulfilServer.ts`, `src/lib/zohoOAuth.ts` (shared Zoho code→token helper), routes
`src/app/api/mail/fulfil`, `src/app/api/certificates`, `src/app/api/certificates/designs`, `src/app/api/sheet`.
- **Gratitude email** — template `fulfil_gratitude` in Mongo `mailTemplates` (**placeholder wording** until the owner sends the
  real one; subject `Thank you for hosting our training - {location} ({ref})` — **keep "Thank you for hosting"**: Shikha's
  forwarding filter keys on it). Vars: `{location}` (alias for certificates, else customer name), `{customer}`, `{ref}` (PI /
  quote no.), `{course}` (training names), `{dates}`, `{people}`. From **learn@thinkhealth.in**, an alias on
  **shikhadixit@**'s mailbox → that mailbox is the connection (`zoho_mail:learn@thinkhealth.in`, `connectMailbox` finds the
  account that can send as the alias). Scope **`ZohoMail.messages.ALL,ZohoMail.accounts.READ,ZohoMail.folders.ALL`**
  (`MAIL_SCOPES`; folders.ALL so the dashboard can create/move into the folder). `GET /api/mail/fulfil?card=` preview;
  `POST {card, to}` sends **once per training** (409 if already sent) and records `fulfil_email` (value = to, subject,
  messageId); `POST {…, testTo}` = `[TEST]` copy, not recorded. The `to` in the popup wins (a concerned email changed in the
  popup is also saved with `certEvents`, and may not have reached the server yet).
- **Filing:** every email sent (tests too) is moved to the **"Gratitude Emails Sent"** folder in Shikha's mailbox
  (`fileSentMail` → `PUT /api/accounts/{id}/updatemessage {mode:"moveMessage", messageId:[…], destfolderId}`; the folder is
  found by name or **created** — `folderNamed`, ids cached in the kv doc under `folders.named`). If the move right after
  sending fails (Zoho still saving it), the hourly check moves any gratitude email still in Sent.
- **Replies (★):** owner's boss wants replies at **digital@** but digital@ must not send anything sales/training → Shikha's
  **Zoho Mail filter** (owner sets it: To contains learn@ AND Subject contains "Thank you for hosting" → Forward to digital@)
  forwards them. The dashboard never reads digital@'s mail. `checkGratitudeReplies()` runs inside every `runSync` (hourly
  9 am–7 pm Mon–Sat, Sync now too; a mail error never fails the Books sync — logged as `mailError`, replies count as
  `replies` in the Sync log). Only when some card is still waiting (email in the last 60 days, no `fulfil_certs`): reads the
  newest 200 of learn@'s Inbox + Sent + the folder (`latestMail`), matches a reply by **thread id** (sent message → threadId)
  or by **subject without Re:/Fwd:**, received after the email, not from `@thinkhealth.in`, not seen before → `fulfil_reply`
  (value = from, subject, messageId, folderId, at = when it arrived, by "Zoho Mail").
- **Star rule:** ★ while the card is in Gratitude Email Sent, has no certificates yet, and has a reply newer than the last
  `fulfil_mail_opened` (written when someone clicks **Open in Zoho Mail** in the reply popup). A newer reply brings it back;
  adding the list removes it for good. A starred card opens **on the reply** (`ReplyPopup`: the HTML in a sandboxed iframe,
  ◀ ▶ between replies, *Open in Zoho Mail* → `https://mail.zoho.in/zm/#mail/folder/inbox` (digital@'s inbox in Shreya's
  browser — not the exact email), *Close*). `GET /api/mail/fulfil?card=&reply=<event id>` reads the body from learn@'s mailbox.
- **Generate Certificate** (Gratitude Email Sent cards): names textarea (`parseNames`: one per line; strips "1." / "2)" /
  bullets; from copied rows keeps the cell with a name) → **design** radio (`DESIGNS`: `bls` "Basic Life Support (CPR & AED)"
  → course *Basic Life Support (CPR & AED Training)*, file `cpr-aed.pdf`; `fa` "CPR, AED & First Aid" → course *CPR, AED and
  First aid Training*, file `cpr-aed-first-aid.pdf`; pre-picked: First Aid trainings → `fa`) → **Preview** (`POST
  /api/certificates {preview:true}`: reads the sheet, shows its last 2 rows grey + the new rows green, in the sheet's own
  columns; font check — names the certificate fonts can't print block Generate) → **Generate** (`POST /api/certificates`:
  under a Mongo lease lock `zoho_sheet_lock` it re-reads the sheet, numbers from **max serial + 1**, appends
  `worksheet.records.add`, records `fulfil_certs` {value = count, certs = rows, design}) → browser fetches the design and
  makes the PDF (flower loader ≥1.6 s) → **Download "<location> certificates.pdf"** → card moves to Certificates Generated
  (`set_fulfillment generated`, fireworks). If rows went in but the PDF failed, the card offers **Download certificates**
  (no second append — the route refuses a second batch while `fulfil_certs` exists, unless that move was undone).
- **Certificate row:** serial · `FAT-OD/<dd-mm-yyyy>/<n>` · name · location (alias for certificates, else customer
  name) · course (from the design) · date. **SN and n are two separate counts** (session 7, owner: "keep them as they are"):
  SN = highest SN + 1, n = highest number at the end of a certificate no. + 1 (`Register.lastCertNo`, `firstFree`,
  `certRows(names, {serial, cert}, …)`) — in the real sheet n runs 7 behind SN because Shreya left blank rows between
  locations. Both are read again under the lock at Generate. **Date = the day that person was trained** (session 8, owner:
  different people are trained on each day of a multi-day training): a multi-day training shows **one names box per day**
  (`certDays` in pipeline.ts, `NamesByDay` in FulfilCerts.tsx); **every day needs names**; a name on two days is refused
  ("one person, one day", `namesOnSeveralDays`); rows go in date order (`certRows(days, …)`), SN / certificate no. run on
  across the days; one PDF; one design. The route takes `days: [{date, names}]` (dates must match the card's, else 409);
  `names` alone is still accepted for a one-day training. (Was: everyone got the LAST day.) Printed date `dd/mm/yyyy`; in the sheet the date is written in the
  style of the sheet's last row (`sheetDate`/`styleOf`).
- **Master sheet** (`zohoSheet.ts`): `POST https://sheet.zoho.in/api/v2/<resource id>` form-encoded, `method=
  worksheet.records.fetch` / `worksheet.records.add` (`header_row=1`, `json_data`), `worksheet.list` on connect. Columns are
  found **by header** (`findColumns`: certNo /cert/, serial /s.no|sr no|sl no|SN|serial/, date, location /location|conducted|venue/,
  course /course|training/, name). The date style is taken from the **last row that has a date** (the newest rows often
  leave DATE and COURSE blank). Missing Serial / Certificate No. / Name / Date column → refuses. Connected by **Admin** in
  Generate → *Connect the sheet* with a code generated **as digital@thinkhealth.in** (can edit the sheet), scope
  `ZohoSheet.dataAPI.READ,ZohoSheet.dataAPI.UPDATE`, plus the sheet link (`…/sheet/open/<id>`); first worksheet unless named.
  The popup then shows the detected columns, row count, last serial and last 2 rows — **use that to confirm it reads right**.
  `GET /api/sheet?check=1` (Fulfillment) returns the same.
- **PDF** (`certPdf.ts`) = the certificate-generator's library (D:\Projects\certificate-generator, `src/index.ts` +
  `layout.ts`) copied in: two A5 certificates per A4 page with a cut line; Great Vibes name, Montserrat location, Open Sans
  date/number; long text shrinks to fit. Fonts fetched from `/certificate-fonts`. Made in the browser — the design never
  leaves the dashboard; `GET /api/certificates/designs?id=` (Fulfillment members only) serves it, `POST` (Admin, form `id` +
  `file`, ≤8 MB, must be a PDF) uploads.
- **Templates → background (session 7, `src/lib/certBackground.ts`):** the owner's templates are the **A4 Photoedit exports**
  (`D:\Projects\certificate-generator\private\A4 CA Photoedit.pdf` / `A4 FA Photoedit.pdf`: two filled-in certificates,
  each value its own text object over one certificate picture). `backgroundFromTemplate` (copied from the generator's
  `src/background.ts`) copies the **largest image** onto one A5-landscape page — the blank certificate, CMYK untouched;
  a file that is already a background passes through. The upload route converts on save (refuses a PDF with no picture);
  `generateCertificates` converts too, so the two A4 templates uploaded on 12 Oct (stored as-is, 4.4 MB) work. The
  LAYOUT positions were measured on those backgrounds. Checked by rendering PDFs from both templates (pdf.js in headless
  Chrome, §9 #14): values sit exactly where the template had them; a long name shrinks.

### Zoho Mail (session 5) — `src/lib/zohoMail.ts`, `src/lib/mailTemplates.ts`, `src/app/api/mail/{aed,connect}`
- Separate from the Zoho Books client. A mailbox is connected once by **Admin** with the *Connect it* popup (AedSmartx →
  Contacted card → Send email): a one-time code from **api-console.zoho.in → Self Client → Generate Code** (signed in as that
  mailbox), scope `ZohoMail.messages.ALL,ZohoMail.accounts.READ` (hello@ was connected with that; the popup now asks for
  `…,ZohoMail.folders.ALL` too, needed by learn@ — hello@ doesn't need reconnecting), plus that Self Client's Client ID + Secret. `connectMailbox()`
  swaps the code for a refresh token, finds the Zoho Mail account that can send as the address (`GET /api/accounts`), and saves
  `{accountId, clientId, clientSecret, refreshToken, token}` in kv `zoho_mail:<address>`. Access tokens are refreshed and saved there.
- `sendMail(from, {to, subject, html, replyTo})`: `POST /api/accounts/{id}/messages`; with `replyTo` (a Zoho messageId) it posts
  to `/messages/{messageId}` with `action: "reply"`; **if the reply call fails it sends a new email** with the same subject
  (event `threaded: false`). The send response's `data.messageId` is stored on the event.
- Templates: Mongo **`mailTemplates`**, one doc per flow (`aed_onboarding`: from, signature, subject with `{invoice}`, 3 steps).
  Created from the defaults in `mailTemplates.ts` the first time; edit the Mongo doc to change wording (no release needed).
  `buildMail()` fills `{invoice}`, reminders get `Re:` and quote the earlier emails (newest on top, "On … wrote:").
- `GET /api/mail/aed?card=aed:<id>&to=` = preview (connected?, step, label, subject, text); `POST {card, to, step}` sends
  (refuses if `step` isn't still the next one — no double sends) and inserts the `aed_email` event; `POST {…, testTo}` sends a
  **[TEST]** copy to any address and records nothing. Only members whose boards include AedSmartx may call it.
- Built for reuse: Shreya (Fulfillment) is expected to get the same kind of emails later — add a template doc + a route.

### Zoho copy + sync (`src/lib/zohoSync.ts`)
- Zoho data is **stored in MongoDB**, not server memory: `zohoDocs` (tracked quotations / sales orders / invoices with full
  detail; flags `training` / `aed`), `zohoCustomers` (all active customers), `zohoPayments` (per paid invoice), and `kv` docs
  `zoho_state` (version, `syncedAt`, `attemptAt`, cursors), `zoho_items`, `zoho_users`, `zoho_sync_lock`, `zoho_calls:<IST date>`,
  `zoho_last_forced`. Each server instance keeps an in-memory copy and reloads it only when `zoho_state.version` changes
  → page loads cost one tiny read, **0 Zoho calls**, ~90 ms.
- **Schedule:** automatic syncs **on the hour, 9 am–7 pm IST, Monday–Saturday** (`SYNC_HOURS`; none on Sunday). A sync is due
  when a slot has passed since the last successful one (`lastSlot()` / `scheduledSyncDue()`). Three triggers, one lock:
  (1) **heartbeat** — the sidebar's `SyncPanel` calls `GET /api/zoho/sync` every 2 min (and on tab focus); when due, the sync runs
  **inside that request** (`syncIfDue()`), so it can't be cut short after the response; (2) **GitHub Actions** hourly →
  `/api/cron/sync`, for hours when nobody has the site open; (3) data routes still start one via `after()` (best effort).
  **9 am and 2 pm are full checks** (`FULL_HOURS`: every tracked document by item → catches deletions, full customer list,
  items, team; ~60 calls, ~1 min); other hours are incremental. Sync failures are logged (`[zoho sync] failed: …`).
- **Sidebar (every page):** *Sync now* (`POST /api/zoho/sync`), **Last sync** / **Next sync**, red line if the last try failed;
  the rail and the phone header have compact versions. After a sync, pages reload their Zoho data (`ZOHO_SYNCED` window event).
  The board header no longer has its own Sync now.
- **Incremental** = each kind listed **newest change first** (`sort_column=last_modified_time`), stopping at the stored cursor →
  ~1 call per kind; one detail call per changed document; recent customers (1 call); payments only for changed paid invoices.
  Typical hourly sync ≈ 4 calls; a day ≈ 50–100 calls.
- One sync at a time across instances (Mongo lease lock, 5 min). Failed sync → retry no sooner than 5 min.
  **Sync now** (`forceSync()`) any time, at most **once a minute for everyone** — since session 8 it is a **full check**
  (catches deletions, ~58 calls, ~1 min) unless a full check ran in the last 10 min (`FULL_GAP_MS`), then quick; the toast says which.
  Quick syncs never see deletions (a deleted document isn't listed as changed). Zoho token: always re-read from Mongo before
  refreshing (every refresh mints a new token; Zoho caps live tokens), and a 401 drops the token and retries once. Daily call counter; automatic syncing pauses at
  95% of `ZOHO_DAILY_LIMIT`. First-ever sync into an empty DB ≈ 290 calls (already done).
- Verified when built: all route outputs identical, record by record, to the old in-memory implementation.
- **Sync log** (session 4): every sync writes one entry to Mongo `zohoSyncLog` (TTL 90 days): start, duration, trigger
  (`heartbeat` + whose page / `scheduler` + source / `page` / `manual` + who / `first`), full or quick, Zoho calls, result
  (ok / failed / paused), error, and what changed (document numbers + customer + new/updated/removed, payment invoice numbers,
  customer names). `/api/cron/sync` also logs calls that found nothing due (`not due` / `busy`), so you can see whether a
  scheduler is calling at all. Source = `?source=github` (the workflow sends it) or Vercel's `vercel-cron` user agent.
  UI: sidebar **Sync log** (also rail + phone header icons) → `src/components/SyncLog.tsx`: one row per hour 9 am–7 pm per day
  (◀ ▶), *On time* (≤10 min) / *Late · n min* / *Missed* / *Failed*, click a sync for its changes. API `GET /api/zoho/sync-log?day=`.

### Calendar & reminders (session 11, 19 Oct) — `src/components/Calendar.tsx`, `DayReminders.tsx`
- **Whose calendar** (`roles.ts`: `seesWholeCalendar` = Admin/Shikha/Sumit/Ashish, `canSeeTraining`, `canSeeEntry`,
  `ownsTraining` / `ownsEntry`, `givesTraining` / `inEntry`): everyone sees their own — trainings they give or set the
  date of (BoardTraining `scheduledBy`, new from `fulfilServer.boardTraining`), meetings / events they made or are in;
  Priyanka sees every AedSmartx training; the four see everyone's (+ "Everyone / Only mine / <person> / External trainers"
  dropdown). **Entries are filtered on the server**: `GET /api/store` returns only `canSeeEntry` entries; `POST` stamps
  `createdBy` on new ones and drops changes / deletes of entries the member can't see (`guardEntries`). Trainings come from
  `/api/trainings` (same data every member already had) and are filtered in the browser.
- **Entries** (`CalendarEntry`): type `meeting` | `event` (the old note / important date and **priority are gone**;
  `priority` optional for old docs — there were 0 entries in the DB), date, start/end time or all day (events), `people`
  (member names) or `everyone`, `createdBy`, customer, notes. Day items order by time (all day first).
- **Colours** (`personColour`): fixed per team member (Shikha teal, Ashish blue, Sumit amber, Priyanka purple, Arti pink,
  Shreya green, Admin slate), others from a spare set; anyone not a member (external trainers) grey and one legend entry
  "External trainers". The legend lists only who is in the month on screen; **clicking a name = only their calendar**.
- **Grid**: `useFitHeight` (desktop: fills to a 16 px margin, takes back the page's bottom padding — 0 px page scroll at
  1728×958) + `useCellRoom` (as many 2-line chips as fit, then "+n more"). Chip = time · customer/location, then short
  training ("BLS Training") · trainers' first names; ✓ completed, red dot = day passed, not marked completed. Phones: dots
  + the day list. Drag moves meetings / events.
- **Training card** (`CalendarTrainingModal`, `Shell` + `ChangeLog`; AED trainings open `AedCardModal`): late banner,
  trainer-clash banner (`busyTrainers`), At a glance (when with "today / in n days", trainers in colour, training +
  people, location, concerned name + mailto, phone tel: links, sales person, **reminder emails plan** with ✓), Notes
  (`NotesPanel`), After the training (Shreya's `StatePill`), `TrainingSection` (all the board's actions), Money (invoice
  amount + `DueChip`, else "not invoiced yet"), `DocsSection`; header link **Open on the board →** (`/follow-up?open=<id>`).
  Cards come from `useBoardCards` (`followups/useBoards.ts`: `usePipeline` / `useAedInvoices` moved there from
  FollowUps.tsx + the same board build).
- **+ New** (`NewModal`, `Popup`, FormRow layout): **Training** — `DealPicker` (quotes / PIs without a date or TBD; not
  schedulable ones greyed with why) then `ScheduleRows` (CardModal: dates — several days = one training — trainers,
  location, email, name; the Ready popup uses it too) → `trainingDateEvents` (shared with CardModal.schedule) → Training
  scheduled + Undo toast; **AED training** — delivered AEDs only, date + time; **Meeting / Event** — `EntryForm` +
  `PeoplePicker` (Everyone chip). The deal list sits in the popup's flow (a floating list was clipped, owner screenshot).
- **Reminder popups** (`DayReminders.tsx`, mounted in AppShell): today + tomorrow, only for the member picked (trainers;
  AED → Priyanka; meeting / event people or everyone) — Admin gets only what they're picked for. Soonest first, one at a
  time, 30 s bar, ×; once a day per member: `GET/POST /api/reminders` (Mongo `reminderSeen`, `_id` = memberId:IST day,
  TTL 3 days). Click → `/follow-up?open=<card>` (or `/calendar?date=&entry=`); the queue pauses while any
  `[role=dialog]` is open (and after a click until the card it opened is closed). Ticker: own meetings / events today /
  tomorrow (was "high priority entries").
- **Training completed gate** (`completeBlockers` in CardModal, owner 19 Oct): the button shows only when the quote is
  merged into the PI (a PI with no quotation in Zoho passes), the location is chosen and the concerned email set;
  otherwise "To mark it completed: …". Board and calendar alike (client-side only). **20 Oct:** also needs the
  concerned person's **contact number** (`phoneOk`: 10–13 digits).
- **Concerned person's contact number** (session 12, owner 20 Oct) — per training, like the email: `CertChoice.phone`,
  `PhonePicker` (Used last time = `card.lastPhone` / Same as original = `card.phones` from Zoho / + Add new; a short Zoho
  number says why Save stays off). Popup order: location → name (optional) → email → number. **Required to schedule /
  postpone** (`certReady`) and to complete (`completeBlockers`); the server rule `missingCertFields` was **not** changed
  (location + email only), so an old tab can still schedule without it. Stored as `set_training_date.phone` (with a new
  date) or event `set_training_phone` (value, before; on the training's card / Fulfillment card like
  `set_training_email`); replayed in `pipeline.applyCert` → `CardView.concernedPhone`, customer-wide `lastPhone` in
  `customerCert`. Shown on the card's Concerned line ("no number" in amber), the calendar card's Concerned row (tel:),
  the change log.
- **Training reminder emails** (live since 19 Oct) — `src/lib/reminderPlan.ts` (pure, shared) +
  `src/lib/trainingReminders.ts` (server): from **learn@** to the trainers (`TRAINER_EMAILS`: sumit → sshah@, shikha →
  shikhadixit@, ashish → sales@, AED → hello@; external trainers skipped), **one email for all**, subject
  "Training Reminder: Sat, 25 Oct 2026 — <Customer>", body = `reminderRows` (Customer name, **Type of Training** (20 Oct:
  the PI / quote line names, several = "name (qty)", AED = "AED training"), Location / Alias, Concerned Person's name,
  Concerned Person's Email, **Concerned Person's Contact Number** (20 Oct; AED = Priyanka's last-called number), Training
  Date, Training Persons, Number of People Expected).
  **Days** (`reminderDays(firstDay, day the dates were set)`): ≥5 days ahead → 5, 3, 1 before; 4 or 3 → 3, 1; 2 → 2, 1;
  1 → 1 (owner's table). A missed run sends one email for the latest due day (catch-up), never several. **Postponed**
  (`datesInfo`: new dates replacing dates, not `mode: "change"`): "Training Postponed to <date> — <Customer>", "postponed
  from … to … We are sorry for the inconvenience", once per postponement entry, standing in for that day's reminder; only
  for postponements after `POSTPONED_SINCE` (19 Oct 10:00 UTC). Change date / TBD / completed: no email; reminders follow
  the current dates (key = `reminderKey(dates, day)`). Recorded as server-only events `training_reminder` /
  `training_postponed_mail` (trainers = recipients, subject, messageId). Filed into learn@'s **"/Sent/Training
  Reminders"** (Shikha made it — the connection can't create folders: `INVALID_OAUTHSCOPE`); a refused move is retried
  after 4 s and swept by every run (`fileReminderMail`: our subjects still in Sent). **Runs**: every `runSync` (Sync log
  `reminders` / `reminderError`; dynamic import — module cycle), `/api/cron/reminders` daily, and `after()` in `POST
  /api/store` when a `set_training_date` arrives. Mongo lease lock `training_reminders_lock`. **Only production sends**
  (`VERCEL_ENV === "production"`) — a local server never does. Admin tools: `GET /api/mail/reminders?card=&kind=` preview,
  `?folders=1` learn@'s folder names, `POST {card, kind, testTo}` a [TEST] copy (recorded nowhere), `PUT` files strays now.
- **WhatsApp reminders through Anantya** (session 12, live 20 Oct, **not yet seen sending — §10 #85**):
  - **API** (no public docs; found in their dashboard → Integrations → API Key / API Docs, Swagger
    `https://apiv1.anantya.ai/swagger/v1/swagger.json`): header `X-Api-Key`; `GET /api/Campaign/GetTemplates` →
    `{id, templateName, msgText, templateStatus, isActive}` — **lists every template twice** (deduped by id) and says
    **"Accepted"** for Meta-approved; `POST /api/Campaign/SendSingleTemplateMessage?templateId=<id>` multipart:
    ContactNo (country code, no "+"), ContactName (≤ 15 chars, first name), Attribute1…13 = `{{1}}…`. Answers
    `{isSuccess, responseCode, message, dataObj}`; message id read from dataObj (msgId / messageId / id) — **the real
    shape of a send's answer is still unconfirmed** (check `messageId` on the first `training_whatsapp` entry).
    `ANANTYA_API` env overrides the base URL.
  - **Code:** `src/lib/whatsapp.ts` (server-only; kv **`whatsapp:anantya`** = `{apiKey (secret), numbers{sumit, shikha,
    ashish, priyanka} as 91…, templates{reminder, postponed: {id, name, vars}}, updatedAt, updatedBy}`; `waPublic` never
    returns the key, only `keyEnd`; `ready` = key + ≥ 1 number + **both templates whose `vars` = `WA_VARS` (11)** — a
    template picked with another count never sends; `waNumber` 10 digits → "91…"; `clean` flattens line breaks, empty →
    "—"). `src/app/api/whatsapp/route.ts` (Admin only): GET settings + templates; POST {apiKey?, numbers?, templates?} (a
    new key is tried with GetTemplates first; `vars` looked up from Anantya's list); PUT {kind, to} test send with the
    next training's values (or TEST values), "Hi <first name>" when `to` is a team number, recorded nowhere.
    `src/components/WhatsAppSetup.tsx` — the popup (Calendar → **WhatsApp**, Admin only): key, numbers, template pickers
    (warns on wrong count / not approved), **Text to create** (exact template text + Copy + a WhatsApp-bubble preview
    with sample values), test send, footer On / "Off until …".
  - **Sending** (`runTrainingReminders`, same days / catch-up as the emails): after the email step (wrapped in its own
    try — a failed email no longer stops the run), if `ready`, **one message per recipient with a number** (AED →
    Priyanka; external trainers none): postponed (once per postponement since go-live) else the due reminder. Recorded
    per person as server-only **`training_whatsapp`** (value `reminder:<reminderKey>:<person>` or
    `postponed:<eventId>:<person>`, trainers [that person], subject = template name, messageId) — a failed number is
    retried next run without repeating the others; a postponement also records that day's reminder key. Production only.
  - **Template values** (`whatsappValues`, 11): 1 first name, 2 customer, 3 "today / tomorrow / in n days" (reminder) or
    old dates (postponed), 4 date / new dates, 5 type of training, 6 location, 7 people, 8 trainers, 9 concerned name,
    10 contact number, 11 email. Approved templates in Anantya: **`training_reminder_v4` (83)**, **`training_postponed_v4`
    (84)**; v1–v3 and a stray `training_reminder_v5` (85) are deactivated. Text in `WhatsAppSetup.tsx` `TEXT`.
  - **Logs:** `ReminderRun {emails, whatsapp, error?, whatsappError?}`; `runSync` writes `reminders` / `reminderError` /
    `whatsapp` / `whatsappError` on its Sync log line; `/api/cron/reminders` now writes its **own line**
    (trigger scheduler, source "Vercel cron · reminders", result "not due"), shown as a full row in `SyncLog.tsx`
    ("nothing due" when it sent nothing). Calendar card "Reminders" row shows "+ WhatsApp" per day sent (tooltip: who).
  - Adding a value to a message = **new Meta template** (approved text can't change) + bump `WA_VARS` + `whatsappValues`
    + `TEXT` + the route's TEST values; the old pick then reads "Off" until the new one is picked.
- `zohoMail.mailApi` now logs Zoho's raw answer on any refusal (`[zoho mail] GET /accounts/…/folders → 401 …`, no tokens)
  and `mailboxCall` errors carry Zoho's `errorCode` (it sometimes answers `[2, {errorCode, msg}]`).

### Scheduling popup + "No. of People" check (session 13) — `src/components/followups/CardModal.tsx`
- **One popup for every date change** (`SchedulePopup`, modes `ready` / `schedule` / `postpone` / `change`, rendered
  `fixed z-[70]`): the "<customer> is ready" popup on a merged PI (CardModal `overlay`), **Schedule training…** (a small
  link under "Not set" — the old inline buttons are gone, owner: "the popup looks much better"), **Postpone** and
  **Change date** (buttons stay on dated cards). Footer: **To be decided** (not in Change date), Later / Cancel, and
  Schedule training / Postpone / Change date / Save (same dates). Disabled button's tooltip lists what's missing
  (`scheduleMissing`). The inline picker in `ScheduleBlock` is gone (`onEditing` removed).
- **`ScheduleRows`** (shared by the popup and Calendar → + New → Training) = Training dates + **`PeopleCheck`** pill
  ("☐ No. of People: 20 · Change", "(PI: 20)" when changed), `TrainerPicker`, then **`CertPickers`** (location → name →
  email → **number**). Fix: the Ready popup and Calendar New had **no number row** since 20 Oct, so their Schedule button
  could never enable (certReady needs a phone).
- **People:** `PeopleChoice {n, ok}`, `peopleStart(card)` (ticked when the training already has a date or a checked
  number). Saved as **`people`** on the `set_training_date` entry (`trainingDateEvents(…, people)`; a same-dates save with
  a new number still writes an entry). `pipeline.scheduleOf` carries `people` through postpone / TBD;
  **`peopleOf(card)`** = `schedule.people ?? zohoPeople(card)` — used by `boardTraining` (Overview / calendar / Reports
  trainings), `trainingReminders` (email + WhatsApp "Number of People"; with several kinds of training and a checked
  total the kinds lose their per-line qty), FollowUps `FulfilItem`, the gratitude email `{people}`, the calendar card.
  Change log: "· People: N". **Browser-only rule** (server `missingCertFields` unchanged) — an old tab can skip it.
- Training box shows the checked number (one kind: "18 (PI: 20)"; several: "· N in total, checked").
- **Training box Concerned lines** (`CertLines`, owner screenshot 22 Oct): "Concerned: <name>" / email / "no number ·
  Change" each on its own line (no name → "Concerned: <email>"); the left grid cell is `minmax(0,1fr)` + `min-w-0`, so
  nothing spills into the date column. Fulfillment FLAME card: modal overflow 15 px (≤ 16 = padding, OK).

### Step tracker on every card (session 13) — `src/components/followups/Steps.tsx`
- `StepTracker` (Fulfillment look: ✓ done, ring = here, grey = later, ~~struck~~ = known skipped, grey + tooltip =
  "Not merged into this card yet"; current step tinted amber `warn` / red `bad` / purple). Builders:
  `trainingSteps` (Lead → Quotation → PI → Scheduled → Completed → Invoice → Paid; Lost / To be decided / Postponed /
  Overdue / Part paid on the current step; none for leads / potential), `aedSteps` (Invoice → Delivered → Contacted →
  Scheduled → Completed, or "Not required" purple), `logisticsSteps` (Sent to Logistics → Payment → Packing → Shipped →
  Received; On hold / Expected <date>; none for AED delivery cards). Fulfillment keeps its own `FulfilSteps`.
- **Header layout changed for every modal** (`Header` in CardModal): row 1 = kind chip + sub (truncated, full in
  tooltip) + steps + ×; row 2 = the customer name, full width — so 7 steps never wrap long names (measured: Training
  modals back to their old height; Tata Motors AED card 55 px and Sent-to-Logistics cards ~19 px scroll — **pre-existing**).

### Themes (session 13) — `src/app/globals.css`, `src/components/AppShell.tsx` (`THEMES`, `ThemePicker`, `setTheme`)
- Sidebar → **Change theme** (Admin also sees **Zoho Analytics** below it; **Appearance** is gone — a theme sets light
  or dark). Saved per browser only: localStorage `th.theme` (light / dark) + `th.bg` → `<html data-theme data-bg>`, set
  before paint by `layout.tsx`'s script.
- **Light** (pastel gradient behind white cards): Plain, Blush, Peach, Lemon, Mint, Aqua, Sky, Lavender, Smoky pastel.
  **Dark** (`dark-…` ids): Black, Midnight, Ocean, Aurora, Forest, Plum, Ember. A light gradient only shows in light
  mode and a dark one only in dark (globals.css rules) — picking a theme sets both.
- **Experimental** (recolour cards, lines, text, accents — token overrides under `:root[data-theme=…][data-bg=…]`):
  **Plum** (`dark-xplum`) and **Smoky coastal** (`xcoastal`). Status colours (high / medium / low) are left alone.
  **Session 15 (`d456670`, not pushed):** + Deep sea (`dark-xocean`), Espresso (`dark-xespresso`), Emerald night
  (`dark-xemerald`), Sakura (`xsakura`), Sand dune (`xsand`), Nordic (`xnordic`) — each = globals.css gradient + tokens,
  AppShell `THEMES` entry, Chart `THEME_PALETTES` entry. Text / muted / brand / button text all ≥ 4.5:1 on their cards.
  The owner likes the experimental themes ("i like them").
- Phones have no sidebar → no theme picker there yet.

### Reports + Zoho Analytics (session 13) — see `ANALYTICS-PLAN.md` for the plan, `ANALYTICS-SCHEMA.md` for the tables
- **Zoho Analytics connection** (`src/lib/zohoAnalytics.ts`, route `/api/zoho-analytics`, Admin popup
  `AnalyticsConnect.tsx`): Self Client code with scope `ZohoAnalytics.metadata.read,ZohoAnalytics.data.read`, Client
  ID + Secret, workspace link; API `https://analyticsapi.zoho.in/restapi/v2` with headers `Authorization:
  Zoho-oauthtoken …` + `ZANALYTICS-ORGID`. GET `/orgs`, GET `/workspaces/<ws>/views` (paged), GET `/views/<id>`
  (`withInvolvedMetaInfo` → columns, row count, `involvedViews` for query tables — **no SQL**), export
  GET `/workspaces/<ws>/views/<id>/data?CONFIG={"responseFormat":"csv"}` (`parseCsv`; JSON gives the same formatted
  values). Route: GET = info + all views; `?view=<id>` = details; `?export=<id>` = first 5 rows (Admin look). Zoho
  refuses bursts (~50 quick calls) — **pace ≥ 2.5 s** (`PACE_MS`).
- **Exported values are formatted like the workspace shows them**: money "INR 852,000.00", dates "20/07/2021".
  **Invoice "Total (BCY)" is set to show "K" in the workspace → exported "INR 954.24K" (lossy) — never use it.** Revenue
  = line `Sub Total (BCY)` (exact) with an invoice-level before-tax discount shared out by line share; incl. tax = line
  `Tax Inclusive Total (BCY)`. Checked vs Zoho Books (MCP `list_invoices` `response_option: 3`): Oct 2026 = 49 live
  invoices, ₹59,03,910 here vs ₹59,04,441.50 in Books (difference = shipping / adjustments on the invoice, not lines).
- **Data copy:** `src/lib/analytics/source.ts` `refreshAnalyticsData` exports the 8 tables in `build.ts` `TABLES` (only
  the listed columns) into Mongo `za_tables`, under lock `za_refresh_lock`; automatic after a Reports query when the copy
  is > 6 h old (`STALE_MS`, via `after()`), Admin **Refresh now** = `PUT /api/analytics`. ~27 s. `datasetRows(today)`
  builds and memoises the rows (key = refreshedAt + Zoho snapshot version + day; trainings re-read every 60 s from
  `boardTrainings`).
- **Semantic layer** `src/lib/analytics/model.ts` (pure): datasets **sales** (invoice lines), **invoices** (receivables:
  `ageBand` with a fixed `order`), **quotes** (`outcome` Won / Lost / Expired / Open, `winRate`), **payments**,
  **trainings** (Training board, one per deal, date = last day, trainer multi-valued); fields incl. customer type,
  sector, **chain** (`Special Identifier`), state / city (billing address), sales person (duplicate spellings merged —
  "Nikita Shah" / "Nikita shah"), item, **item group** (`Item Identifier`), product type (multi), business type, lead
  source; measures with a plain-English `def`. `formatValue` (₹ lakh / crore), Indian FY grains, `periods(today)`.
  `build.ts` (pure) = raw tables → rows (`money`, `day` parsers). Void / draft invoices left out.
- **Query engine** `query.ts` (pure): `checkSpec` refuses unknown datasets / fields / measures; filters, date range,
  up to two splits, grains, top N + "Others" (recomputed from its own rows), max 8 series (rest → Others), `sort`
  value / label (field `order` respected), **`compare`** = the period before — and when the period is still running
  (server sets `asOf` = today) **the same days of the period before** (owner's rule: never part vs whole).
- **API** `/api/analytics`: GET = datasets this member may use (board rule: every dataset needs the **training** board
  — money; Priyanka / Arti / Shreya get none and no nav item) + data state; POST `{specs}` (≤ 40) = results; PUT =
  Admin refresh. `/api/analytics/reports`: saved reports — GET, POST (Admin, Ashish, Shikha, Sumit = `hasFullAccess`;
  edit only author or Admin), DELETE (author / Admin).
- **Pages:** `/reports` (sidebar "Reports" under Calendar, phone tab bar becomes 4 columns) → `Reports.tsx` tabs: official
  dashboards from `dashboards.ts` (**Sales**, **Trainings**, **Quotes** — code, not DB) + **Saved reports** + **+ New
  report**; data line "Zoho data copied … · Refresh now" (Admin). `Dashboard.tsx`: filter bar (period select +
  `MultiSelect` per field) applied to every tile whose dataset has the field; **click a bar / slice / month** → `pick`
  filters the other tiles (date → that month's range), chip + Esc to clear; `TileCard` (KPI / chart / table, Table ↔
  Chart, CSV, Edit / Delete actions on saved ones — on every kind of tile). `Builder.tsx` (portal): data → measure →
  split by (+ grain) → chart → period (saved as a relative key) → top N → filters → title; live preview; Save.
- **Charts** `Chart.tsx` (ECharts): `resolveKind` (auto: number / column for dates / bar for text / stacked for two
  splits), bars with 4 px rounded ends, horizontal bars labelled, **"Others" shown as a line under bar charts** (not a
  bar), legend colours set per series, `ResultTable` + `downloadCsv` (BOM, opens in Excel). **Colours:** Plain / Black
  themes → every single-series bar / line **mint** (`#45cf9c` light, `#40a985` dark); donuts / stacks / several series
  → the validated mixed set (blue, orange, mint, yellow, violet, green, red — aqua dropped as too close to mint);
  every other theme → its own family in `THEME_PALETTES` (one hue per chart by position; ≤ 7 named categories get a
  colour each, by name — `colourMap` hashes the name so a name keeps its colour). Theme change re-renders
  (`useThemeTick`). **Fix:** an ECharts instance is reused only if `getDom()` is the current box (Table → Chart left
  an empty tile).
- **Text sizes** were raised one step (owner, 22 Oct: "too small"): axes 13, bar values 13, legends 13.5, tooltips 14,
  tile titles 16.5, KPI 36, tables 14.5, filters / tabs 14.

### Reports — session 15 (27 Oct) — ANALYTICS-PLAN.md §11 has the owner's decisions
- **Goal meter** (`src/components/reports/GoalMeter.tsx`, maths `src/lib/analytics/goal.ts`, route
  `src/app/api/analytics/goal/route.ts`): left column of every Reports tab (`Reports.tsx`, grid `14rem` + content; a strip
  on top below xl). Shown to members whose datasets include `sales` (Training board).
  - Revenue = every Zoho Books invoice **before tax** (Sales "revenue", this month incl. later-dated invoices).
  - **Booked** = PIs from the last `BOOKED_DAYS` = 60 days not invoiced yet (`orders` dataset "toInvoice"); older open
    PIs are mostly stale.
  - "today" tick = goal × working days so far ÷ working days in the month (Mon–Sat, `workingDaysInRange`); estimate =
    so far ÷ working days so far × all (shown after 3 working days); needed / day; last 6 months reached; **What if…**
    slider (rest of the month ±%).
  - Goal: kv **`reports_goal`** `{monthly, months{YYYY-MM}, updatedAt, updatedBy}`; default ₹50 L (no doc = default).
    GET = Training-board members; POST = Admin only (₹1 L–₹100 Cr sanity check). ✎ on the meter opens the editor.
  - Confetti once a month per browser when reached (localStorage `th.goal.cheered`).
  - Colour = the theme's chart colour (`useThemeColour` in `Chart.tsx`) — **in `d456670`, not pushed yet**.
- **Data:** `build.ts` `TABLES` + **Sales Orders / Sales Order Items** (`orders` dataset "PIs"; "Total (BCY)" exports
  lossy "K" → sub-totals only). `/api/analytics` POST refreshes the copy when a `TABLES` key is missing from
  `za_state.tables` (at most every 10 min). Uncommitted batch 2 adds `Product ID` to Sales Order Items — the live copy
  gets it at its next refresh (6 h) after release; Admin "Refresh now" does it at once.
- **New fields / measures** (`model.ts`): sales `repeat` (customer's first-ever invoice by **name**, `firstOf`),
  `docValue` ranges (`Dataset.ranges`, for "invoices ≥ ₹1 L"), measures newCustomers / repeatRevenue / repeatShare /
  top10Share / avgPrice*; invoices overduePct; quotes `age`, `valid` (≤ `QUOTE_VALID_DAYS`), validOpen(Count),
  invoicedCount, daysToInvoice (quote → its first invoice via invoice "Quote ID"); `better: "down"` measures colour a
  fall green. *Batch 2 (uncommitted): sales `segment`, `cohort`, `channel`, `fy`, `monthName`, avgPrice; trainings
  value / valuePerPerson / valuePerTraining.
- **Engine** (`query.ts`): measures can have `where` (count only some rows) and `topShare`; filters have `exclude`,
  `contains`, `min` / `max`; **`compare`** = true / "previous" / "lastYear" / `{field, a, b}` — KPIs get `previous`
  (running periods: same days), and with one split every row gets `prev` (dates shifted onto this period's axis); two
  text splits (matrix) too, incl. cells only in the comparison. **Analyses** (`spec.analysis`, function `analyse`):
  bridge, pareto, winback, drivers (keeps blanks so it adds up), funnel; batch 2: pvm, reorder, crosssell
  (`spec.variant`). `Result.note` = a sentence under the chart; `nowLabel` / `prevLabel` name the two sides.
- **Charts** (`Chart.tsx`): comparison twin series (time = grey, group = second hue; line = dashed), table + CSV get
  the comparison and Change columns; % KPIs change in **points**; kinds `matrix` (pivot with change per cell),
  `waterfall`, `diverging`; goal line (`target`, needs `MarkLineComponent` — registered); batch 2: `heatmap`,
  `stacked100`, matrix `relative` (cohort %), `Result.by[].order`.
- **Dashboard view** (`Dashboard.tsx`): toolbar = period · **Compare** (default "vs last year") · **Filters** panel
  (is / is not, "everything containing", value range) · **Views** (per person, server: collection **`reportPrefs`**
  `_id` = member id, `views.<dash>` = [{name, state}], route `/api/analytics/prefs`) · chips. KPIs next to each other
  share a band (`KpiBand`, hairlines = 1 px grid gaps over `--line`); tiles grouped by `section`; ⋯ menu per tile with
  **Change this chart…** (measure / split / top N / grouping; kept in localStorage `th.reports.tweaks.<dash>`; not on
  KPIs or fixed-shape analyses, yes on drivers). `Tile.fixedPeriod` (+ optional `spec.period`), `goalLine`,
  `noCompare` (batch 2).
- **Tabs** (`dashboards.ts`): Sales (8 KPIs, sections, Money owed band) · **Growth** · **Team & pipeline** ·
  **Collections** · Trainings · Quotes · Saved reports; batch 2 adds **Customers**, **Products** and Trainings →
  Training economics.
- **Checked** (scripts in the session-15 scratchpad, rebuild from §9 #17): every new number against an independent
  calculation on live data (read-only) — new customers 125 = 125, top-10 47%, overdue 43%, valid quotes 22 / ₹24.2 L,
  all compare modes, bridge / pareto / matrix / drivers add up, win-back 130 = bridge "didn't buy again", pvm adds up,
  segments cover all 659 customers once, reorder 45, cross-sell 207 / 55.

### Reports + database — session 16 (27–28 Oct)
- **Training value (#127, `7b2ff08`):** `fulfilServer.docsBehind` gives every `BoardTraining` the **`piNumber` /
  `invoiceNumber`** behind it — its own card's or any card merged into it (`historyIds`, `linkedPI`,
  `linkedInvoice`). `build.ts`: value = the invoice's training lines (what was billed), else the PI's, before tax.
  55 of 56 trainings valued (the one left is a quote); this FY 23 of 24, ₹1,365 / person. Checked each FY training
  against its Books sub-total (zohoDocs): 18 of 22 customer-months equal; the other 4 differ by exactly the travel line.
- **Customers / Products tabs (`2a94484`)** — browser-check fixes in `query.ts` / `Chart.tsx`:
  - a one-split comparison on a field with a fixed `order` (segment, age band…) keeps values that only had sales in
    the comparison (prev only, now 0);
  - heatmap / matrix skip the 8-series cap (`MAX_SERIES` is a colour rule);
  - value axes `hideOverlap`; top legend `type: "scroll"` (one line, ◀ ▶ on phones).
- **My dashboard (`bb387fa`)** — `src/components/reports/MyDashboard.tsx`, rules `src/lib/analytics/layout.ts`:
  - First tab of Reports; Reports opens on it the first time (localStorage `th.reports.mine`), then on the last tab.
  - It is an ordinary `DashboardView` built from the person's list (`LayoutEntry {dash, tile, size?}`, tile id =
    `dash.tile`), so period / compare / filters (customer type, sector, sales person) / views / picks / tweaks work.
  - **Customise** popup (portal): library by tab (+ Saved reports — keep their own period), ✓ to add; right list
    ↑ ↓, **S / M / L** (= w 3 / 6 / 12; numbers always sit in the band), ×; Reset to starting layout; Admin: **Make
    this the starting layout**.
  - Storage: `reportPrefs.layout = {tiles, updatedAt}` per member; starting layout kv **`reports_layout`** `{tiles,
    updatedBy}` (none = `START` in layout.ts). Route `/api/analytics/prefs`: GET {views, layout, starting,
    startingBy}; POST {layout} (null = follow starting) / {starting} (Admin; null = built-in) / {dash, views};
    `cleanLayout` validates (≤ 60, no repeats).
  - Checked: 32 route checks with a fake db; browser at 1728 / 390, light / dark; fits with no inner scroll.
- **India map (#18, `25a5e6b`)** — Customers → "Where they are": map + "Revenue by state" bars (top 15, tall).
  - Outline `public/maps/india-states.json` (136 KB): DataMeet States, India's official boundaries, **CC BY 4.0**
    (credit line under the map + `public/maps/README.md`; how it was simplified is there).
  - `src/components/reports/indiaMap.ts`: `geoName` (Zoho GST names → outline names, old spellings), `loadIndia`
    (registers ECharts MapChart + VisualMap + the outline, once).
  - Chart kind **`map`**: square-root shading in the theme colour, hover = value + last year + change, click = pick;
    "Not on the map: Out of India …" under it. `Tile.tall` = 470 px.
- **Reports pages (`bbb061e`, owner: "add pagination… only fetch data when clicked")** — `Dashboard.tsx`:
  - `pagesOf`: one page per section ("Key numbers" before the first); dashboards without sections (My dashboard)
    in pages of ~6 charts (a number = ¼). Pills under the toolbar, ← / → + "Page n of N" at the bottom; page kept
    per tab (localStorage `th.reports.page.<dash>`).
  - Answers kept per tile **with the query they answer** (`got`); only the open page's missing ones are asked; a
    period / filter change re-asks the open page only; clicking a page again retries failed tiles; a pick clears on
    page change. Section headings are gone (the pill names the page).
  - The Filters panel loads its value lists the first time it's opened.
  - Checked: opening Sales = 1 query (was 7 + meter), a page click 1, going back 0, a period change 1.
- **Database transfer (the 27 Oct incident):**
  - Cause: Atlas M0's 10 GB / 7 days egress. Every open tab pulled `/api/store` (all of `cardEvents` + entries…,
    ~0.25 MB) **every 15 s** (~60 MB / hour per tab, growing with the log); Reports re-read its 6.2 MB copy every
    minute; board builds re-read the change log. Throttled to ~90 KB/s → cold Reports 119 s, 504s / 500s.
  - **`src/lib/cachedRead.ts`** (`857114d`): `fingerprint(name)` = Mongo aggregate (count, `$bsonSize` sum, XOR of
    `$toHashedIndexKey` per doc — MongoDB 8.0; a few bytes, ~20 ms); `readAll(name)` keeps the last copy per server
    instance and downloads again only when the fingerprint moved. Used by `/api/store` GET, `boardsNow`
    (cardEvents) and the snapshot's `zohoCustomers`. Callers get the shared array — copy it before changing it.
  - **`/api/store`**: answer carries `v` (member id + fingerprints); the browser sends `?v=`; nothing new →
    `{same: true}` (0.1 KB instead of 217 KB). `store.tsx` clears its version on every save, so a refused change
    still vanishes at the next pull. Hidden tabs don't poll (they pull on show).
  - **Reports copy** (`efb56d0`): `za_tables` docs store **`gz`** = gzipped JSON rows (6.2 MB → 0.55 MB; `unpack`
    still reads old `rows`); read once per refresh (`copy` keyed by `refreshedAt`), not per minute;
    `datasetRows(today, withTrainings)` loads the board snapshot only when a spec uses `trainings`; a failure answers
    503 `{error}` and `runSpecs` shows it in the tiles.
  - **`db.ts`** (`207d0d5`): a failed connect is forgotten (was cached forever → instant "Server selection timed
    out" on that server); `serverSelectionTimeoutMS` 20 s, `maxPoolSize` 10.
  - Wire compression (`compressors: ["zlib"]`) was tried: no effect on M0 — don't bother.
  - Result: 28 Oct 08:30 reads 4–8 MB/s again; live Reports 4.7 s cold, < 1 s warm, trainings 3.8 s.

### Reports — session 18 (29 Oct) — Defibtech, shared filters, the dashboard canvas, tests, 8 tabs
- **Tabs (`dashboards.ts`):** 11 → 8 (`MERGED` → `DASHBOARDS`): Sales & growth (`sales`), Customers, Products & stock
  (`products`), Quotes & team (`quotes`), Money (`collections` — Collections + Margin; Margin pages Admin-only),
  Trainings, Defibtech (Admin only), Saved reports. Old ids are **`ALIASES`** (growth→sales, team→quotes,
  margin→collections; `tabOf`) so stored dashboards, My dashboard and hidden-tab lists keep working; duplicate tiles
  were dropped. Each tab has a "What changed" line under its toolbar. `titleOf` fills `{grain}` in titles from Show by.
- **Datasets (`model.ts` / `build.ts`):** `purchases` (bills), `stockLevel` (month ends), `quoteItems` (Zoho Analytics
  table "Quote Items"); sales + stock rows carry Zoho catalogue `zohoItem` / `brand` / `kind` / `itemStatus`; margin
  too. Customers are counted by `nameKey` (one spelling per customer). Quotes: Accepted / Declined / Expired / Waiting,
  "Conversion rate"; no answer in 90 days = Expired. **Margin:** units from ~₹0 stock adjustments (6 Jul 2026) are
  costed at the average bill price (FY margin 32.6% → 28.8%).
- **Filters:** shared by every tab in this browser (`th.reports.state`: period, compare, Show by, filters); a
  dashboard's own starting filters are its `scope` (`th.reports.scope.<tab>`, e.g. Defibtech Brand = Defibtech). Each
  filter list is asked with the other active filters; a tile whose data lacks a field says "Not filtered by …"; empty
  tiles say "Nothing here for these dates and filters"; "Your own dates…" = period `range:YYYY-MM-DD:YYYY-MM-DD`; no
  Compare on All time.
- **Dashboards = a canvas** (`src/lib/analytics/custom.ts` pure shapes + edits; `src/components/reports/Canvas.tsx`;
  `Editor.tsx` `EditBar` + `Library`; route `/api/analytics/dashboards`):
  - each page is a **12 × 16 grid**; every item has `x / y / w / h` (number starts 3×2, chart 6×4, wide 12×4; min
    2×2 / 3×3); `cleanDashboard` refuses anything off the page or overlapping (route returns 400 in plain words);
  - react-grid-layout **2.3.0** with **`verticalCompactor`** (with `noCompactor` pushed items landed on each other —
    tested); drag anywhere, others move aside live, resize from every edge / corner; a move that would push something
    off the page is refused and snaps back; below 900 px the page stacks;
  - "✎ Edit dashboard" edits in place (Admin, Ashish, Shikha, Sumit); "+ New dashboard"; built-in tabs can be edited
    (team version stored under the tab's id, `base`), restored (delete that doc) and hidden (Admin, kv
    `reports_hidden`); the builder's "Put it on" a dashboard + page;
  - **My dashboard** uses the same editor: id `mine` in and out, stored as `my-<member>`; `my-start` = Admin's starting
    one; its Tabs popup = "Select Dashboards to display";
  - **`upgrade`** (custom.ts) runs on every stored dashboard the route reads: older shapes (`slots` from the
    pages-of-4 version, place-less `items` from the rooms version) come out as valid canvas pages. **Any future change
    to the stored shape needs the same treatment** (§11 #18).
- **Chart extras (`Dashboard.tsx`):** "Change this chart" → Lines (average / lowest / highest / target / trend /
  forecast next 3) and green / red by rule — per browser in the tile's tweak (`th.reports.tweaks.<tab>`), not on the
  dashboard; drill-down on FY / quarter charts (`drills`, "← Back"); number cards get a 12-month trend line (one extra
  request per page, `sparkSpecs`).
- **Tests:** `npm test` → `tests/*.test.ts` (query engine, canvas rules incl. `upgrade`, dashboards route) with Node's
  own runner; `tests/register.mjs` maps `@/lib/db` and `@/lib/auth` to `tests/fakes` — always, so no test can reach
  the live database. 26 pass.

### Quotations (session 17, 28 Oct) — `src/app/quotations/page.tsx`, `src/components/Quotations.tsx`, `src/app/api/quotations/route.ts`, `src/lib/quotations.ts`
Owner: "all of our contacts are here, we need to click one time and a quotation is sent through zoho books" — then
"make it like the Zoho quote form", "bigger", "prefill from the items", "item images", "from scratch".
- **Who:** Admin, Ashish, Shikha, Sumit (`hasFullAccess`). Nav entry right after Overview.
- **Its own Zoho connection** (kv `zoho_books:quotes`, Admin connects once from the page with a Self Client code;
  scope `QUOTE_SCOPES` = estimates CREATE/UPDATE + contacts READ/CREATE). The everyday sync token stays read-only;
  the popup's *reads* (contact, last estimate, item description, item picture, notes/terms) use the sync token
  (`zohoGet`, `itemImage` in `src/lib/zoho.ts`). The connection doc records `scopes`; older ones without
  `contacts.CREATE` show `connected.newCustomers: false`.
- **Writes only from production** (`VERCEL_ENV === "production"`, else 409) — a local server can never create a quote
  or a customer. A second quote for the same customer within 2 minutes is refused (double click / two people).
  Every quote made is logged in `quotationsSent` (who, when, number, total).
- **List** (`GET /api/quotations`): customers from the Zoho copy (`zohoCustomers` via `readAll`), last quote / last
  invoice from the Reports copy (`za_tables`) plus `quotationsSent`; search name / email / phone, sector, type;
  newest activity first; 50 a page.
- **Popup** (`GET ?customer=`): contact persons (primary ticked), GSTIN / state → CGST+SGST (Maharashtra, `ORG_STATE`)
  or IGST or none (overseas); their last estimate (lines + custom fields + sales person); "quoted within 15 days"
  warning; sales people = those on quotes in the last year (one spelling each); `QUOTE_FIELDS` options; Zoho's
  default notes + terms taken from the newest quote (6 h cache — so a bank-detail change in Zoho shows up).
  - **Quote** from the list starts from their last quotation; **+ New quotation** starts from scratch (`fresh`) with
    a "copy Quotation-…" link.
  - **Product type** follows the main item (`PT_RULES` regexes on name + Zoho group + category; packing / shipping
    lines ignored) until someone picks one; **Lead source** = last quote's or "Direct "; **Deal name** = product type
    + main item's quantity + city (the team's pattern, e.g. "pads 2 Bengaluru Urban") until typed over.
  - **Items:** type-to-search picker or **▦ Browse items** (catalogue: group dropdown, search, cards with Zoho's
    picture, price, GST, stock; click = add, click again = +1; no-picture items last). Picking an item reads its
    description live (`GET ?item=`). Stock = on hand from the stock copy (`onHandByItem`) + Zoho's "Stock Status"
    field; GST % from the item (`itemGst`). `zoho_items` (kv) gains gst / unit / stock / service / category / image
    on each full sync.
  - **Totals** (`totals()` in the component): discount before tax shared over lines, GST per rate, shipping,
    adjustment — the done screen compares Zoho's total and warns if they differ by more than ₹1.
  - **POST** sends `custom_fields` by `customfield_id` (ids in `QUOTE_FIELDS`, Zoho's exact option spellings — some
    end in a space), `salesperson_name`, discount / shipping / adjustment only when used, notes, terms;
    `?send=true` = Zoho emails its standard quotation email + PDF; Save as draft = `send=false`.
- **New customer** (`POST {newCustomer}` → `createCustomer`): company, contact first/last, email, mobile, state
  (`INDIA_STATES`, Zoho place-of-supply codes), city, GSTIN (→ `business_gst`, else `business_none`). A name already
  in the copy is refused (409 + its id). The quote popup then opens for it; a customer not yet in the copy is checked
  with Zoho on POST. **Missing Zoho's mandatory Type + Sector → #151.**
- **Popups** lock the page's scroll (`useNoPageScroll`), are portals, fit 1728×958 without inner scroll for 1–2
  lines; dropdowns use `.select-chevron` (globals.css).

### Progress tracker (session 14) — see `PROGRESS-TRACKER-PLAN.md` (top "Status" blocks = what's built)
- **Where:** `/reports/progress-tracker`, sidebar **Progress tracker** (in line with the other items, below Reports,
  ticked-checklist icon).
  - Members without the Training board (Priyanka, Arti, Shreya) now see **Reports** in the nav: it links straight to
    the tracker, and `/reports` redirects them there (`src/app/reports/page.tsx`). The money dashboards stay hidden /
    refused.
  - The page has the shared `PageHeader` with the new optional `titleAside` (the **(i)** — `Info.tsx`).
- **Three tabs** (`ProgressTracker.tsx`, remembered in localStorage `th.progress.view`):
  1. **Everyone's to-do** (`TodoBoard.tsx`, `GET /api/progress/todos`, pure builder `src/lib/progress/todos.ts`
     `buildTodos`):
     - One column per person: Overdue · Today · Next 7 days · To do. Read from the boards: `boardsNow` + Fulfillment +
       Logistics builders + calendar `entries` + requests.
     - Trainers get their trainings. A **past training not completed** → "Mark completed or postpone" for **whoever
       scheduled it** (else its trainers). A missing contact number goes to the same person.
     - Priyanka gets AED contact / schedule / trainings; Shreya gets gratitude email, ★ replies, Send to Logistics;
       Arti gets mark delivered / merge / packing / shipping / confirm.
     - Everyone gets meetings / events and requests.
     - **No sales items** (owner: "exclude it").
     - Who sees: `seesWholeCalendar` (Admin / Shikha / Sumit / Ashish) see all columns, others their own.
     - Items link `/follow-up?open=<card id>` — the board now also opens `fulfil:` / `logi:` / `logipay:` cards, and
       AED cards on Logistics for Arti (`FollowUps.tsx` wantOpen).
  2. **Work done** (same route, `buildDone`):
     - Each person's change-log entries for the last 7 days (`DONE_DAYS`), mapped to short labels (`doneTag`).
       Reverted ones and automatic sends are left out.
     - Repeats on a card the same day show as ×n. Requests they resolved are included.
  3. **Requests** (the "Unblock Me" part):
     - Header counts: active members (visible tab in the last 10 min), open blockers (critical + over 24 h), hand-offs.
     - Dependency & hand-off board: Waiting on you · **Mentioned you** · You're waiting on, plus the who-waits-on-whom
       matrix.
     - "Resolved this week", the "+ Request input or hand-off" button, team status cards (Away / Back, Set focus,
       last seen, latest action).
- **Requests** (`ptRequests`, `RequestForm.tsx`, `RequestDetail.tsx`, `/api/progress/requests`):
  - Input Needed / Review Required / Hand-off Ready / Critical Blocker; Normal / Urgent; refs `R-0001…` (kv
    `pt_request_seq`).
  - Created from the button or from **"Ask a teammate"** (speech-bubble `AskLink` in every board card's `Header`:
    `?task=<card id>&title=…&q=…`).
  - Ping only after 4 h (since the request or the last ping); red ▲ after 24 h open.
  - Resolve by the requester, the person waited on or Admin; withdraw / priority by the requester / Admin; reopen
    within 7 days.
  - Every change is a `log` line; threads in `ptComments` (`/api/progress/comments`).
  - The server enforces all of it (`canDo` in `src/lib/progress/model.ts`, pure, tested).
- **Tagging** (`909f3d0`):
  - `needsReply` = the request waits on you (since made / reopened / last ping), or `@FirstName` in its thread
    (`mentionsIn`, stored as `ptComments.mentions`), and you haven't replied or resolved / withdrawn / reopened since.
    **Opening doesn't clear it.**
  - The sidebar **red count** = these only (`needs` from `POST /api/progress/presence`). The page shows a red 1 on the
    request, a red strip inside it, and "Reply needed" / "Mentioned you" in to-dos. Notice kind `mention`.
- **Presence / notices:** AppShell `useProgressPulse` sends `POST /api/progress/presence {beat}` **every 30 s while the
  tab is visible**. `lastSeenAt` is written at most once a minute, with no history. The answer carries the badge count +
  unread notices → `ProgressToasts` (top right; urgent ones stay until closed; PATCH marks them read).
- **Check-ins were built and then removed** at the owner's request (form, `/api/progress/standups`, feed). Any old
  `ptStandups` collection is empty.

### Calendar "+" (session 13) — `src/components/Calendar.tsx`
- `DayAgenda`: an empty day is a **"+ Add a training, meeting or event"** tile (Calendar side panel and the Overview's
  mini calendar); the mini calendar also gets "+ New". On the Overview it opens `NewModal` via **`MiniNew`**, rendered
  with `createPortal(…, document.body)` (inside the card it sat under the chart) and loading the deals
  (`useBoardCards`) only once opened.

### Sign-in and API protection
- **One sign-in page for the whole site** (`AppShell` → `SignInPage` + `MembersScreen`): pick your name (or **Admin**), type the
  4-digit PIN (auto-submits), land on the **Dashboard**. Signed in stays signed in (all tabs, restarts) until **Sign out** —
  in the name pill at the top right of every page, in the sidebar, and on the Follow-ups board.
- `POST /api/members/sign-in` checks the PIN server-side (member PINs **scrypt-hashed** in Mongo `memberPins`, a collection the
  browser never receives; Admin = `ADMIN_PIN` env) and sets an **HttpOnly cookie `th_session`** (HMAC token, `src/lib/auth.ts`,
  `src/lib/pins.ts`). 5 wrong PINs pause that name for 60 s. `src/lib/session.tsx` = app-wide `SessionProvider`.
- Every data route returns **401** without the cookie. Public routes: `GET /api/members` (names only), sign-in, session (also
  upgrades old localStorage sign-ins to the cookie), sign-out, `POST /api/members/pin` (needs the admin PIN; with a `name` it
  creates the member — this is how members are added), `/api/cron/sync` (needs `CRON_SECRET`).
- **The server stamps the change log**: new `cardEvents` get the signed-in member's name (from the `members` collection; Admin =
  "Admin"; `zoho_change` notices keep "Zoho Books"); existing entries can only be reverted (server sets `revertedAt`/`revertedBy`);
  only Admin can delete entries or write `members`. Clear logs needs the Admin session **and** the PIN.
- **The server enforces permissions** (`stampCardEvents` in `/api/store`, rules in `src/lib/roles.ts`): a new change outside
  the member's board/actions (`canWriteEvent`) is silently dropped; a revert of someone else's entry is dropped unless it is
  part of the cascade of one of the member's own reverts (`cascadeOf`). Refused changes vanish from the browser at the next
  pull, every 15 s (the pull replaces local data with the server's).

### Event model (both boards)
A card = Zoho data + every **non-reverted** `CardEvent` replayed in order; nothing from Zoho is overwritten, so **Revert** = mark the
event reverted. Card ids: `lead:`, `quote:`, `pi:`, `invoice:`, `payment:` + Zoho id, `potential:<id>`, `aed:<invoice id>`,
`aedcustomer:<contact id>` (customer-wide AED log), `fulfil:<pi or quote card id>` (Fulfillment board). Event kinds:
`set_name/type/sector`, `add/remove_alias/email/phone`, `delete`, `merge` (`[from,to]`), `set_training_date` (`YYYY-MM-DD`,
several days comma-separated `2026-10-05,2026-10-06`, `YYYY-MM-DDTHH:mm` on AED, or `TBD`; carries `trainers` (may include
external names), optional `mode: "change"` (Change date — not a postponement) and `underName` (alias the training is under)),
`complete_training`, `zoho_change`, `add_potential` / `set_potential_date`, `set_not_required`, `set_reseller`, `set_resale`,
`set_delivered`, `add_note`, `set_fulfillment` (stage), `set_wip` (on/off), and on Logistics `logi_hide`, `logi_merge`
(`[logi:<doc>, logipay:<payment card id>]`), `set_logistics` (step). Logistics card ids: `logi:<pi or quote card id>`,
`logipay:<training payment card id>`. Alias events carry `ref` = Zoho contact id (aliases are applied by customer **name**).
**Contact numbers / emails** (`add_phone` / `remove_phone` / `add_email` / `remove_email`, from Edit on any card) are also applied
by customer **name** across every board since session 5 (`customerContacts` / `applyCustomerContacts` in pipeline.ts; new events
carry `ref`, old ones are matched through their card). **`set_name` is refused by the server and no longer applied** — the
customer name always comes from Zoho (old renames only show in the log).
AedSmartx Contacted kinds (session 5, fields `person`, `step`, `messageId`, `threaded`): `aed_in_process` (`[aed:<id>]`, a
cascade trigger), `aed_add_phone` / `aed_remove_phone` / `aed_set_email` / `aed_remove_email` (`[aedcustomer:<cid>, aed:<id>]`,
`ref` = cid — by customer name, **AedSmartx board only**), `aed_confirm_email` (`[aed:<id>]`), `aed_call`
(`[aed:<id>, aedcustomer:<cid>]`), `aed_email` (**server-written only**, never revertable — `canWriteEvent` refuses it from
browsers, `canRevert` and the store route refuse reverting it).
**Certificate location name + concerned email — per training (session 10, `a25a72f`, owner 15 Oct):** a training's
location (printed as "course conducted at", "" = the customer's own name) and concerned email ride on its
`set_training_date` entry (`location`, `email` fields — **the server refuses a dated entry without them**,
`missingCertFields` in roles.ts; not for TBD, AedSmartx or `mode: "invoice"`). Changed later with `set_cert_location` /
`set_training_email` (value, before, ref = contact id) on the training's card (`schedule.on` — the card the date was set
on) or, for Shreya, on her `fulfil:` card. `applyCert` (pipeline.ts) reads a training's own entries from its lineage
**and** its Fulfillment card ids; without any it falls back to the old customer-wide value (`legacyLocation` /
`legacyEmail`) — so every older training prints what it printed before (checked on all 53 live trainings). Cards with no
training get none. `CardView.certLocation` (was `certAlias`), `concernedEmail`, `certLocations` ("Used before" = what this
customer's trainings actually print), `lastEmail` (pre-filled for a new training), `certLocked` (fulfil_certs + moved to
generated/logistics → location can't change). The **concerned person's name** stays customer-wide (`set_concerned_name`,
now also applied on AedSmartx cards). **The server refuses new `set_cert_alias` / `set_concerned_email`** (old tabs);
they are only read as the fallback. UI (CardModal.tsx): `LocationPicker` (Same as original — name / Used before / Aliases
/ + New location…, near-typo check via `closeTo`), `EmailPicker` (Used last time / Same as original / + Add new…),
`NamePicker` (`notAPerson` blocks digits, @, hotel / company / city words), `certEvents(card, cert, by, onDate)`,
`certFields`; `CertEditor` exported (also opened from the Generate popup's *Change* next to the location);
`CustomerSection` has **Aliases & contact person** → `CustomerNamesEditor` on every board (aliases with `useAliasInput`:
tidy, case-insensitive duplicates refused, near-duplicates ask; plus the name). The Edit form's alias input uses the same
checks.
**Before 15 Oct — alias for certificates + concerned person's email** (end of session 5, commit `655daf0` — not described in the session 5
notes, kept for history): `set_cert_alias` (value = alias printed as the certificate location, "" = customer's own name; `before`) and
`set_concerned_email` (value = email for gratitude emails / the participant list), `ref` = contact id — **per customer
name, the latest wins on every card** (`customerCert` / `applyCustomerCert` → `CardView.certAlias` / `concernedEmail`;
older trainings' `underName` counts as setting the alias). Set in the schedule pickers (*Add Alias* "Same as original /
aliases / + Add alias…" and *Add Concerned Person's Email* "Not set / Same as original (the customer's emails) / + Add
new…") or with **Change** under the head-count in the Training box (`CertEditor` popup) — Training and Fulfillment boards.
**Fulfillment kinds** (session 6, all on `[fulfil:<doc>]`): `set_fulfillment` (value `generated` / `logistics`; old values
`hold` / `received` still read — those cards show in Gratitude Email Sent, `legacy`), `set_cert_status` (`process` / `hold`),
`fulfil_mail_opened` (clears the ★), and **server-written only** (`SERVER_KINDS` in roles.ts — browsers can't write them,
nobody can revert them, the store route keeps them): `fulfil_email`, `fulfil_reply`, `fulfil_certs` (fields `subject`,
`messageId`, `folderId`, `certs: CertRow[]`, `design`). `set_wip` is no longer offered (old events ignored).
**Revert cascades forward** (`src/lib/cascade.ts`, §1; `set_cert_status` is a follower of `set_fulfillment`). **Clear logs**
archives to `cardEventsArchive` first (fields `eventId`, `clearedAt`, `clearedBy`, and since session 6 `clearedScope` =
"everything" / "N cards") and keeps `add_potential` events. Instalment folding (an invoice's other payments joining its merged payment) is computed, not an event.

### Key files
| File | Role |
|---|---|
| `src/lib/zohoSync.ts` | Mongo copy, schedule, lock, budget, incremental/full sync; `pipelineData` / `aedData` / `trainingsData` / `metaData` builders. |
| `src/lib/zoho.ts` | Zoho client (token cached in Mongo `kv`, call counter, retries), list/detail building blocks, pure mappers, `QUOTE_TRAINING_ITEMS`, `AED_EXCLUDED`. |
| `src/lib/pipeline.ts` | Board logic: `buildBoard` (training), `buildAedBoard`, `buildFulfillmentBoard`, flags, merges (incl. instalment folding, `receivedOn` / `sumMatches`), schedules (`trainingDays`, `fmtDays`), `dueStatus`, `describeEvent`, `mergeCandidates`, trainers (`externalTrainers`, `busyTrainers`), potential cards, name-wide aliases (`customerAliases`, `cardCustomers`, `customerNameKeys`). |
| `src/lib/logistics.ts` | `buildLogisticsBoard` (AED Delivered Status, Sent to Logistics, Payment Received, Packages, Shipments, Received by Client), step labels. |
| `src/lib/roles.ts` | Who sees which board (`boardsFor`), `canMarkDelivered`, `canWriteEvent`, `canRevert` — used by the boards and the server. |
| `src/lib/cascade.ts` | `laterInFlow` / `cascadeOf`: what reverting a step takes along (every board). |
| `src/components/RevertConfirm.tsx` | "Revert this change?" popup listing the later steps (rendered once in AppShell; store `pendingRevert`). |
| `src/components/SyncLog.tsx`, `src/app/api/zoho/sync-log/route.ts` | Sidebar Sync log window (hour by hour) and its API. |
| `src/components/followups/LogisticsModal.tsx` | `LogiAedModal` (delivery, hide) and `LogisticsModal` (merge, packing, shipping, reached popup, Ship to). |
| `src/components/followups/AedContacted.tsx` | AedSmartx **Contacted** section: contacts (radio, + Add contact, Remove → "Remove the non-concerned person's contact details?"), Log call, email check flag (Same email / Change), Send email preview popup (+ Send a test), Connect Zoho Mail popup (Admin), calls & emails history. |
| `src/lib/zohoMail.ts`, `src/lib/mailTemplates.ts`, `src/app/api/mail/{aed,connect}/route.ts` | Zoho Mail connection + send (reply in thread), email templates in Mongo, preview/send and connect APIs. |
| `src/lib/aedParse.ts` | Reads the AED line description: model, year, serials, battery/pads expiry; the five extras. |
| `src/lib/confetti.ts` | `celebrate()` (Custom Shapes, Training completed) and `fireworks()` (Certificates Generated); loads `canvas-confetti` on demand. |
| `src/components/FollowUps.tsx` | Board page: column window (◀ ▶ / keys / swipe, fit to screen), columns + customer boxes, F / R toggles, Clear logs, **Board** switch (`boardsFor`), card borders per board. |
| `src/components/followups/CardModal.tsx` | Training card modal, merge view, schedule (dates, trainers, Name), Potential add modal, shared modal pieces (exported: sections, `NotesPanel`, `PaymentsLink`, `Shell`, `Header`, `ChangeLog`…). |
| `src/components/followups/DaysPicker.tsx` / `DateFilter.tsx` | Multi-day calendar picker / the board's date Filter. |
| `src/components/followups/FulfillmentModal.tsx` | Fulfillment card modal: the training card's sections; `FulfilActions` under the Training box; opens on the reply when starred. |
| `src/components/followups/FulfilCerts.tsx` | Fulfillment actions + popups: Send Gratitude Email, reply (sandboxed), Generate Certificate (preview, flower loader, download), Connect sheet, Upload designs, In process / On hold, Sent to Logistics. |
| `src/lib/gratitudeReplies.ts` · `src/lib/zohoSheet.ts` · `src/lib/certificates.ts` · `src/lib/certPdf.ts` · `src/lib/certBackground.ts` · `src/lib/fulfilServer.ts` · `src/lib/zohoOAuth.ts` | Reply check + filing (hourly) · master sheet client · numbering / names / designs · PDF maker (browser) · template → blank background (as the certificate generator) · server-side card rebuild + server events · Zoho code→token helper. |
| `src/app/api/{mail/fulfil,certificates,certificates/designs,sheet}/route.ts` | Gratitude email (preview / send / test / read reply) · sheet preview + append · designs (get / upload) · sheet connect + check. |
| `src/components/followups/AedModal.tsx` | AedSmartx card modal (delivery, schedule date+time, notes, item description, resale); exports `AedNotesSection`, `AedDocsSection`, `ItemDescriptionSection` (reused by Logistics). |
| `src/components/followups/MembersScreen.tsx` | Sign-in card (names, PIN, Admin, + Add new member). |
| `src/components/AppShell.tsx` | Shell, sidebar (hide to rail), global sign-in gate, `MemberPill`, `PageHeader`, **SyncPanel** (`useZohoSync`: heartbeat, Sync now, Last / Next sync). |
| `src/lib/store.tsx` / `src/app/api/store/route.ts` | Shared team data (pull 15 s + on tab focus, diff push; `ZOHO_SYNCED` event) / server stamping. |
| `src/lib/auth.ts`, `src/lib/pins.ts`, `src/lib/session.tsx`, `src/app/api/members/*` | Sign-in, PINs, cookie, session. |
| `src/app/api/{pipeline,aed,trainings,zoho/meta,zoho/sync,cron/sync,store/clear-logs}/route.ts` | API routes (`zoho/sync`: GET heartbeat, POST Sync now). |
| `.github/workflows/zoho-sync.yml` | Hourly GitHub Actions call to `/api/cron/sync` (needs the `CRON_SECRET` repo secret). |
| `src/lib/cachedRead.ts` | Session 16: whole-collection reads that download only when the collection changed (Mongo-side fingerprint) — the free cluster's transfer limit. |
| `src/components/reports/MyDashboard.tsx`, `src/lib/analytics/layout.ts`, `src/app/api/analytics/prefs/route.ts` | Session 16: My dashboard (Customise popup, layouts, starting layout). |
| `src/components/reports/indiaMap.ts`, `public/maps/` | Session 16: India state map (outline + licence note). |

---

## 4. Business rules (authoritative)

### Training follow-ups board (columns)
**Leads → Quotations → Performa invoice → Training scheduled → Training completed → Invoice sent → Payment received → Deal lost → Potential training**
- Leads = every active Zoho customer (not vendors). Documents from the start of the **previous** fiscal year (now 1 Apr 2025).
  Tracked training items: `Fire Safety Evacuation Training and Drill`, `THCAS BLS Training 2025 (I)`, `THCAS CPR Training 2026 (I)`,
  `THCAS First Aid Training (I)`. Sales orders are this org's **Performa Invoices** (`Performa-25-…`).
- **Aliases go by the customer name** (session 4): an alias added or removed on any card — any board — shows on every card of
  every Zoho customer with the **same name** (case, spaces, punctuation ignored; Zoho has duplicates, e.g. two "Chalet Hotels
  Limited" records). "Chalet Hotel Limited" (singular) or "… Pune" are different names and don't get it. `customerAliases`,
  `cardCustomers`, `customerNameKeys` in pipeline.ts; new alias events carry `ref` = contact id. Search finds them all by alias.
- **Customer name is locked** (session 5, owner: "it's their identity that connects them to Zoho"): shown read-only with a
  lock in Edit (*From Zoho Books — can't be changed. Add an alias instead.*); the server refuses `set_name`; old renames no
  longer apply. Change names in Zoho Books.
- **Contact numbers and emails go by customer name** (session 5): added or removed with Edit on any card, on any board, they
  show on (or leave) every card under that customer name — incl. the AedSmartx modal and Priyanka's Contacted list.
- **One modal for every phase**: customer name (read-only) + aliases, emails, contact numbers (mandatory; tagged by phase), type
  (`cf_type`), sector (`cf_sector`), created in Zoho, phase-aware sales person, locked IDs & dates with Zoho links, training block,
  Notes, Merged, Payment line (invoice/payment cards), and the **Changes** panel (Revert on your own entries; Admin on all).
  Edit and Delete.
- **Flags (red F) and merges** — forward only, each a revertable event; the target absorbs the earlier card's identity:
  Lead ↔ Quote (same customer) · Quote ↔ PI (**only** the PI's `reference_number` citing the quote) · Lead ↔ PI (PI citing no synced
  quote) · Completed training ↔ Invoice (invoice reference cites the PI) · Invoice ↔ Payment (payment applied to that invoice) —
  **step by step**: an invoice joins its payment only after (or together with — *Merge PI → Invoice → Payment Received*) its
  completed training; out-of-order merges are ignored and shown *Not applied*.
- **Instalments (Invoice ↔ Payment received):** every payment is pulled, but an invoice is flagged with its payments **only once
  the whole sum matches: payments + TDS withheld = invoice total** (`receivedOn` / `sumMatches`; invoice cards carry `received`
  and `paidInFull`). TDS counts because Zoho counts it — 32 of 43 paid training invoices carry TDS (`tax_amount_withheld` on
  each payment row → `ZohoPayment.tdsWithheld`); on 6 Oct the rule agreed with Zoho's balance on all 43. A write-off or credit
  note (none so far) would keep an invoice waiting.
  Until then each payment card waits in Payment received with *Not linked yet — part paid, ₹x of ₹y received, ₹z still due*,
  and the invoice shows *Part paid · Overdue/Due…*. Then **all its payments flag together**; one merge (invoice → newest
  payment, button *Merge Invoice → Payment Received (n payments)*) folds every other payment of that invoice into the same card
  (computed, not events — reverting the one merge separates them). The card shows the total and *n payments*; the modal's
  Payment section says *Received ₹… + TDS ₹… in n payments · Show all PRs* (small window: each PR with its TDS, received of
  total, *Paid in full* or ₹… still due).
  A merge made while part paid waits (*Not applied yet*) and applies by itself once fully paid.
- **Merge view**: one panel per phase; quotations newest first with a **NEW** tag; a quotation and PI only ever show as a
  referenced pair (the PI panel hides when no PI cites the selected quote; clicking either chip switches its partner).
- **Since 15 Oct (session 10):** the schedule popups ask for the **Certificate location name** (per training: Same as
  original / Used before / Aliases / + New location) and the **Concerned person's email** (per training, pre-filled with
  the customer's latest) — both required, button "Location & email"; plus the optional **Concerned person's name**
  (customer-wide). Aliases and the concerned name can be edited any time on any board (Customer → *Aliases & contact
  person*). An alias is anything the team calls the customer (a person, a hotel, a short name); the concerned name is
  only a person. The rule text below is the older version.
- **Training**: unflagged quote/PI can be scheduled — with dates, trainers, the **alias for certificates** (*Same as original*, an alias, or *+ Add alias…*, which also adds the alias to the customer; printed as the certificate location) and the **concerned person's email** (used for the gratitude email and the participant list) — both per customer name, latest wins, **both mandatory since session 8** (red *; Schedule / Postpone / Change date and the *Ready for training* popup stay disabled until an alias — *Same as original* counts — and a valid email are chosen; the email dropdown has no *Not set*; a customer who never chose an alias starts at *Select…*, because an explicit *Same as original* is now kept as "" in `customerCert`), changeable later with *Change* under the head-count (`655daf0`; older trainings used `underName`, "Under name: …"); once dated: **Change date** (a correction, earlier or later — event `mode: "change"`, label unchanged, log "Training date changed from … to …") / **Postpone** / **To be decided** / **Training completed** (both boards); merged PI pops *Ready for training*. **Several days** per training
  (`DaysPicker.tsx`: click days one by one, drag or Shift-click for a range; shown as "3–6 Oct, 12 Oct 2026").
  Needs ≥1 **trainer** (Shikha Dixit, Ashish Dalal, Sumit A Shah, or **External trainer** — any typed name; names used
  before on any card come back as suggestions, derived from the change log). A trainer can't be on two trainings on one day. Scheduled / Postponed / To be decided; green border,
  red for TBD. A quote can be scheduled directly but **Training completed is locked until its PI exists** (*PI required* note,
  *PI needed* on the card) — completions recorded on a quote are ignored. **Past dates are temporarily allowed**
  (`ALLOW_PAST_TRAINING_DATES = true` in CardModal.tsx — turn off when the owner says the back-fill is done).
- **Invoices / payments** show their payment status: blue *Due in N days*, red *Overdue by N days*, **yellow *Part paid · …***, green *Paid*; border to match.
- **Deal lost**: quotations declined in Zoho move here for good (note links to the quote in Zoho).
- **Potential training**: **+** opens a Leads-style modal (search Zoho customers, optional **month or exact date**). Acts like a lead:
  flagged by a new quotation (dated on/after it was added); *Choose & merge* lists all the customer's quotations in the column; merging
  from a potential card only asks for the quotation (no PI step). Survives Clear logs.
- **Notes** (above Merged): the board's own warnings (PI missing, Deal lost, Not linked yet), then the team's notes — *+ Add a
  note* / *All notes* window, author (or Admin) can remove (`add_note` events). Notes typed on a lead or quote carry over when
  it's merged. An empty Notes section says *No notes yet* on its title line (one row, all boards).
- **Celebrations**: *Training completed* (training + AedSmartx boards) fires Magic UI's **Custom Shapes** confetti from the button;
  *Certificates Generated* (Fulfillment) fires **Fireworks** (~4 s). Both show even when Windows animation effects are off
  (the owner asked to override reduced motion).
- **Delete** a document card → hidden, customer back in Leads. Leads can't be deleted.
- **Clear logs** (Admin only, PIN): Everything / One customer / One deal cycle. Since session 5 it works on **the board that's
  open** (its cards only — e.g. an AedSmartx invoice like 2026-01-442 is found on AedSmartx, and clearing it leaves the
  training card's log alone; One customer on AedSmartx also clears `aedcustomer:` entries). Only cards with changes are listed.
  *Everything* still clears every board. Clearing an AED card also clears its sent-email count (next email = First contact again).
  **Since session 6 (end; not pushed when this was written):** the popup **opens on *One deal cycle*** (it used to open on
  *Everything* — how both accidents happened), and *Everything* shows a red warning and needs **"Confirm" typed** (any case)
  before **Clear all logs** enables; the server refuses an everything-clear without `confirm: "confirm"` too. To **undo a
  clear**: copy the batch back from `cardEventsArchive` (`clearedAt` = the batch) with `_id = eventId`, dropping
  `eventId/clearedAt/clearedBy/clearedScope`; skip entries the team has redone since (same kind + cardIds + value) — see §5 #146.
- **Completed on invoice date** (session 7, for trainings from before the dashboard): an **invoice card dated up to
  `BACKFILL_UNTIL` (2026-07-31)** whose training was never marked shows *"Trained before the dashboard?"* + **Completed on
  invoice date** → popup (date fixed to the invoice date, trainers or **Not recorded**) → `set_training_date` (value = invoice
  date, `mode: "invoice"`) + `complete_training` (`mode: "invoice"`) on `CardView.backfill.cardId`: the invoice's **PI**
  when it is on the board (even while flagged with its quote / lead — all 27 such PIs were), else the **invoice itself**.
  Not offered when that card already has a schedule. Then it **merges on** (owner, #168): PI → Invoice, and Invoice → the newest
  payment of that invoice when there is one (instalments fold in; part paid waits) — the deal ends in Payment Received (or
  Invoice sent). Downstream: Fulfillment and Logistics take the
  invoice as the training's document when there's no PI (`docOf` / holders: pi ?? quote ?? invoice), and a payment may merge
  with an invoice that holds its own completed training. Undo via the toast / Revert (cascade reverts the completion).
- **Filter** (next to *Show deleted*, both boards; `DateFilter.tsx`): one or several months, or a from–to range. Each card is
  matched on the date it shows — training days once scheduled, else quote/PI/invoice/payment date, expected date (Potential),
  created date (Leads). Not saved; header counts follow the filter.

### Fulfillment board (Shreya — certificates)
**Training Completed → Gratitude Email Sent → Certificates Generated → Sent to Logistics** (session 6; code details §3
"Fulfillment"). Who: Shreya (Fulfillment only) and Ashish / Shikha / Sumit / Admin via the Board switch.
- Built from the training board (`buildFulfillmentBoard`): **every training marked completed** — still in Training completed,
  or since merged on into an invoice / payment (payment status doesn't matter) — as a one-to-one copy of that card, incl. the
  **alias for certificates** and **concerned email** (shown on the card and under the head-count in the Training box, with
  Change). Card id `fulfil:<pi card id>` (or the quote's, if the PI was skipped), so it stays put as the deal moves on.
- Everything happens in a **Certificates** block **under the Training box** (`FulfilActions`): the step's main button on the
  title row, one line per detail — so the card fits at 1728×958 without scrolling (measured 0 px on every stage).
- **1. Training Completed** (plain border): **Send Gratitude Email** → popup like AedSmartx (From learn@, To = the concerned
  email from scheduling with the same dropdown to change it, Subject, body, *Send a test to*) → **Send** (once, no reminders)
  → card moves to column 2. **Mark as Completed** (session 7, next to it, every card — owner: "treat it like normal cards"):
  for trainings whose certificates were made and sent before the dashboard → confirm popup → `set_fulfillment` value
  `logistics`, **`mode: "done"`** → straight to **Sent to Logistics**, where Arti completes them as usual (owner: "she will
  push these to complete too"). Log: "Marked as completed — done before the dashboard"; the card's Certificates block shows
  "Done — certificates made before the dashboard" (`FulfilInfo.doneEarlier`). Undo as usual.
- **Have a list? Click here to Generate Certificates** (session 8, Training Completed cards, `List` row of the Certificates
  block): the same Generate popup (names per day, design, preview, Generate, Download) without any gratitude email; Download
  moves the card straight to **Certificates Generated** (`set_fulfillment generated`, `mode: "list"`, log "Certificates made
  from a list already at hand (no gratitude email)", fireworks; the move is optimistic — no reload). The route accepts
  Training Completed cards; the header tracker shows the email step struck through (skipped).
- **Generate popup (session 9):** the design pre-picked by `designFor` — **BLS training → Basic Life Support, anything
  else → CPR, AED & First Aid** (was: First Aid → fa, else bls) — glows gold (`.glow-gold`, tokens `--gold` / `--gold-glow`)
  with a "Suggested" tag; the facts strip shows **Training: <training name(s)>** (the sheet's COURSE column and the printed
  course still come from the design); Admin sees **Replace designs** (opens the existing `UploadDesigns` popup; converts
  Photoedit templates on upload). Replacing a design also changes *Download again* of older batches.
- **Look (session 8):** board cards are `FulfilItem` (FollowUps.tsx): document + training day, training, "n people ·
  trainers · Alias …", and a state pill (`fulfilState` / `StatePill` in FulfilCerts.tsx — the one wording for board and
  card); no "Completed" chip. The card modal header carries a **4-step tracker** (`FulfilSteps`, hidden below lg); the
  Certificates block has a plain "Certificates" title, wider labels, and no pill (the rows say it). Columns have `min-w-0`
  (a long email no longer pushes the modal past a phone screen). Every stage measured 0 px overflow at 1728×958.
- **2. Gratitude Email Sent** (**blue** border, *Email Sent, Awaiting Reply*): the hourly check finds replies → **★ at the
  top middle of the card** + *Reply received*. Opening a starred card shows the reply first: **Open in Zoho Mail** (clears the
  ★; a newer reply brings it back) / **Close**. The block shows "Email sent to … · when", "n replies · last from … · Show
  reply". **Generate Certificate** → names → design → preview (sheet's last rows + new rows) → Generate (appended to the master
  sheet) → flower loader → **Download** → column 3 (fireworks). Adding the list ends the ★ for good. Cards moved to the old
  *Process on hold* / *List Received* before 10 Oct show here as "List received earlier" (no email from the dashboard; 3 + 6
  such cards on 10 Oct). If the move to column 3 is undone after rows went to the sheet, the card says so and tells her to
  **check the sheet before adding the list again** (undo never deletes sheet rows — owner's choice).
- **3. Certificates Generated**: radio **In process** (default, **green**) / **On hold** (**yellow**); **Sent to Logistics**
  (greyed while On hold) → column 4; *Download again* rebuilds the same PDF (no new rows). The old "Also send to Logistics?"
  popup and *Work in Progress* are gone.
- **4. Sent to Logistics** (green): Arti's Logistics board picks it up (unchanged). *Download again* still there.
- Order: every column by **training date, latest first** (multi-day = last day), then customer name. The Payment section sits
  in whichever column of the modal is shorter.
- Header counts: "n training completed · n gratitude email sent · n certificates generated · n sent to logistics".

### Logistics board (Arti) — `src/lib/logistics.ts`, `src/components/followups/LogisticsModal.tsx`
**AED Delivered Status → Sent to Logistics → Payment Received → Packages → Shipments → Received by Client**
- **AED Delivered Status**: every AED invoice since 1 Sept (the AedSmartx cards, same `set_delivered` mark — Priyanka sees it).
  Only *Mark as delivered* / *Undo delivered*; after marking, a popup offers **Hide card** (`logi_hide` on `aed:<id>`).
  **Unhide cards (n)** (board toolbar) shows hidden cards dimmed; open one → *Unhide* (= revert the hide). Yellow = not
  delivered, green = delivered, **blue = Priyanka moved it on** (scheduled / completed / not required) — the modal says
  *Moved by <name>* · where to. Its Changes panel shows only delivery, hide and notes. AED cards stop here.
- **Sent to Logistics**: Fulfillment cards at *Sent to Logistics*, labelled by PI; card id `logi:<pi or quote card id>`.
  **Flagged** with its payment card once that exists → green border, *Please Merge to Payment* → *Merge & move to Payment
  Received* (event `logi_merge`, cardIds `[logi:<doc>, logipay:<payment card id>]`). Otherwise yellow, *Awaiting Payment* (the
  modal says why: part paid / not paid / no invoice).
- **Payment Received**: only training-board payment cards **merged with their invoice** (so paid in full; instalments are one
  card — checked again with payments + TDS = total). Matched to certificates by the PI in the payment's merge chain. Not merged
  yet: flagged with its STL card (green, *Certificates Received, Merge Required*), or yellow *Waiting for Certificates* (the
  modal shows the Fulfillment stage). Merged card modal: training,
  alias, people, **Ship to** (invoice `shipping_address`, new `ZohoInvoice.shipTo` / `shipPhone`), payment(s), documents; above
  Merged: ☐ *Ready for Packaging?* + *Confirm* (greyed until ticked) → Packages.
- **Packages**: *Packaging in Process* (green) / *On hold* (yellow) / *Ready to Dispatch* (→ Shipments).
- **Shipments**: *Dispatched* (green) / *On hold* (yellow) + *Confirm* (greyed until a choice). Opening a Dispatched card asks
  **"Has the shipment reached the client?"** — *Yes* → Received by Client, green, **confetti** (`confettiPop`); or an
  *expected date* → Received by Client, yellow, *Expected <date>*; opening it asks again; *Reached* button → green + confetti.
- Steps are `set_logistics` events on `logi:<doc>` (values packages, pack_process, pack_hold, shipments, ship_dispatched,
  ship_hold, `expected:YYYY-MM-DD`, received). **Undo runs forward** (`cascade.ts`, like every board): reverting a step (or the
  merge) also reverts every later step of that card; reverting *delivered* also unhides. If Shreya moves certificates back or a
  payment is unmerged on the training board, the merge simply stops applying (nothing is reverted across boards).
- Columns ordered by training date, latest first. Notes on logistics cards are their own plus the training card's.

### AedSmartx Training board
**Invoices sent → Contacted → Training scheduled → Training completed → Training not required** (purple, session 5)
- **Contacted** (session 5, `AedContacted.tsx`): once delivered, the card offers **In process** (→ Contacted, blue border) next to
  *Schedule training* (works from either column; scheduling moves the card on and skips Contacted). Section under Training:
  - **Last contacted** (number, person, when — any invoice of the customer) and a **Calls** counter for this invoice; pick the
    number called (radio) → **Log call**; **+ Add contact** (name optional) → popup *"Remove the non-concerned person's contact
    details?"* **Yes, remove / Keep it** (about the previously selected number); each number has *Remove*. Removing only hides
    it on this board (Zoho keeps it).
  - **Email**: the current email with a yellow flag *"Is this the concerned person's email? You might want to change it."* →
    **Same email** / **Change** (change asks whether to remove the old one). **Send email · <step>** is enabled once checked.
  - **Send email** opens a preview (From hello@thinkhealth.in, To, Subject *Invoice# <no.> Request for Details for Client
    Onboarding - AED Smartx*, body) → **Send**. Email 1 = first contact, 2 = 1st reminder, 3+ = 2nd reminder (repeats), sent as
    replies in the first email's thread with the earlier emails quoted. **Send a test to** = same email, *[TEST]*, uncounted.
  - Card tile in Contacted: *n calls · last <date, time>* / *n emails · last <date, time>*. *All calls & emails* = full list.
  - **Template choice (session 9):** the Send email popup has a **Template** dropdown (every step of Mongo `aed_onboarding`,
    "(next)" marks the next in line, which is the default). Any template after the first email goes as a reply in the
    thread ("Re:"); a first email never has "Re:". Route: GET `&template=n`, POST `{template, count}` (count = emails
    already sent → 409 if someone else just sent one); old tabs' `{step}` still accepted. `aed_email` now stores `subject`.
  - **★ on replies (session 9):** `checkAedReplies()` (`src/lib/aedReplies.ts`) runs in every `runSync` next to the
    gratitude check (own try/catch → Sync log `aedReplies` / `aedMailError`): reads hello@'s newest 200 Inbox + Sent, matches
    by thread or subject (minus Re:/Fwd:), after the email was sent, not from @thinkhealth.in → `aed_reply` (server-only)
    on `aed:<id>`. ★ on the tile until **Open in Zoho Mail** (`aed_mail_opened`); a starred card opens on the reply
    (`ReplyView`, shared with Shreya's popup; body via `GET /api/mail/aed?card=&reply=`); "n replies · Show reply" in
    Contacted, or as a strip once the card moved on. **hello@ must be reconnected once by Admin** (Connect popup — the
    scope now includes `ZohoMail.folders.ALL`, which hello@'s 8 Oct connection lacks); until then the Sync log shows
    "AedSmartx replies not checked" with the Zoho error.
  - Numbers / emails / last call that Priyanka adds are **per customer name, AedSmartx board only** (owner: "strictly her
    dashboard"; Admin/Sumit/Shikha/Ashish see them there). Logistics shows the AED card as *Moved by Priyanka · Contacted*.
  - Undo runs forward: reverting delivered also reverts In process; reverting In process reverts later steps; calls and emails stay.
- Who: **Priyanka** sees only this board; **Sumit, Shikha, Ashish and Admin** open it with the **Board** switch. Arti now
  marks deliveries from the Logistics board. Everyone else: training board.
- Cards = invoices from **1 Sept 2026** (`AED_SINCE`) with an item whose Item Identifier is **All AEDs**, excluding the AED trainers
  and *AED Rental* (`AED_EXCLUDED`). "Philips FRX AED 861304 with Child Key" is one AED with the child key included.
- Modal: Customer; Contact (number = invoice **ship-to phone**, else the customer's numbers); Notes (clickable invoice, latest note,
  *+ Add a note* / *All notes* window — any AED-board user, author can remove); IDs & dates incl. sales person (no payment row);
  **Training** (delivery strip, then *Schedule training* with date **and time**, no trainer; *Training not required*; later Postpone /
  To be decided / Training completed); **Item description** (model, year, serials + total with a mismatch warning, battery & pads
  expiry, five extras ticked from the description or separate items: SmartX, Fast Response Kit, wall cabinet, 3D signage,
  infant/child key); **Mark for resale** (this invoice / whole customer is a Reseller → Training not required, now and later).
- **Delivered**: marked by **Arti (from Logistics), Shikha, Sumit, Ashish and Admin** (`canMarkDelivered` in roles.ts) —
  **not Priyanka**; undo only by whoever marked it (or Admin). **Schedule training is locked until the AED is delivered** (first
  schedule and from To be decided); *Training not required* stays available. Not delivered → yellow border + *Not delivered yet*;
  delivered → green + *Ready for Scheduling* (replaces the paid/due chip on AED cards). Green **R n** next to a column name shows
  only ready cards (not Contacted ones). (`isDeliveryOnly` in AedModal is now unused in practice — Arti no longer opens AedSmartx.)
- **Training not required** is **purple** (session 5): column header, card border + chip, modal training box and button, and
  the resale / Reseller tick boxes (token `--purple` / `--purple-bg`, light and dark).

### Overview, Calendar, ticker (session 8) — from the boards
- **Session 10 maths fixes (`f642de7`):** revenue change = this month so far vs **the same days of last month**
  (`revenueBetween`; was part month vs whole month: −59 % → really −3 % on 17 Oct); ahead / behind in **whole trainings
  and people** (`pace` rounds the expected count); `upcoming(…, 15)` = exactly 15 days incl. today (was 16); a dated
  training whose last day passed without *Training completed* is **`unmarked`** ("n to mark completed"), not
  scheduled, and gets a ticker item **"Mark completed"** (high after 3 days); `boardMonthSeries(…, since)` starts
  Priyanka's trend in Sept; trend table shows "–" for future months and "so far" for the current one; ticker "days left"
  counts today. Open: the team's year tile (21 / 120, "Behind by 45") is right maths but most pre-October trainings were
  never entered — owner to choose back-fill vs. counting from the dashboard's start (MONDAY-PLAN.md §2).
- `/api/trainings` also returns **`board`** (Training board) and **`aedBoard`** (AedSmartx) as `BoardTraining[]` + `aedWaiting`,
  built on the server (`boardTrainings` / `boardsNow` in fulfilServer.ts: Zoho copy + change log, as the boards do): **one per
  deal** (its latest live card, multi-day = one), dates, trainers, people (= No. of People; AED: 0), alias, status. The store
  reloads it 3 s after any team change (and every 5 min / after a Zoho sync).
- **Targets** (`kpi.ts`): 10 trainings and **300 people** a month, 120 and **3000** a fiscal year (Apr–Mar); only trainings
  marked **completed** count, in the month of their **last** training day; dated ones not completed show as "n scheduled" /
  "n more in scheduled trainings". Revenue stays from the Zoho invoices. Tiles: Month · Year (trainings + people meters) ·
  Revenue · **Coming up (next 15 days)**. Trend chart + table + "Completed by type / client / trainer" from the board.
  "Needs attention" (legacy follow-ups) is now **Upcoming trainings** (next 15 days).
- **Priyanka** (AedSmartx only) gets her own Overview: AED trainings this month / year against **her targets: 5 a month,
  60 a fiscal year** (session 9, `AED_TARGETS` in kpi.ts; no people target — AED trainings record no head-count), AED
  invoices without a date, coming up, her trend (Target 5 line); no Pipeline card. AED trainings never count toward the
  team targets. `boardMonth/boardYear(list, today, targets: Targets = TEAM_TARGETS)`. Her **year counts from 1 Sept**
  (`AED_TARGETS.since`, = `AED_SINCE`; owner OK'd): FY 2026-27 target = 7/12 of 60 = **35**, tile "FY 2026-27 · from Sept"
  (was "4 / 60, Behind by 28"; now "4 / 35, Behind by 3.3" on 14 Oct). From FY 2027-28 it is the full 60.
- **Calendar**: rebuilt in session 11 — see §3 "Calendar & reminders" (own calendar per member, colours per person,
  training card, + New, popups). The **team's year counts from Oct 2026** (`TEAM_TARGETS.since`, owner 19 Oct: every
  earlier training invoice was already on the board, 21 = 21) → FY 2026-27: 60 trainings / 1,500 people, tile "· from Oct";
  the trend chart still shows Apr–Mar; the full 120 / 3000 from FY 2027-28.
- **Ticker**: upcoming trainings first (next **15** days, soonest first: Today / Tomorrow / "Sun, 18 Oct", day n of m, people,
  trainers), then overdue invoices, renewals, high calendar entries, pace (trainings + people), news. The legacy follow-up
  items ("Payment follow-up … · 35d late", "Chase quote …") and the sidebar's red follow-ups count are gone. Who sees what:
  Training-board trainings everyone but Priyanka; AED trainings members with AedSmartx; money / pace members with Training.
- **Session 12 (`fd2e449`):** meter ticks = "where you should be by today at an even pace" — now labelled **"today"**
  with a hover / focus note (`Meter hint`, `tickHint` in Kpis.tsx). **Revenue forecast** (`src/lib/forecast.ts`,
  `revenueForecast`): this month = invoiced so far + invoiced for later this month + **booked** = this month's board
  trainings still on a `quote:` / `pi:` card, valued at the PI amount (PI open) or the quote amount **only if the quote is
  ≤ 15 days old** (`QUOTE_VALID_DAYS`; owner: quotes expire after 15 days, they make a new one) — `bookedThisMonth` lists
  what was left out and why (expired / part invoiced / no amount); later months = **last year's same month × growth**
  (this FY so far ÷ the same days last year; ~1.03 on 20 Oct → FY ~₹17.6L vs ₹17.1L). `/api/trainings` also returns
  **`lastYear`** (tracked invoices with a training date in the previous FY). Revenue tile: "On this pace" (month end, FY,
  not counted, **See forecast →** = `th:trend-view` event + scroll to `#trend`); trend card: **Trainings | Revenue**
  switch — cumulative SVG (this year solid, projection dashed, last year grey, hover per month), table, method line,
  booked list. Phone: every other month label hidden (`max-sm:invisible`), `min-w-0` on `#trend` (was 26 px overflow).

### Layout preferences (see also §8)
Columns side by side as a sliding window (as many as fit at ≥184 px with full names; ◀ ▶, arrow keys, swipe); board fits the screen
with a 16 px margin; no page or modal scrolling at the owner's 1728×958; hidden scrollbars; sidebar can hide to a rail.

---

## 5. Every prompt the owner sent, and what it did

### Session 1 (24–30 Sept 2026) — building the Follow-ups pipeline
| # | Prompt (paraphrased) | Result |
|---|---|---|
| 1 | "run this locally" | `npm install`, `npm run dev`. |
| 2 | Pasted Zoho + MongoDB values | `.env.local` created. |
| 3 | Follow-ups schema: LEADS … PAYMENT RECEIVED | Asked 3 questions (one row per engagement, leads in-app, PI = sales orders); first table version. |
| 4 | "act as Google's front-end developer, leads are the clients" | Kanban board. |
| 5–7 | No horizontal scroll; keep columns; leads = all active Zoho customers, paginate | 7-column grid, leads from Zoho. |
| 8 | "what is this 8254 / 12359" | Duplicate-lead bug fixed (deterministic ids, dedupe). |
| 9–10 | Check active customer count / status | Vendor leak found later (#15). |
| 11–12 | Column-specific scrolling, no scrollbars | Independent column scroll; `.no-scrollbar`. |
| 13–14 | "run it locally", "push it to github" | Commit `5f25573`. |
| 15 | Phase 1+2 spec (members, one modal, change log + revert, aliases, tagged contacts, F flag, merge/unmerge) | Built; vendor filter fix. Commit `ab28adb`. |
| 16 | Phase 3: PIs, Lead→Quote→PI merge, modal redesign, Zoho-removal notices, last 2 fiscal years, fit screen | Built. |
| 17 | Link only via reference IDs; customer boxes; Flagged toggle | Built. |
| 18 | Phase 4: schedule training, ready popup, postpone/TBD, colours | Built. |
| 19 | "clear all the logs" | 26 events deleted after confirmation. |
| 20–24 | Postpone rules; schedule from quotations; Notes/Merged on left; "PI not applicable" wording; no inner scroll | Built. |
| 25 | Delete → back to Leads; full reset + resync; PI-missing note | Done (3939 customers = 3939 leads). |
| 26–27 | Invoice phase; Payment received phase | Built (`/invoices/{id}/payments`). |
| 28 | "bundle my prompts… full handoff" | First HANDOFF.md. Phases 3–7 committed as `a45b991`. |

### Session 2 (30 Sept – 5 Oct 2026) — new columns, sign-in, AedSmartx board, sync redesign, going live
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 29 | "Read HANDOFF.md first", "run it" | Summary; dev server. |
| 30 | ◀ ▶ triangles to move the board; **Deal lost** column for declined quotations | 8th column; sliding window. |
| 31 | Deal lost note: "declined in Zoho Books. Please click <quote no.>…" | Done. |
| 32 | **Clear logs** button left of the name pill, locked by a PIN | Server-checked PIN, archive to `cardEventsArchive`. |
| 33 | LAN sharing link | `http://192.168.1.69:3000` (already allowed in `next.config.ts`). |
| 34 | Select **trainers** (Shikha, Ashish, Sumit) when scheduling; no double-booking a date | Trainer picker + busy check. |
| 35 | Invoice → Payment shouldn't merge before training completed (sagealpha) | Step-by-step rule; out-of-order merges ignored. |
| 36 | Allow merging straight through to Payment received | *Merge PI → Invoice → Payment Received*. |
| 37 | Hide sidebar with X; **Potential training** column; fit any device ("enterprise grade") | Rail sidebar; 9 columns; responsive window, keys, swipe. |
| 38 | "bottom is not visible, fit to screen" | 16 px bottom margin everywhere. |
| 39 | "push it to github" | `59512cc` (first attempt blocked: a PIN had been written into HANDOFF.md — removed). |
| 40 | Potential training: **+** to add a customer (search Zoho customers, vague date), merges like a lead | Built. |
| 41 | Lock *Training completed* until a PI exists; remove "PI not applicable" | Built. |
| 42 | When merging a potential lead, show all the customer's quotes to choose from | *Choose & merge*. |
| 43 | "only the option to select quotation is enough" (no PI step) + "then push" | Built; `21208ce`. |
| 44 | "run the server" | Dev server. |
| 45 | **PINs** for Shikha, Ashish, Sumit and Admin (values given in chat — never stored in files) | Hashed PINs, Admin sign-in, admin-gated new members. |
| 46 | Stay signed in until sign out; only Admin clears logs — all / one customer / one cycle | Session token; scoped Clear logs. |
| 47 | **NEW** tag on the newest quote in the merge view | Done. |
| 48 | Quote and PI must only show as a pair (owner asked me to restate my understanding twice, then "go ahead") | Pairing by reference. |
| 49 | Show invoice due status like Zoho (overdue red / due blue / paid green), border to match, payment date in modal | Built. |
| 50 | "push it to github" | `69fffdb`. |
| 51 | "local sharing link" | LAN link. |
| 52 | Temporarily allow **old training dates** to back-fill data; push | `ALLOW_PAST_TRAINING_DATES`; `ef54af8`. |
| 53 | "run this, my colleague wants to see on LAN", "run it locally" | Dev server + LAN link. |
| 54 | **AedSmartx Training board** for Priyanka (AED invoices by Item Identifier *All AEDs*, ship-to phone, item description parsing, extras, schedule date+time, Training not required, Sumit's switch) — correction mid-way: "only this fiscal year (from 1 Apr 2026)" | Built; parser tested on 45 real descriptions. |
| 55 | Child-key composite = one AED; exclude trainers + AED Rental; fix squeezed "Add" button; *Customer is a Reseller* | Built. |
| 56 | Mark the whole customer **or** a single invoice for resale | Two tick-boxes. |
| 57 | Remove the slide buttons on the AED board → "revert it" | Removed, then restored. |
| 58 | "whenever I refresh, I can't scroll or click" (AED board) | Bug: column offset went negative after refresh → columns `inert`; clamped at 0. |
| 59 | AED invoices from **this September** | `AED_SINCE` = 1 Sept 2026. |
| 60 | **Delivered** option (only **Arti Sirohi**, who gets the AED board); green *Ready for Scheduling* / yellow *Not delivered yet*; green **R** toggle | Built. |
| 61 | "push it to github", "run the server" | `d73b5c4`. |
| 62 | "in what format is the data saved?" (thinking of going live) | Explained: Zoho data fetched live (then), team actions as small change events in Mongo; showed real records. |
| 63 | Potential training: allow an **exact date**, not just a month; push | Month / Exact date toggle; `a7e86f2`. |
| 64 | "best approach for serverless / Zoho budget — act as a senior engineer" | Recommended: lock APIs, Zoho copy in Mongo + one shared sync + budget, sync only changes. |
| 65 | "go with the recommended plan" | Built all three; outputs identical to before; incremental sync = 4 calls. |
| 66 | One **global sign-in** when opening the site; Dashboard is the landing page; requires PIN | Full-page sign-in. |
| 67 | Sign-out / switch available on all pages | Name pill on every page. |
| 68 | Sync Zoho **every hour, 9 am–7 pm**, Mongo updated right after, only changes (asked my understanding; answered: **no Sunday**, last sync **7 pm**) | Hourly slots Mon–Sat; full checks 9 am & 2 pm. |
| 69 | "push it to github" | `89daa16`. |
| 70 | Priyanka can **add notes** on AED cards | Notes window; latest note on the card. |
| 71 | "make it live" — chose **Vercel**, and **fix the who-made-the-change gap first** | Server-stamped change log (tested on a throwaway DB); `vercel.json` cron; `025e1aa`. |
| 72 | "is it up to date on github?" | Yes (`025e1aa`). |
| 73 | Asked for a `CRON_SECRET` string; MongoDB Atlas "what do I do here?"; "we haven't set up a database" | Gave a random secret; walked through IP access; found the app uses **Cluster0**, not the owner's "Directory" cluster; a colleague added `0.0.0.0/0`. |
| 74 | Shared the live URL | Verified read-only: pages, DB, 401s, signed-in counts, cron secret. |
| 75 | "write a handoff for next session, include my prompts and what changes they made" | This file. |

### Session 3, day 1 (5 Oct 2026)
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 76 | "Read HANDOFF.md first … don't write test data … don't push unless I ask; tell me where things stand" | Summary of the live state. |
| 77 | Training dates: pick **several days** in one picker (same day, a range or scattered days); **External trainer** option with any typed name, suggested next time; a **Filter** button next to *Show deleted* — date filter by range, one month or several months | `DaysPicker` (click / drag / Shift-click), external trainers from the change log, `DateFilter`; tested headless with saves blocked. |
| 78 | "push to github" | `d68e636`. |
| 79 | **Notes** on training-board cards, just above Merged, like the AedSmartx ones | Shared `NotesPanel`; notes follow merges; latest note on one line and Unmerge moved into the Merged header so the modal fits. |
| 80 | "push it to github" | `9b091e2`. |
| 81 | Give **Shikha** access to the AedSmartx board | Board switch for Shikha (pushed with #83). |

### Session 3, day 2 (6 Oct 2026)
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 82 | "Zoho sync stopped since yesterday 3 pm — find the underlying issue; auto sync every hour; manual sync button in the left panel above Appearance with **last sync / next sync**; let Admin do everything; give Shikha and Ashish the AedSmartx board" | Cause: automatic syncs relied on `after()` from page visits + one daily Vercel cron; failures were silent (last success Mon 3 pm → Tue 9:19 am; Monday 518 Zoho calls). Fix: heartbeat (`GET /api/zoho/sync`, sync runs inside the request), GitHub Actions hourly (needs `CRON_SECRET` secret), cron route 502 + logged failures, token reuse/401 retry; sidebar SyncPanel; Admin = mark delivered + remove any note; Ashish/Shikha board switch. Verified next day: live auto-sync at 10:00:17. |
| 83 | "just push all to github, I'll have the manual sync button anyway" | `737a021`. |
| 84 | "I just synced, check if anything got pulled" | Sync OK (9:48, 4 calls) — nothing changed in Zoho since 9:19. |
| 85 | "What about payment received no. 1923, why isn't it pulled?" (screenshot; "the invoice is 2026-01-428") | Heartstream paid ₹1,68,757 of ₹1,74,951; a part-paid invoice past due is `overdue` in Zoho, and payments were only read for paid / partially_paid → skipped. Fixed (`payment_made > 0`); #1923 pulled; *Part paid* chip. |
| 86 | "Doesn't that mean another payment received?" → instalments: show part payments, let the invoice pass only when fully paid, merge it with **all** its PRs (n of them), "click to show all PRs" | First built with Zoho's balance; then the owner said "pulled but not merged until the whole payment sum matches" → found 32 of 43 paid invoices carry **TDS** (`tax_amount_withheld`) → rule **payments + TDS = total** (matches Zoho on all 43). Instalment folding, *Show all PRs* window. |
| 87 | "push it to github" | `db7050c`. |
| 88 | Colours: due blue, overdue red, **part paid yellow**, paid green (screenshot) | `DueTone` "part". |
| 89 | **Change date** option (training can happen earlier), next to Postpone / To be decided / Training completed — "make it for both dashboards" | `mode: "change"` keeps the label; both boards. |
| 90 | "push it to github" | `9ea1eab` (with #88). |
| 91 | New user **Shreya**: a **Fulfillment board** (certificates) continuing from Payment received excluding part paid — Payments Done → Certificates Generated → Certificates Sent → Gratitude Email sent, moved by hand; Admin, Sumit, Shikha can open it; push | Built (42 cards then), Board switch for three boards; `2c82854`. Shreya already existed as a member. |
| 92 | "push to github" | Nothing new — already pushed. |
| 93 | When scheduling a merged PI: choose the **name** — alias (add alias) or same as original; show *Under name:* under No. of People when an alias | Name picker (popup + schedule row), new alias saved to the card, `underName`. |
| 94 | "push it to github" | `bfa490d`. |
| 95 | Fulfillment board reworked: **Training Completed** (every completed training, with alias) → **Process on hold** (☐ Awaiting List of Participants; green, "Waiting for List") → **List Received** (☐ List of Names Received; ☐ Work in Progress green, else yellow) → **Certificates Generated** (popup "Also send to Logistics?" Yes / Let me decide) → **Sent to Logistics** (Send to Logistics); choices under Notes, only the current step's; shortcut from step 1 straight to List Received. "Tell me what you understand first" → restated with 4 questions → "go ahead" | Built with the offered defaults: old columns removed; borders as above; *Under name* on cards; no Back button (Undo / revert). Full flow tested with saves blocked. |
| 96 | Pasted Magic UI's **Confetti** docs: "what is this about?" | Explained (shadcn/Magic UI component on `canvas-confetti`; not installed; needs shadcn Button). |
| 97 | Basic confetti when **Training completed** is clicked — training board and AedSmartx, same button | `canvas-confetti` + `src/lib/confetti.ts`; fixed bursting from the corner (button gone by the time the library loads → read its position at click time). |
| 98 | "run it locally so I can see" | Dev server already up: localhost:3000 and 192.168.1.69:3000 (warned it saves to the live DB). |
| 99 | "push it to github" | `cb60030` (Fulfillment rework + confetti). |
| 100 | "Confetti works for me but not on others' PCs — what refresh?"; AedSmartx: only **Arti, Shikha, Sumit, Ashish, Admin** mark delivered; schedule only **after** delivered; *Training not required* still allowed; **Arti can only mark** | Live build checked — had the code: others need Ctrl + Shift + R, or their Windows animations are off. Delivery/schedule rules built; tested per role (stand-in sessions). |
| 101 | "2. override it" (show confetti even with animations off) | Reduced-motion check removed; tested with it emulated. |
| 102 | "push to github" | `2106db5`. |
| 103 | Fulfillment board: default order by **training date** (screenshot) | Every column by training date, latest first. |
| 104 | "push it to github right away" | `53556c5`. |
| 105 | Confetti **fireworks** when *Certificates Generated* is clicked (screenshot) | `fireworks()` (Magic UI Fireworks, ~4 s, both sides). |
| 106 | "Custom Shapes — replace the confetti with this one" | *Training completed* uses Custom Shapes; fireworks unchanged. |
| 107 | "push to github" | `42c1046`. |
| 108 | "Write down all the things we did today in simple words for a message" | Team message (in chat, not a file). |
| 109 | "Write a handoff, include my prompts and outputs for next session" | This update of HANDOFF.md. |

### Session 4 (7 Oct 2026)
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 110 | "Read HANDOFF.md first … tell me where things stand" | Summary. |
| 111 | "Check if syncs are working properly, logs of syncs, data fetched at the correct sync time" | No sync history existed (only latest state + daily call count). Today's 9 am full check ran 9:00:01–9:00:50; Mongo copy compared record by record with live Zoho (82 quotes, 44 PIs, 70 invoices, 43 payment sets, newest 200 customers): **0 differences**. GitHub Actions: only 2 of ~20 scheduled runs fired on 6 Oct (one at 10:52 pm) and both skipped — **`CRON_SECRET` not set**. Repo is **public**. |
| 112 | "Sync logs are necessary; where is Secrets and variables?" | Sync log built (§3), tested on a throwaway DB (`thinkhealth_qa`, dropped). Secrets: repo → Settings tab → Security → Secrets and variables → Actions. |
| 113 | "push it to github" | `abd8b1b` (sync log live). |
| 114 | "How are partially paid payments handled in Payment received?" | Explained (§4 Instalments); live: only Heartstream 2026-01-428 part paid; 5 invoices paid in >1 payment. |
| 115 | New **Logistics** board for Arti (6 phases, merge STL ↔ fully paid payment by PI, Ready for Packaging → Packages → Shipments → Received by Client, confetti on reached, undo cascades forward). Restated with 5 questions; answers: Arti marks AED deliveries only on Logistics; permissions later; column "AED Delivered Status", blue + "Moved by Priyanka" when moved on, hideable; "Waiting for Certificates" cards shown; Reached → green + simple confetti | Built (§4 Logistics board); full flow, cascade, hide/unhide and role views tested on a throwaway copy of live data (dropped). `3b19816`. |
| 116 | Card wording before the merge: STL "Please Merge to Payment" (green) / "Awaiting Payment" (yellow); payment "Certificates Received, Merge Required" (green) / "Waiting for Certificates" (yellow); push | `b65032e`. |
| 117 | **Permissions list** (Priyanka AED minus delivered; Arti Logistics; Shreya Fulfillment; Ashish/Shikha/Sumit all; Admin all + sole clear-logs); "any revert reverts everything after it". Asked 3 questions → everyone reverts their own; global cascade; other boards stop applying rather than revert | `roles.ts` + `cascade.ts` + server enforcement + confirm popup (see §1). Tested: server refusals per member with real session tokens, cascade across merges on the training board, Ashish 4 boards, Priyanka no delivered button. |
| 118 | "Whenever an alias is added, it updates on all the cards" | Aliases made customer-wide; then "I searched sahar, only one Chalet showed — literally all cards under that name" (the change wasn't pushed yet when they tried) → matched by **name** across duplicate Zoho records. Tested on a throwaway copy (search sahar: all 8 Chalet Hotels Limited cards + the 2nd record's lead). |
| 119 | "push it to github" | `b146419` (live after ~75 s). |
| 120 | "Write down the handoff for next session, and a text for messaging everything I did today" | Session 4 handoff; team message given in chat (not a file). |

### Session 5 (8 Oct 2026)
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 121 | "Read the previous handoff" | Summary of where things stand. |
| 122 | Priyanka: new **In process** button (only once ready for scheduling) → new column **Contacted**; modal *Contacted* section under the training date: last contacted number + counter, add another contact (then "Remove non-concerned person's contact details? Yes / Keep it"), kept per customer name only on her dashboard; email with a "might want to change" flag (same / change, remove old?); **Send email** from Zoho Mail (hello@thinkhealth.in) with the first-contact template, then 1st / 2nd reminders as the counter grows; Schedule training still available. Restated with 5 questions → "1) yes 2) email and phone counters separate 3) keep sending the 3rd template, exact count + date/time on the card; skipped if a date is set 4) totally 5) **B** (send via Zoho Mail API) — Shreya will get the same later" | Built (§4 AedSmartx, §3 Zoho Mail). Logic tested on synthetic data; a browser test on a throwaway copy of live data was **blocked by the auto-mode safety classifier** (PII), so no click-through was done. |
| 123 | "run it locally" | Dev server (localhost + LAN). |
| 124 | "Not sure if the Self Client is the same — do I show you the client id?" | Told: never paste secrets in chat — type them only in the Connect popup; fill all three fields. |
| 125 | Screenshot "Connected — emails can be sent now", "what's next" | Added **Send a test** (any address, [TEST], uncounted) so the real card's count isn't spent on a test. |
| 126 | "It's peak, I received the email. Push it" | `4871d3c` (session 4 handoff) + `886bdc2` (Contacted + Zoho Mail). |
| 127 | Clear logs → One deal cycle → "2026-01-442: No match" | Bug: Clear logs only listed Training-board cards. Now the open board's cards. |
| 128 | "push it all" | `a2a2a03`. |
| 129 | A contact number added by editing a card should show up in the modal, immediately; Priyanka should get it too | Bug: AedSmartx Contact section hid edit-added numbers. Numbers / emails now customer-wide on every board and in Contacted; Priyanka's added numbers show in her Contact section; pull every 15 s + on tab focus. |
| 130 | "Make Training not required cards and the whole column purple" | Purple token + column, cards, modal. `e70cbf4`. |
| 131 | "Don't allow anyone to change the customer's name — it's their identity that connects them to Zoho"; "push" | Name read-only, server refuses `set_name`, old renames ignored. `1738416` (live after ~40 s). |
| 132 | "push everything" | Nothing left — already pushed. |
| 133 | "Write me a handoff and the things I did for a message" | This update; team message in chat. |

### Session 6 (10 Oct 2026) — Fulfillment: gratitude email, replies, certificates; Clear logs rescue
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 134 | "Read the existing handoff from prev session" | Summary; noted commit `655daf0` (alias for certificates + concerned email per customer name) wasn't in the session 5 notes. |
| 135 | "What's the status for the Zoho Sheet connection?" | None existed. |
| 136 | Shared the master sheet link: "the list of names Shreya receives by mail will be appended at the end — check the sheet, ask questions" | Couldn't read it: private (Zoho sign-in), and reusing the stored Books/Mail tokens was **refused by the safety classifier**. Found the owner's **certificate generator** at `D:\Projects\certificate-generator` (its PRODUCT.md gives the register: Serial, Certificate No., Name, Training location, Course, Date; `FAT-OD/<date>/<serial>`; 2 designs). |
| 137 | Spec (screenshots of the Alias / Concerned email pickers): Fulfillment **Send Gratitude Email** popup like AedSmartx, to the email chosen at scheduling, template later; column 1 keeps its place, the old tick boxes become Send Gratitude Email under the Training section; column 2 *Gratitude Email Sent*: blue *Email Sent, Awaiting Reply*; a reply → small ★ top middle, opening shows the reply first with *Direct to Zoho Mail* / *Close*, star gone once opened in Zoho Mail; **Generate Certificate**: paste names → appended to the master sheet, serial + certificate no. auto-incremented, Alias as location, date = training completed date | Restated with 6 questions. |
| 138 | Answers: after the list → preview of the data as stored in the sheet → choose one of **2 templates** → Generate → "a cute flower loader that very slowly turns clockwise" → download "<Alias> certificates" PDF → green, **Certificates Generated** as *In process* (radio *On hold* = yellow) → *Sent to Logistics* only while In process; "I need full integration to the sheet"; date = what the Training completed card shows; concerned email: same dropdown; **no reminders**, ★ on every reply, gone when opened in Zoho Mail or the list is added; check replies **hourly with the Books sync** | Restated; proposed connections, design storage, undo behaviour. |
| 139 | Change: emails are sent by **learn@thinkhealth.in** (alias of **shikhadixit@**); replies must go to **digital@** (boss's rule — digital@ does nothing sales/training) | Options: (1) Zoho Mail filter in Shikha's mailbox forwards replies + dashboard reads only its own threads; (2) Reply-To; (3) dashboard forwards. **Owner: option 1.** |
| 140 | 1) filter only these replies 2) Self Client 3) **digital@ connects the sheet**, not Shikha 4) course comes from the chosen design 5) multi-day → **last day — "it can change later, mark it as important"** 6) designs: "you tell me where" → Mongo (Admin uploads) 7) Download again 8) undo leaves sheet rows **+ a note to check the sheet before adding again** 9) how to add `CRON_SECRET` | Built everything (§3, §4). Tested: board logic (16 checks), names/numbering/reply matching with mocks, the sheet client against a fake Zoho Sheet, a PDF with the real design + made-up names, and a headless click-through with **every /api answered by fake data** (no live writes) — all cards 0 px scroll at 1728×958. |
| 141 | "So I need api-console Self Client for both digital and the other?" | Yes — one per account: Shikha (mail, learn@) and digital@ (sheet). |
| 142 | "run it locally" | `npm run dev` (warned: local = live DB, connections and sends are real). |
| 143 | "Any sent emails from learn@ should move under the **'Gratitude Emails Sent'** folder; digital's folder later" | Dashboard moves each gratitude email (tests too) into that folder, creating it if missing; hourly catch-up; scope now `ZohoMail.folders.ALL`. digital@'s folder = a Zoho filter there later (dashboard doesn't touch digital@'s mail). |
| 144 | "Push everything, drop everything that needs doing after this" | `2156f46`, verified live. To-do list given (now §10 #24–#33). |
| 145 | "The last Clear logs — I think I cleared everything by mistake, roll back" | Clear on **10 Oct 12:14 IST** (Admin) removed all **191** entries (Admin 53, Shikha 50, Priyanka 40, Arti 38, Shreya 10). **Restored all 191** from `cardEventsArchive` with their original ids. Left cleared: a 4-entry clear at 12:12 and four 2–3-merge "one deal cycle" clears at 12:39–12:40 (look deliberate; owner told). |
| 146 | "Even before this I cleared all logs by mistake" | Clear on **3 Oct 11:31 IST** (Admin): 37 entries. 21 had been **redone by the team** since (same kind + cards + value) → skipped (`restoreSkipped`); **restored 16** (Ritz Carlton chain to invoice 2026-01-408, Moxy Bengaluru Airport to Performa-25-265 TBD, Mementos email + phone; 6 already-reverted ones as history). Live log: 210. |
| 147 | "When did I clear the logs? Did I do it?" | Both as Admin + correct PIN; the app records no person/device (Vercel logs last ~1 h). Today's pattern (one-cycle clear at 12:12, Everything at 12:14) suggests a slip of the scope switch. |
| 148 | "Lock that clear-all behind typing 'Confirm'" | Popup opens on One deal cycle; Everything needs **Confirm** typed (+ server check); archive records `clearedScope`. Tested headless with fake API. Pushed in session 8. |
| 149 | "Write a total handoff … what I did today and what needs to be done next session" | Session 6 handoff. |

### Session 7 (12 Oct 2026) — sheet + designs connected, certificates print right, Fulfillment polish
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 150 | "Read HANDOFF.md … tell me where things stand" (git, which Fulfillment connections exist, owner's to-do) | Lock + handoff uncommitted; learn@ connected (10 Oct), sheet and designs not; `CRON_SECRET` still missing. |
| 151 | "run it so I can put digital's client" → screenshot "No Serial column found" | Dev server. Header "SN" now matches; date style from the last dated row. Found certificate no. ≠ SN (…/2128 vs 2135). |
| 152 | "keep them as they are — Shreya left rows empty when a new location came" | SN and certificate no. count separately. Owner then generated twice for real (Test 1; then 3 names, SN 2136–2138) — rows went in correctly; owner deleted them and undid the moves. |
| 153 | Screenshot of a misprinted PDF: "let the user align the certificates" → "check the templates again, they should remain like they are, only values change" → "the certificate generator app would generate the certificates btw" → "names go to the master sheet, those new rows go to the generator, it returns to our board" | Cause: the uploaded designs were the A4 Photoedit templates, printed whole into one slot. Reused the generator's `backgroundFromTemplate` (`certBackground.ts`); rendered both templates with made-up names — correct. The board already runs the generator's own code, so the flow is the one described. (A content-stream parser was tried first and dropped.) |
| 154 | "fix the positioning, make the cert gen modal a bit bigger … fix our card modal too … not cluttered" | Generate popup 1120 px: title + Names → Check → Download steps, facts strip (location/date/course, then rows/SN/cert nos.), names + design side by side, roomier preview table, still flower instead of 🌸; card: Certificates block as labelled rows, "Concerned email: not set" on one line, Sales person on one line, "Completed by X · date". All Fulfillment stages 0 px overflow at 1728×958 on real cards (were 21–31 px). Phone: facts stack. |
| 155 | "Mark as Completed" for old trainings in Training Completed: 1) → Sent to Logistics 2) Arti pushes them to complete too 3) like normal cards; "the flower rolls away the screen" | Built (§4 Fulfillment). Flower: `transform-box: fill-box` — it rotated around the drawing's corner. Click-tested with saves blocked. |
| 156 | "Impeccable update" | `npx impeccable update` found no skill folder (it's a Claude Code plugin — update via `/plugin`); owner: "nvm". |
| 157 | Screenshot of the **Ready for training** popup: "very cluttered, make it a bit wide, proper alignment" | 680 px; title + "Ready for training" tag; rows Training dates · Trainers · Add alias · Add concerned person's email (label + hint left, control right, `FormRows` context in CardModal). Certificate details popup the same. Inline schedule row unchanged. |
| 158 | "the serial number must be auto incremented when names come" | Already: max SN + 1 per name (and certificate no. on its own count), re-read under the lock at Generate. |
| 159 | "push it all to github" | `cb906d4`, live after ~105 s. |
| 160 | Screenshots of Shreya's live tests (gratitude email, reply, names, undone moves on JW Sahar 2026-01-352 and Ritz Carlton Payment #1791): "remove them, move the cards back to Training Completed" | Direct Mongo delete **refused by the safety classifier** ("Modify Shared Resources"). Owner told to use Clear logs → One deal cycle on the Fulfillment board (on that board it covers only the fulfil: card — checked: 6 + 5 entries, all tests) and to delete the 9 test rows SN 2136–2144 from the master sheet by hand. |
| 161 | Column colours: Training scheduled **#FFAC00**, Training completed **#26B0D2** | Tokens `--scheduled` / `--completed` (+ `-bg` tints, light and dark) in globals.css; Training **and** AedSmartx boards' columns (header tint + dot; card borders unchanged). |
| 162 | "Push to github" | `7025bbe`, live after ~75 s. |
| 163 | "Give an option to set the invoice date as training completed date for invoices before August — so I can push old cards to complete them" → agreed defaults (trainers popup with Not recorded; invoices with no PI complete on the invoice itself; completion only, no merges; up to 31 Jul 2026) | **Completed on invoice date** (§4 Training board). 40 training invoices dated ≤ July: 27 PIs never scheduled (all still flagged: 16 with their quote, 11 with a lead — so the button sits on the invoice card, not the PI), 10 invoices with no synced PI, 3 done. Click-tested on real cards with saves blocked (Arrowline, Lucasfilm, 2025-01-136 → all on Fulfillment). |
| 164 | "push it to github" | `3a5b002`, live after ~90 s. |
| 165 | Screenshot of Review & merge with 5 panels (Arrowline): "UI distorted, dynamically scale on the basis of cards opened" | `Stacked` context in CardModal: **3 or more panels** → labels above values in every panel (same layout in all; per-panel container queries were tried first but the first panel is wider — no arrow — so layouts mixed), training box stacks, Sales person under its title; 1–2 panels unchanged. Values wrap at spaces (`break-words`, was `overflow-wrap:anywhere`). "Open & edit" wraps under the heading. Checked on real 5- and 3-panel views. |
| 166 | "push it to github" | `85f13c2`, live after ~45 s. |
| 167 | Screenshots: Duet India Hotels — after **Merge PI → Invoice**, Review & merge showed an empty window ("works with the first option, the 2nd should work too") | MergeModal hid Invoice/Payment whenever no PI panel showed — meant for "quotation without its PI", but after PI → Invoice the group is Invoice + Payment with no PI. Now hidden only when a quotation shows without its PI. Reproduced on 2025-01-219 (saves blocked): Review & merge → Invoice + Payment, "Merge Invoice → Payment Received". |
| 168 | "push it; for any invoice I click Completed on invoice date — if there's a payment received, just move it (merge with payment received) and leave it there; only July 2026 and before" | Completed on invoice date now also merges **PI → Invoice** (when the PI held it) and **Invoice → its newest payment** (instalments fold in; part paid waits as usual); one Undo takes it all back. `liveMerges`: an invoice may join its payment when it holds its **own** `complete_training` (no-PI case) recorded before the merge. Tested (saves blocked): Diana Builwell 2025-01-219 → one card Payment #1149; Pinkerton 2025-01-182 (no PI) → Payment #1097. Pushed with #167 as `633f1ec`, live after ~195 s. |
| 169 | "write a handoff, include my prompts and their outputs — I want to share it with my new session" | This update (13 Oct): checked live state first (read-only) — old test entries on JW Sahar / Ritz gone, but a **new** Shreya round on JW Sahar (gmail as concerned email, 20 names SN 2165–2184); Classic Citi test batches still there; 38 cards completed on invoice date, 3 Mark as Completed; `CRON_SECRET` still missing. |


### Session 8 (13–14 Oct 2026) — deletions + Sync now, certificates per day, mandatory alias/email, Fulfillment polish, Overview from the boards
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 170 | "Read HANDOFF.md end to end … don't write test data, don't email customers, don't push unless I ask; tell me where things stand" | Summary: all pushed (`633f1ec`); `CRON_SECRET` still missing (12 Oct 20:24 UTC run skipped); JW Sahar question, owner-side setup, Classic Citi test batches. |
| 171 | "Yesterday I deleted some PIs and something from Zoho Books — it should have gone from here too but didn't; recheck everything" | Read the Sync log (read-only): the deletions happened after the 12 Oct 2 pm full check; quick syncs never see deletions; the **13 Oct 9 am full check removed** Performa-25-757, Performa-25-698, Quotation-24-001976, invoices 2026-01-346 / 2026-01-198, and the board logged the notices. Also found: quick syncs stored edited **AED invoices dated before 1 Sept** that the next full check removed (8 on 12 Oct — harmless, boards filter by `AED_SINCE`). |
| 172 | "We have a sync button — that should check all changes, no?" | No — Sync now was a quick sync. Proposed: Sync now = full check (≤ 1 per 10 min) + quick syncs skip pre-Sept AED invoices. |
| 173 | "push it to github" | Built both; `01f028c`, live ~60 s. |
| 174 | Multi-day trainings train different people each day: let Shreya add names per date; "the sheet updates with the date respective and certificates print as per the dates; return what you understood before implementing" | Restated with 5 questions (checked: today every row got the last day). |
| 175 | "1) no, we will need to print for every participant 2) yes 3) yes 4) one person one day 5) yes" | Built: names per day, every day needs names, a name on two days blocks, one PDF, one design (§3). Click-tested with saves blocked (Classic Citi shown as 15–17 Sept in the browser only). While testing found **8 false "no longer in Zoho Books" notices** (Shreya's tab woke from sleep with day-old Zoho data) → fixed (`zohoNotices` ignores merges newer than the board's data; Zoho data reloads when a tab becomes visible); the 8 entries still sit in the log (#44). |
| 176 | "Make Alias and Email mandatory in training scheduling so we don't miss anything at the gratitude emailing" | `certReady` gates Schedule / Postpone / Change date / Ready popup / Certificate details; pickers start at *Select…*; "Same as original" counts. Tested on Duet India Performa-25-1097 with saves blocked. |
| 177 | "push it to github" | `4745553` (certificates per day + mandatory alias/email + false-notice fix), live ~90 s. |
| 178 | "Can we use our new data for the Overview and Calendar … target 10 trainings a month, 120 a year; 300 people a month, 3000 a year (from quantity); the alert bar should show upcoming trainings" | Read the code: the Overview counted Zoho invoices (invoice date when no training date) and already had 10/120; restated with 6 questions. |
| 179 | Fulfillment: "Have a list? Click here to Generate Certificates" from the first column (no gratitude email, card moves to Certificates Generated, quick refresh so confetti still plays); "enhance the UI, it looks cluttered and boring"; optional **concerned person's name** next to alias + email (alias/email stay mandatory) | Built (§4 Fulfillment, §3). Impeccable skill used (polish, Operate mode): board `FulfilItem` cards + state pills, 4-step tracker in the card header, plainer Certificates block, phone fit. Name: `set_concerned_name`, `{person}` email variable. Tested with saves blocked (read-only preview answered 200 for a Training Completed card). |
| 180 | "push it to github" | `ca83971`, live ~60 s. |
| 181 | Screenshot of the Overview: "not much UI is changed tho" | Explained: the polish covered only the Fulfillment board; the Overview was waiting on the 6 answers. |
| 182 | "1) yes 2) yes 3) one deal can have multiple dates — that's 1 training 4) AED doesn't count for others but Priyanka should get that dashboard 5) next 15 days 6) yeah" | Built (§4 "Overview, Calendar, ticker"): server-built `BoardTraining` lists, people targets, coming up in 15 days, trend/breakdown from the board, Upcoming trainings card, Priyanka's AED Overview, Calendar from the boards, ticker leads with upcoming trainings, stale follow-up items + sidebar count removed, Overview phone overflow fixed. Real numbers 13 Oct: Oct 5/10 trainings, 130/300 people; FY 21/120, 842/3000. |
| 183 | "push it to github" | `3e57bb2`, live ~60 s. |
| 184 | (to: Priyanka targets? live greeting "Dear {name}"? delete the 8 false notes?) "yes yes go ahead and do that but do it in a new session; write a handoff with my prompts and outcomes and tips on what to enhance" | This update (14 Oct). The three approved items are step 2 of "Start of the next session"; tips in §10 #45–#58. |

### Session 9 (14 Oct 2026)
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 185 | "Read HANDOFF.md … do the three approved things (delete the 8, greeting, ask Priyanka's targets), then where things stand + what next" | 8 notices checked read-only (all docs still in the Zoho copy) and deleted; found a 9th from 08:25 IST (stale tab) → asked; live `fulfil_gratitude` first line → "Dear {person}," (rest + subject unchanged; preview GET checked — "Dear Sir/ Ma'am," until a concerned name is set; none set yet). |
| 186 | Answers: AED **5 a month**, year **12 × = 60**; delete the 9th: yes | 9th deleted; `AED_TARGETS` + `Targets` in kpi.ts, Kpis.tsx passes them; checked read-only in headless Chrome as Priyanka (3 / 5 Oct, 4 / 60 FY, Target 5 line, 0 px overflow at 1728 and 390) and Admin (team numbers unchanged). Not committed / pushed. |
| 187 | "go ahead, implement it" (my top two: Priyanka's year from Sept; server rejects false Zoho notices) | Both built (§4 Overview, §10 #59); tsc OK; Overview re-checked read-only (4 / 35 · from Sept, phone fits; team unchanged); notice filter checked read-only on real data (9 drop, 2 keep). Live log untouched (733). Not committed / pushed. |
| 188 | "push it to github" | `40cb462`, live ~40 s. |
| 189 | Domain: "buy a subdomain work.thinkhealth.in" | No purchase needed. Added in Vercel (Add Existing → Production); DNS is at **Cloudflare** (bristol / piotr.ns.cloudflare.com), in a Cloudflare account the owner can't see → asked the boss for access or to add `CNAME work → 4145140deaae64f5.vercel-dns-017.com` (proxy off). Pending. |
| 190 | New certificate designs (colour change) to replace; BLS trainings default to the BLS design, others to CPR/AED/First Aid; popup strip shows the **training name** instead of Course; the default design gets a **glowing gold border**; Priyanka picks **which email template** to send; **★ on replies** to her emails, same reply popup as Shreya's. Asked 4 questions → all defaults: gold glow on the pre-picked design in the popup; training name on screen only (sheet COURSE + certificate unchanged); replies read from **hello@**; Admin **Replace designs** button | Built (§4 Fulfillment / AedSmartx below). Tested: reply matching with mocks (thread, subject, own domain, before-send, known — PASS); read-only browser on real cards with saves blocked (Synopsys 2026-01-461 BLS → Suggested + gold, "Training: THCAS BLS Training 2025 (I)", Replace designs; a fake reply injected in the browser only on 2026-01-436 → ★ on the tile, modal opens on the reply, Open in Zoho Mail clears it; 2026-01-437 Send email → Template dropdown, "2nd reminder" as a first email has no "Re:"). Pushed with #191 (`9459193`). |
| 191 | Attached the **two new templates** (colour change): "these are the two new templates, retry" | Found them in `D:\New folder\A4 CA / FA Photoedit.pdf` (14 Oct, 0.5 MB each). Rendered with made-up names first: **the converter printed a blank certificate** — the new exports keep the picture's colour profile in a separate object (`/ColorSpace [/ICCBased n 0 R]`, RGB, not CMYK), and `backgroundFromTemplate` copied only the picture's own entries. Fixed: copies the picture with `PDFObjectCopier` (everything it points to); old templates still convert. Backed up the old designs (scratchpad `designs-backup/`, local only), then uploaded both through `POST /api/certificates/designs` as Admin on the local server (stored as converted backgrounds, 0.5 MB); checked they print right through the **live** code too (pass-through path). Live since 14 Oct 16:44 IST. |
| 192 | "push it to github" | `9459193` (certificates + AedSmartx templates and ★ + converter fix), live ~90 s. Owner told: Ctrl + Shift + R; **reconnect hello@**. |
| 193 | "write a handoff for new session" | This update (15 Oct). |

### Session 10 (15–17 Oct 2026) — black certificate text, per-training location, Overview maths, Monday plan
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 194 | "Read HANDOFF.md … check the Sync log for hello@ / Priyanka's reply check, whether work.thinkhealth.in is connected, what's waiting on me" | hello@ still the 8 Oct connection; **0 `aed_email` ever sent**, so the reply check never reaches Zoho (no error can show yet); work.thinkhealth.in NXDOMAIN on Cloudflare's own servers; `CRON_SECRET` still missing; spotted Shreya's first real batch on the new designs and Admin's 1-row Classic Citi Generate. |
| 195 | Attached both templates + a generated PDF: "cert number, location, date look dark blue, templates are black — printers print light blue; make them black" | Cause: our layout draws those values in a hard-coded **#0E3F51** (templates' text is `0 0 0 rg`; their colours never reach the print). `certPdf.ts` → pure black (name stays blue); test PDFs from both templates read back only black + the name's blue. |
| 196 | "push it to github i will check it myself" | `5d167c2`, live ~60 s. |
| 197 | "yeah i want it to change" (the certificate-generator app too) | `D:\Projects\certificate-generator\src\layout.ts` → black; tsc OK; sample PDFs checked. |
| 198 | "just push it" | Generator repo pushed: `44795c9` (its waiting TypeScript rebuild) + `17853af`. |
| 199 | "i want the aliases correctly inputted — find inconsistencies across all boards, where the issue lies" | Read all 20 alias entries: Chalet's 4 trainings sharing "JW Marriott Mumbai Sahar", "Chalet Hotel" ≠ "Chalet Hotels", Samhi's first 30 certificates printed with the company name + a typo fix that dropped the alias from the list, person names as aliases (Yogesh Ghumaste, Arwa Hyderabadwala), Synopsys without one. Causes: one location per customer name, two drifting lists, no input checks, exact-name matching, pre-13 Oct trainings never asked. |
| 200 | "as a senior system architect": alias = what they call them, concerned name = only a person, **Certificate Location Name** mandatory at scheduling (same as original or an alias), alias + name optional on any board, schedule needs proper email + location | Agreed + two changes: location **and** email per training (hotel groups); no data rewrite (fallback), server check, lock after certificates. 3 questions. |
| 201 | "yes for all and push it, also remove Shreya's mail (dummy, to print certificates)" | Built (§3 "per training"); checked read-only on all live trainings + in-memory simulation + headless browser with saves blocked (0 px at 1728×958; the 9 px on a fake starred card is pre-existing and under the padding). 6 gmail entries (2 `set_concerned_email`, 2 `fulfil_email`, 1 `fulfil_reply`, 1 `fulfil_mail_opened`) **archived to `cardEventsArchive` (clearedScope "dummy entries with Shreya's gmail") and deleted**; Shikha's later entry's `before` (the gmail) unset. Commit `a25a72f`; **push failed — GitHub sign-in can't prompt from here**. |
| 202 | "push it to github" | Failed again (same sign-in). |
| 203 | "whats the current status" (17 Oct) | work.thinkhealth.in **live** (CNAME → Vercel, HTTPS 200); push still pending; Shikha scheduled one training on old screens (keeps its alias/email). |
| 204 | "just push it, fix the maths on the dashboard page, recommend reminders and front-page things — as architect + entrepreneur" | Overview maths fixed (§4 Overview) after checking each number on live data; `f642de7`; push still blocked. Recommendations: renewals, AED consumables, cold quotes, receivables, My day, time limits, pre-training check, forecast, funnel, delivery speed… |
| 205 | "go through your suggestions — would you want them as a business owner? what else?" | Keep / later / drop with reasons; plus profit per training, repeat clients, certificate QR, participant-list form, feedback, trainer certification expiry, lead source, stock. Top 3: renewals, profit per training, My day. |
| 206 | "write it all in a file, we will work on Monday" | `MONDAY-PLAN.md`. |
| 207 | "push it tho, the upgrades we will do on Monday" | `3f82378` committed; push blocked. |
| 208 | "im using cursor, sign in yourself" | Can't — the sign-in is the owner's GitHub approval; gave Cursor steps (Source Control → Sync Changes). |
| 209 | "pushed" | All three commits on GitHub; Vercel success; new code found in the live JS on **work.thinkhealth.in** and vercel.app. |
| 210 | "everything written in a file" | This update (19 Oct). |

### Session 11 (19 Oct 2026) — calendar, reminder popups, training reminder emails
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 211 | "Read HANDOFF + MONDAY-PLAN … check live, Sync log since 17 Oct, hello@, trainings since 17 Oct with location + email, what's waiting on me; ask the year-target question first" | All pushed (`3f82378` live on both); 6 syncs ok, 0 mail errors, Sat afternoon syncs missing; hello@ not reconnected (0 `aed_email` ever); `CRON_SECRET` still missing; **0** schedules since 17 Oct — the one since 15 Oct (FLAME) printed "Arwa Hyderabadwala" as location; found **board completions = Zoho training invoices every month this FY (21 = 21)** → nothing to back-fill. |
| 212 | "1) a 2) yes 3) yes 4) yes 5) yes" (year from Oct; keep past dates; FLAME = customer name, Shikha fixes; Chalet as is; fix the Contacted scroll) | `TEAM_TARGETS.since = 2026-10-01` (5 / 60, 130 / 1,500); Item description folds while Contacted + All calls & emails in the header (right column −175 px; 2026-01-449's left column still 6 px past the padding — data). |
| 213 | "yeah ig" (My day defaults) + calendar spec: map trainings, who trains, customer; new modal card; schedule from the calendar with trainer dropdown; meetings / events with time; Training board except Priyanka (her AED column); don't let the card move until alias + email + quote–PI merged; editable both ways; popups bottom right 30 s, one by one, once a day; fix the calendar UI with the old rules | Restated with 6 questions + defaults. |
| 214 | "each user only their own calendar, Admin / Shikha / Sumit / Ashish all; training name + person visible; suggest what a user wants to see on opening and implement immediately" | Built the calendar (§3). |
| 215 | (mid-turn answers) Zoho Calendar: "not sure — give each person a colour"; "PI + quote + concerned email + alias set, only then Training completed visible"; popups to whoever is selected, option for all users; once a day per user, crossable, click opens its board + modal, next after it closes; drop priorities "yeah"; calendar first "yeah ig" | Colours per person; `completeBlockers`; Everyone chip; `/api/reminders`; `?open=` on the board; priorities gone. Tested read-only (saves blocked; Priyanka's popup with a training moved to today in the browser only). |
| 216 | "push it to github" | `72486bb`, live ~1 min (both addresses). |
| 217 | Screenshot of the legend with "Ganesh": "external trainers in an External trainer category; clicking a name shows that person's calendar" | Grouped + legend filter; legend only lists the month on screen (Ganesh's only training is 24 Sept). |
| 218 | Screenshot of New with the deal list cut off: "push it, also the ui looks like this" | List in the popup's flow (554 px, 0 scroll at 1728 and 390); `3af5c58`, live. |
| 219 | "push it to github" | Nothing new — told so. |
| 220 | Reminder emails to whoever trains (sshah@ = Sumit, sales@, shikhadixit@, hello@) from learn@ into "Training Remainders"; 25th → 20th, 22nd, 24th; WhatsApp the same; the 7 fields | Restated with 8 questions + defaults. |
| 221 | "sales is Ashish's; skip external trainers; multi-date from the calendar too; late-schedule table (1 → day before, 2 → both, 3 → 1st + day before, 4 → 2nd + day before, 5 → 1st, 3rd + day before); postponed → sorry email, subject on the new date; folder 'Training Remainders'; no extra lines, just the date; one email for all; WhatsApp via Anantya AI" | Built `reminderPlan.ts` + `trainingReminders.ts` + routes + cron (§3), production-only sending; checked the day table and postponement detection; **one [TEST] email to sshah@ only** (FLAME); filing refused (`INVALID_OAUTHSCOPE` on creating the folder). Multi-day from the calendar already worked. No Anantya API docs online. Not pushed. |
| 222 | "I think Shikha has already created the folder, kindly check" | It's **/Sent/Training Reminders** (correct spelling) → `REMINDER_FOLDER` switched; test email filed (0 left in Sent). |
| 223 | "write a handoff for tomorrow" | This update. |
| 224 | "push the rest to github, leave the WhatsApp integration for tomorrow" | Checked the first run (3 emails: Sierragold, Diana Builwell → Ashish + Sumit; K Raheja AED → hello@); pushed everything. |

### Session 12 (20 Oct 2026) — revenue forecast, WhatsApp through Anantya, contact number, training type
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 225 | Brief: read HANDOFF + MONDAY-PLAN; rules (no test data, no customer emails, push only when asked); check git / live, the first reminder emails, next 5 days, Diana's 21 Oct training; then WhatsApp (Anantya) and My day, restating with defaults first | All pushed (`a3bb528` live); 3 reminders went 08:18 IST (owner's page load), filed; 2 a day late (no `CRON_SECRET`); Diana = a real new quote (30 Jun); WhatsApp questions asked. |
| 226 | Two screenshots: "the small vertical bars make no sense — tell the user what they are; add a forecasting line chart for sales from past records, what the outcome would be at the same momentum" | Checked the numbers; proposed "today" ticks + a Trainings / Revenue switch + last year × growth. |
| 227 | "1) yes 2) recommended 3) yes 4) quotes OK, but a quote older than 15 days doesn't count — they make a new one" | Built (§4 Overview, session 12). |
| 228 | "push it, then let's do the WhatsApp" | `fd2e449`, live. |
| 229 | WhatsApp answers: "no docs, only a login to the Anantya dashboard"; send any time; numbers in an Admin popup (DB); test on "my own number, no need to ask" | Found the API in their dashboard JS + Swagger; built `whatsapp.ts`, `/api/whatsapp`, `WhatsAppSetup.tsx`, per-person sending, Sync log / cron lines; 13/13 tests vs a fake Anantya; browser checks with saves blocked. |
| 230 | Screenshot of Anantya's Create Template form | Field-by-field guidance (Utility, English, Variable type Number, no header / footer, body ends in text). |
| 231 | "created the templates, have the API key, it says pending" | Told to save key + numbers on localhost, pick templates after approval. |
| 232 | Screenshot: every template listed twice, "Accepted" — "which ones" | Anantya lists each twice (same id) → deduped; "Accepted" counts as approved (popup had warned wrongly). |
| 233 | "test is working, but the text looks mid to trash — fix the UI for the text" | v2 templates: greeting, "in n days", bold labels + icons, one fact per line; phone preview in the popup; `vars` stored per pick, sending off until the picked templates take the right count. |
| 234 | Screenshot of Certificate details: add "Concerned Person's Contact Number" (Same as original or add new), mandatory; order location, name, email, phone; can't complete without them (name optional); add the number to the template | Built (§3); v3 templates (10 values). |
| 235 | "which line to add?" | Gave both full v3 texts. |
| 236 | "both approved and I put them on the board" | Checked: v3 picked, `ready`. |
| 237 | "we didn't even add what kind of training it isss — fix it quick" | Type of training in email + WhatsApp → v4 (11 values). |
| 238 | "push it to github" | Secret scan, `next build`, `98381ce` pushed, live ~13:08 IST. Owner then picked v4 (13:06). |
| 239 | "pushed it to github?" | Yes. |
| 240–242 | Status for Zoho Sprints; "what's 11th, drop 12th, add suggestions"; "write a full text directly" | Plain-text Sprints list: done / waiting on us / next / suggestions (§10 #99). |
| 243 | "write a description for this training dashboard" | Long + one-line description (Sprints). |
| 244 | "write whatever is left for tomorrow, prepare a handoff for the new session" | Found WhatsApp hasn't sent on the live site (dry run says it would send 5) → §10 #85; this update. |

### Session 13 (21–22 Oct 2026) — schedule popup, themes, step tracker, Zoho Analytics, Reports
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 245 | Brief: read HANDOFF; rules (no test data, emails / WhatsApps only to the owner, push only when asked, never print the Anantya key); check git / live, WhatsApp since 20 Oct, 21 Oct reminders, Diana, contact numbers; then fix WhatsApp + restate My day | All pushed and live; **WhatsApp working** (5 on 20 Oct 16:01, 4 on 21 Oct 07:59); 21 Oct emails + WhatsApps sent and recorded; Diana not completed, 0 contact numbers; My day restated with 6 questions (no answer yet). |
| 246 | Screenshots: pastel "background theme" per user; on a PI the inline Schedule / TBD buttons should go ("the popup looks much better"); a "No. of People" check with Change next to the dates, required to schedule | Restated with 6 questions; found the Ready popup **couldn't schedule** (no number row). |
| 247 | "only one change theme option · save it browser only · popup better, we can go back · people asked with the schedule · yes" | Built: schedule popup everywhere, people check, `peopleOf`, themes v1 (`c1aa959`). |
| 248–249 | "continue" · "push it to github" | `c1aa959` + handoff `e94d50c`, live. |
| 250 | Fulfillment tracker screenshot: "same phases for all other boards' merged cards" | Restated with defaults. |
| 251–252 | "theme in colours for the black one too, more themes, make them themes" · push | Light / dark theme sets (`bfed393`). |
| 253–254 | Screenshot: Training box Concerned line overlapping the date — "fix the ui" · "push it obv" | Own lines per item (`8eaea44`). |
| 255–256 | "why haven't we added something like this to other boards" · push | Step tracker on Training / AedSmartx / Logistics (`0afbfe2`). |
| 257–258 | "remove Appearance; experimental themes that colour the cards too: Plum (black), Smoky coastal (white)" · push | `66230d3`. |
| 259–260 | Mini calendar: "a + instead of nothing on this day" · push | `89a7655` (portal for the Overview popup). |
| 261 | "what UI changes for quality? bring my Zoho Analytics analysis here as a page under Calendar — Power BI for visuals, Zoho Analytics for data?" | Advised against Power BI (licences / capacity, no connector); listed UI priorities. |
| 262–265 | "can Tableau work?" · "use the format like Tableau / Power BI — ZA reports look terrible" · "better if I could generate reports in my dashboard" · "interactive dashboards btw" | Same cons for Tableau; proposed building reports + interactive dashboards in the dashboard. |
| 266 | "write a big big plan on everything Power BI and Tableau do, and do it better — look at their cons and fix them" | `ANALYTICS-PLAN.md`. |
| 267–270 | "double-check all data from Zoho Books and Analytics" (+ private workspace link) · "how do I do that?" · "run it locally" · "how do I put the client id and secret" → built the Connect popup; "all is connected yessir" | Books checked via the Zoho Books connector (custom fields, modules, Zoho One Enterprise); ZA read via the app (475 items); `ANALYTICS-SCHEMA.md`. |
| 271 | "push it to github!" | `c58fd75`. |
| 272 | "yeah" (all §10 defaults of the plan) | **Reports Phase 1** built (data via Zoho Analytics, checked vs Books). |
| 273 | "push it" | `5b623b7`, live. |
| 274 | Period picker screenshot: "how can I edit this?" · "which file / where is the arrow" · owner set `pl-5` ("push") · "move the arrow a little left" · push | Explained; `a9e2716` (owner's edit) · `98b44c5` (own chevron, `right-4`, `pr-10`). |
| 275 | "why no option to delete reports I make lmao; more colours than all green" | Edit / Delete on KPI tiles; colour per chart / per named bar (`1b67e25`). |
| 276 | "change the pink to mint blue #98FBCB" + "palettes depending on the theme selected, otherwise it looks weird" + "switching chart → table, the report disappears" · push | #98FBCB fails contrast on white → `#45cf9c` / `#40a985`; aqua dropped; theme palettes; ECharts fix (`9c64aaa`). |
| 277 | "for base black and white keep the bars mint green" · push | `1bd3873`. |
| 278 | "push it, and fetch me some interesting screenshots of today's changes" | 12 screenshots in `D:\Projects\Training Dashboard\Screenshots 2026-10-22\`. |
| 279 | "write a text for me to update my work" | Zoho Sprints block (DONE / WAITING ON US / NEXT / SUGGESTIONS). |
| 280 | "the fonts on the reports are too small" · push | One step up everywhere; builder via portal (opened low on long pages) (`b88fb24`). |
| 281 | "new report should pop up in the middle of the screen" | Measured on the live site: centred at 1366×768 / 1728×958 / 1920×1080, scrolled or not — owner's tab was likely old (Ctrl + Shift + R); offered a shorter window. |
| 282 | "write a handoff for a new session, tips for suggestions without breaking the current software, and a message to pass" | This update (+ §11) and the starter message for the next session. |

### Session 14 (26 Oct 2026) — Progress tracker
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 283 | Brief: read HANDOFF; rules; read-only checks (git, Tata reminders, Diana / Sierragold, Reports); then Reports Phase 2, ZA dashboards, My day — one at a time | Checks done (Tata 26 Oct reminder went 09:01, Priyanka marked it not required 09:14; Diana / Sierragold not completed; ZA copy 23 Oct; 0 saved reports). Phase 2 restated with 6 questions — never answered. |
| 284 | "another page called progress-tracker" + a pasted spec asking for an implementation-ready architecture document | `PROGRESS-TRACKER-PLAN.md` (requirements S1–S26, assumptions, open decisions D1–D16, build order). |
| 285 | "it goes under report, section" | Plan: `/reports/progress-tracker`, sidebar sub-item, everyone gets Reports (others see only the tracker). |
| 286–287 | "run locally, let me see" · "build it come on" | Dev server; then built requests, matrix, counts, status cards, check-ins, threads, notices, "Ask a teammate". |
| 288 | "I need to see what everyone needs to do or is going to do" → answers "1 yes · 2 yes + mark complete or pushed if past date · 3 exclude sales · 4 don't care · 5 no renewals" | **Everyone's to-do**. |
| 289 | "I don't need post today's check-ins" · "(i) icon; an auto record of all the work the user completed, not just to-do — instead of check-ins" | Check-ins removed; **Work done** tab; (i) explainer. |
| 290 | Screenshot: "give it a logo" | Ticked-checklist icon on the sidebar item. |
| 291 | "keep this as a separate idea, we might remove it later, but push it" → PowerShell push failed → "you push it tho" | `b63aebb` docs + `09c4495` tracker; pushed from Git Bash. |
| 292 | "align it properly" (screenshot) · push · "why is it still not aligned" · "push it" | Indented under Reports (`f899c00`) → in line with the other items (`7448dfe`). |
| 293 | "the user tagged should see where they are tagged" → "if mentioned, a red 1 on the tracker until they reply or resolve in the ticket" | Tagging (`909f3d0`). |
| 294 | Screenshot of "Progress tracker →" in Reports: "remove this, why is it there, push" | It was the plan's second entry point; removed (`b81bab6`). |
| 295 | "write a handoff + message; research 20+ advanced EDA reports, user picks which reports show, more KPIs, ₹50 L monthly goal as a vertical meter on the left, Tableau / Power BI flexibility (custom filters, parameters), less congested UI" | This update; the work itself is for session 15 (starter message). |

### Session 15 (27 Oct 2026) — advanced Reports
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 296 | Brief: read HANDOFF; rules; morning checks; then research 20+ reports (Tableau / Power BI), choose-your-reports, more KPIs, ₹50 L meter on the left, filters / parameters, less congested UI — restate + questions with defaults, then one at a time | Checks clean. 27 report ideas with data mapping + 9 questions with defaults. |
| 297 | "yessir" | All defaults (ANALYTICS-PLAN §11). Built (a) the goal meter. |
| 298–301 | "next" ×4 | (b) calmer layout · (c) more KPIs · (d) compare / filters / views / Change this chart / what-if · (e) Growth, Team & pipeline, Collections. |
| 302 | "push it to github" | `0af501b` + `7814162`, live (one code commit — the steps shared files; promised: commit per step from now on). |
| 303 | Screenshot of the meter in teal on Plum: "the color should change with the themeeee, also add more experimental themes i like them" | Meter takes the theme's chart colour; 6 new experimental themes (`d456670`, local). |
| 304 | "continue" ×2 | Second batch of reports (Customers, Products, training economics) — uncommitted, see "Start of the next session". |
| 305 | "write a handoff for new session — whatever is done, whatever is left" | Session 15 handoff. |

### Session 16 (27–28 Oct 2026) — finish Reports, My dashboard, India map, pages, database incident
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 306 | Brief: read HANDOFF; rules (no test data, no real emails, push only when asked, §11 before every push, Git Bash, no secrets, one commit per step); git status + live checks; fix #127; build + browser-check Customers / Products; show; restate "My dashboard" with questions + defaults | Checks clean. #127 fixed (`7b2ff08`); batch 2 checked, 3 bugs fixed (`2a94484`); My dashboard restated with 5 questions. |
| 307 | "yes go ahead" | All defaults → My dashboard (`bb387fa`). |
| 308 | "go through the plan and continue with the next step" | #18 India map (`25a5e6b`); then proposed the ⚠ reports with defaults (§10 #143). |
| 309 | Screenshot of live Reports stuck on "Updating…", blank meter: "its not loading in, i am thinking its because theres too much load now, check whats the issue and try to figure out a way around this" | Found Atlas M0 over its weekly transfer limit (~90 KB/s; cold Reports 119 s) caused by 15-s full pulls; fingerprint cache + "same" pulls (`857114d`). |
| 310 | "commit all 6" | All six were already committed → read as option 2 "push all six"; pushed `7814162..857114d`. |
| 311 | (mid-turn) "add pagination in the reports . only fetch data when clicked and not before that" | Pages per section, only the open page fetched, Filters lists on first open (`bbb061e`); plus gzipped Reports copy / board only when needed / readable errors (`efb56d0`). |
| 312 | "push it to github" | Pushed both; ran Refresh now (copy stored gzipped); found live "Server selection timed out" = cached failed connect → `207d0d5` committed; **the push was refused by the classifier** (not covered by that "push it"). |
| 313 | "push it to github" | `207d0d5` pushed; live Reports all 200, ~10 s cold while throttled. |
| 314 | "update the handoff prepare for next session" | This update (throttle gone by 28 Oct 08:30; Reports 4.7 s cold). |

### Session 17 (28 Oct 2026) — the ⚠ reports, Mumbai region, Quotations page
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 315 | Brief: read HANDOFF; rules; checks; ask about the three ⚠ reports + open questions | Checks clean; asked with defaults. |
| 316 | "yessir but before that, add an option to mark email sent and raise the email counter +1 for Priyanka" | AedSmartx "Mark email sent" (`2865e2f`). |
| 317 | "yessir" | Stock (`459ba9f`), Freight (`c8bb7e4`), Margin (`1577164`); refresh in turns (`987d392`). |
| 318 | "push it to github" | Pushed. |
| 319 | "implement cache memory … then see if it fixes anything; increase the size of the fonts of the reports" | Bigger text + charts in the page font (`de87578`), answer caches (`264c7b7`), functions to Mumbai (`af0231c`). |
| 320 | "push it" / "if i zoom out, the website should get wide with it" / "push it" | Full-width pages (`408c89f`); pushed. |
| 321 | "need to make a Quotation Master Page under Overview … click one time and a quotation is sent through zoho books" + answers (build something now; one click + a check; Admin/Ashish/Shikha/Sumit; separate connection; primary contact; tell me all steps) | Quotations page (`964b0d6`); steps given. |
| 322 | "push it to github" | Pushed. |
| 323 | Screenshots of the popup and Zoho's quote form: "very small … check how a zoho quote looks … what we can implement" | Found Zoho's mandatory quote fields; proposed the Zoho-like popup. |
| 324 | "yeah" | Mandatory fields + details (`9f703a5`), Zoho-like popup (`a319c63`). |
| 325 | Certificates: "Zoho Sheet sign-in failed … need to reconnect to the api console" / "push it immediately, no credits left" | Reconnect path (`32da8bb`); pushed. |
| 326 | "no option for reconnect sheet" | It was deploying; told to Ctrl+Shift+R (Generate certificates → Reconnect sheet). |
| 327 | "a bit more bigger … pre fill from the items … create quotation from scratch … adding items easier … item images from zoho books" → "go ahead" | `2bef444`, `171cfa2`; pushed. |
| 328 | "the background is scrollable" / Browse items button + filter dropdown + no-picture items last | `7de1e6d`, `1ce7425`; pushed. |
| 329 | Overview colours, "reports along with the KPIs", "filters don't change the reports", New quotation shows previous values | `b3dd0f0`, `5aa1cfb`, `c6e0a14` (filters checked — work); pushed. |
| 330 | "align these arrows" | `a3275dd`; pushed. |
| 331 | Zoho's New Customer screenshot: "write a handoff … tips, issues … make it work like Zoho Books quotation but better … new customer then quote right after … download the PDF, attach to email, add attachments … explain what you understand" | This update; the task is §10 #150. |

### Session 18 (29 Oct 2026) — Defibtech, Reports phases 1–4, the dashboard canvas, the live crash
_Paraphrased from the owner's messages as quoted in the commits (the session ran on the owner's PC; one cloud session
joined mid-day)._
| # | Prompt (paraphrased) | Result / commit |
|---|---|---|
| 332 | Brief + checks | Clean (database 7 MB/s, Sync log ok, sheet working, Quotations `newCustomers: false`). |
| 333 | "a report of defibtech aeds, pads, battery, their price change between sales and purchase and its average" | Defibtech tab (`b3b60a1`). |
| 334 | "an option on how many dashboards i want to see … a checkbox in the customise option" | Tabs ticks (`9c8a71a`). |
| 335 | "i have 3 items … the charts and tables confuse me, make them easier" | Overview + one page per product (`9113a60`). |
| 336 | "date filters, like yearly, monthly, quarterly, weekly", purchase trends, monthly stock | Show by, Purchases, Stock pages (`6204c41`); titles follow Show by (`28e6f86`). |
| 337 | "All Defibtech items and their reports, add another page" | All items page (`32f6d67`). |
| 338 | Item active / inactive filter, include / exclude items; quote sent / accepted / declined / conversion KPIs | `216c3bd`. |
| 339 | Reports plan phase 1 ("filters don't change the reports", "date filters", narrowing lists, quote wording…) | `77a1d5b`…`9f46106`. |
| 340 | "the filters remain the same in all dashboards" | Shared filters + dashboard scope (`f363415`). |
| 341 | "make dashboards, pages, choose what goes where, delete", "select what dashboard it goes in" | `4ba293e`, `843cdfe`, `36369b3`, `3563734`, `2c459c4`. |
| 342 | Screenshot of the editor popup: "not like this … move charts directly … kpis all individual … max 8 a page" | Edit in place, rooms (`63557f0`). |
| 343 | "drag and drop, others making space in real time … a big box container … anywhere … resize by its edge … a kpi could be 4x2 too" | Restated (12×16 canvas, react-grid-layout) → "yeah" → canvas (`f5b5059`). |
| 344 | (cloud session) "continue from last execution" / "how do i push it" | `f5b5059` + `63557f0` were only on the PC; owner pushed from Git Bash with step-by-step help. |
| 345 | Screenshot "This page couldn't load" on /reports: "my shit died" | Old pages-of-4 dashboards crashed the canvas → `upgrade` in the route (`f8a9c37`); "push it to master" → pushed. |
| 346 | Phase 2 "do whatever you recommend" | `npm test` (`d0f652b`, `8dbad8a`). |
| 347 | Phase 3 "YEAH GO FOR IT" | 11 tabs → 8, What changed (`80613e6`). |
| 348 | Phase 4 "yess les go" / "numbers with context" | Chart lines (`ee74ed8`), drill-down (`210d4c5`), trend lines in numbers (`6dfab55`); pushed. |
| 349 | "Update HANDOFF.md for session 18 … commit it (push only if I say)" | This update. |

---

## 6. Zoho facts learned the hard way

- **Quotes (estimates) have two mandatory custom fields** (28 Oct): "Send to CRM" (`cf_send_to_crm`, id
  `982417000013838167`, Yes/No) and "Reminder Frequency" (`cf_reminder_frequency`, id `982417000021649418`: None,
  15 days, interval of 2 days, " on each Wednesday", on each Monday). Others: Reminder Date (`cf_last_reminder_date`,
  = quote date), Product Type (`cf_category`), Deal Name (`cf_deal_name`, the team writes "product qty city" — it
  becomes the CRM deal), Lead Source (`cf_lead_source`). **Option values keep Zoho's spelling, some with a leading or
  trailing space ("Training ", "Direct ")** — send them exactly. All in `QUOTE_FIELDS`.
- **Contacts (customers) have two mandatory custom fields**: Type (`cf_type`, id `982417000008274205`: New Customer,
  Old Customer, New Reseller, Old Reseller, Old Vendor, New Vendor) and Sector (`cf_sector`, id `982417000011023041`,
  19 options from Traders to NGO). Zoho's form also requires Display Name, GST Treatment, Place of Supply, Tax
  Preference, and says **Last Name is mandatory to sync the contact with Zoho CRM**. Optional: Special Identifier
  (hotel chains), Accounts Email Id.
- **Self Client refresh tokens can die without anyone revoking them**: the master sheet's token from 12 Oct was refused
  on 28 Oct (`invalid_code` on the refresh). Most likely Zoho's cap on refresh tokens per user per client (the oldest
  is dropped when new ones are made — session 17 made several). Keep the number of connects low, and give every
  connection a Reconnect button that keeps its settings.
- **Items list** (`GET /items`) already carries `item_tax_preferences` (intra GST group + inter IGST, same %),
  `cf_stock_status` ("In Stock" / "Back order"), `category_name`, `image_name`, `unit`, `product_type`; descriptions
  are long (read one item when needed). **`GET /items/{id}/image`** returns the picture bytes with the sync token.
- **GST:** Think Health's place of supply is Maharashtra (MH): customers in MH get CGST + SGST (half each), other
  states IGST, overseas none. A contact's state is `place_of_contact` (two-letter codes).
- **Quote PDF / email** (for #150): `GET /estimates/{id}?accept=pdf`; `GET /estimates/{id}/email` (the template);
  `POST /estimates/{id}/email` (send, with attachments) — verify limits and scope before relying on them.
- **Default notes and terms** (bank details) — taken from the newest quote; quotes made through the API carry them only
  if sent.
- `contact_type=customer&filter_by=Status.Active` **also returns vendors** → filter rows (`isCustomer`).
- Customer Type = `cf_type`, Sector = `cf_sector`; item category = `cf_item_identifier` (*Training Services*, *All AEDs*, …).
- Sales orders = the org's PIs. Quote contacts: `contact_persons_details`; SO contacts: `contact_person_details`.
- PI `reference_number` = quotation number; invoice `reference_number` = PI number.
- The OAuth token has **no customer-payments scope**; `GET /invoices/{id}/payments` works.
- Lists accept `sort_column=last_modified_time&sort_order=D` (estimates, salesorders, invoices, contacts) — the incremental sync relies on it.
- A **part-paid invoice past its due date has status `overdue`**, not `partially_paid` — use `payment_made` / `balance`, not status.
- **TDS**: each row of `/invoices/{id}/payments` has `tax_amount_withheld`; Zoho counts it toward the invoice, so
  payments + TDS = total for a fully paid invoice (32 of 43 paid training invoices had TDS on 6 Oct).
- `GET /customerpayments` → 401 code 57 "not authorized" (no scope); find a payment by its invoice instead.
- Invoice detail has `due_date`, `total`, `balance`, `shipping_address.phone` (ship-to; blank on ~1 in 9 AED invoices).
- AED details are free text in the line description, written many ways (see `aedParse.ts` comments).
- Limits: ~100 calls/min per org + a plan-dependent daily allowance (set `ZOHO_DAILY_LIMIT` to the real figure).
- Counts on 5 Oct 2026: 3,958 customers, 81 quotations (+1 declined), 44 PIs, 49 invoices, 47 payments, 16 AED invoices since 1 Sept.
- **Zoho Sheet / Zoho Mail reading (session 6) — written from the docs, not yet run for real** (no connection existed):
  Sheet Data API v2 = form POST to `https://sheet.zoho.in/api/v2/<resource id>` with `method` (`worksheet.list`,
  `worksheet.records.fetch`, `worksheet.records.add` + `header_row`, `json_data`), scopes `ZohoSheet.dataAPI.READ/UPDATE`;
  Zoho's own reference pages didn't render for scraping — method names come from Zoho community posts/Deluge docs. Mail:
  `GET /api/accounts/{id}/folders`, `GET …/messages/view?folderId=&limit=&sortorder=false` (rows: messageId, threadId,
  folderId, fromAddress, subject, receivedTime), `GET …/folders/{f}/messages/{m}/content`, `POST …/folders {folderName}`,
  `PUT …/updatemessage {mode:"moveMessage"}`. If the first real use fails, check these first (§10 #30).
- A Zoho **alias** (learn@) can only be sent from the mailbox that owns it (shikhadixit@) — connect that account.

---

## 7. MongoDB `thinkhealth_dashboard` (Cluster0)
Team data: `cardEvents` (live change log), `cardEventsArchive` (cleared logs), `members`, `memberPins` (hashed), `entries`,
`followUps`, `announcements`, `removedTriggers`. Zoho copy: `zohoDocs`, `zohoCustomers`, `zohoPayments`, `kv`.
Session 5: **`mailTemplates`** (email wording, doc `aed_onboarding`), kv **`zoho_mail:hello@thinkhealth.in`** (Zoho Mail
connection — secret). Sent emails are `aed_email` events in `cardEvents`.
Session 6: `mailTemplates` doc **`fulfil_gratitude`** (placeholder wording); kv **`zoho_mail:learn@thinkhealth.in`** (once
connected; also caches `folders.inbox/sent/named`), kv **`zoho_sheet:master`** (sheet connection — secret), kv
`zoho_sheet_lock` (one batch at a time); **`certDesigns`** (`_id` `bls` / `fa`, the PDF as Binary — signature + seal, never
export or commit); `zohoSyncLog` entries may carry `replies` / `mailError`; `cardEventsArchive` rows carry `clearedScope`,
and the two restored batches `restoredAt` / `restoreSkipped`.
Session 11: `entries` docs carry `createdBy` (server) / `people` / `everyone` (0 entries on 19 Oct); **`reminderSeen`**
(`_id` memberId:IST day, `ids`, TTL 3 days — popups seen); `cardEvents` kinds `training_reminder` / `training_postponed_mail`
(server only); kv `training_reminders_lock`; learn@'s kv doc caches `folders.named["Training Reminders"]` once filed.
Session 12: kv **`whatsapp:anantya`** (Anantya **API key — secret, never print / export**, team WhatsApp numbers, picked
templates with `vars`); `cardEvents` kinds **`training_whatsapp`** (server only) and **`set_training_phone`**, and field
**`phone`** on `set_training_date`; `zohoSyncLog` entries may carry `whatsapp` / `whatsappError`, and the reminders cron
writes its own entries (`trigger: "scheduler"`, `source: "Vercel cron · reminders"`, `result: "not due"`).
Session 13: field **`people`** on `set_training_date` (the checked head-count; replayed into `TrainingSchedule.people`);
kv **`zoho_analytics:workspace`** (Zoho Analytics connection — **client secret + refresh token, secret, never print**;
`workspaceId` 421000000000021002, `orgId`, `orgName`, `connectedBy`), collection **`za_tables`** (one doc per Zoho
Analytics table — `_id` = key in `build.ts` `TABLES`: invoices, invoiceItems, customers, addresses, salespersons, items,
quotes, payments; `rows` = only the listed columns as Zoho formats them, `count`, `at`) — a **cache of Zoho data, safe
to rebuild** (Admin → Reports → Refresh now), kv **`za_state`** (`refreshedAt`, `refreshedBy`, `error`, `tables` counts),
kv **`za_refresh_lock`** (lease, 5 min), collection **`reports`** (saved reports: `_id` uuid, `spec`, `by`, `byId`, `at`,
`updatedAt` — **real team data**; 0 on 26 Oct).
Session 14 (Progress tracker — **all real team data**, never write test documents):
- **`ptRequests`** — `_id`, ref, category, priority, requester / waitingOn id + name, task {kind board/free, title,
  cardId?, search?}, note, status open / resolved / withdrawn, createdAt / reopenedAt / seenAt, pings[],
  resolvedAt / By / resolution, withdrawnAt / By, `log[]`, updatedAt.
- **`ptComments`** — parent `request:<id>`, by / byId, text (emptied when removed), at, deletedAt, `mentions[]`.
- **`ptPresence`** — `_id` member id, name, lastSeenAt (one timestamp, overwritten), away {at, until?},
  focus {text, at}.
- **`ptNotifications`** — to, kind request / ping / resolved / reopened / comment / mention, requestId, text, at,
  urgent, readAt, `expiresAt` (**TTL 30 days**).
- kv **`pt_request_seq`** (counter).

Session 15:
- kv **`reports_goal`** — the monthly revenue goal (none yet = ₹50 L default; Admin's ✎ writes it). Real setting.
- **`reportPrefs`** — each member's own Reports settings (`_id` member id, `views.<dashboard>` = saved views). Real team
  data, written only when someone saves a view; 0 docs on 27 Oct.
- `za_tables` gained **`salesOrders`** and **`salesOrderItems`** (cache; batch 2 adds the `Product ID` column — already
  refreshed into the copy locally on 27 Oct).

Session 16:
- **`za_tables`** docs are now `{gz: Binary (gzipped JSON rows), count, at}` — written by every refresh since
  `efb56d0` (Admin "Refresh now" ran on 27 Oct 11:27 UTC; all 10 tables gz, same counts). Old `{rows}` docs are still
  read. Still a rebuildable cache.
- **`reportPrefs.layout`** = `{tiles: [{dash, tile, size?}], updatedAt}` — a member's My dashboard (real team data;
  0 docs on 28 Oct — nobody has customised yet). kv **`reports_layout`** = `{tiles, updatedAt, updatedBy}` — Admin's
  starting layout (not set on 28 Oct → built-in `START`).
- kv **`reports_goal.monthly` = 6000000 (₹60 L)**, set by Admin on 27 Oct evening.
- Per-instance memory only (no DB): `cachedRead` copies (keyed by fingerprint), Reports `copy` (keyed by refreshedAt).

`ptStandups` was used only by the removed check-ins (empty). On 27 Oct: 1 request (R-0001, resolved), 2 notices,
4 presence docs.

Legacy: `leads` (4,105 docs, unused since session 1) — drop only with the owner's OK. History: `cardEvents` was cleared by
request in session 1 (twice) and by Shikha once in session 2; Admin cleared **Everything by mistake on 3 Oct and 10 Oct**
(both restored in session 6). Archive keeps copies of every clear.

---

## 8. Owner's standing preferences
- Board: columns side by side as a sliding window; no horizontal page scroll; fits the screen; hidden scrollbars.
- Modals: wide, **no inner scrolling** at 1728×958 (measure `scrollHeight - clientHeight` after any modal change), background locked.
- Short wording on cards. The owner writes specs in bursts with screenshots; for ambiguous or structural asks they sometimes
  say "tell me what you understood first" — restate, then build after their go-ahead.
- Push / run only when asked; the owner often asks "push it" and "run it locally" as separate steps. After a push, tell them the
  team needs **Ctrl + Shift + R** once to load it.
- For structural changes (e.g. the Fulfillment rework) they ask "tell me what you understand before making changes": restate as
  numbered steps, ask only the few real questions with a suggested default each, then build on "go ahead".
- They test with real cards and screenshots; when something "didn't come through", find the concrete cause in the data
  (e.g. #1923's `overdue` status, TDS) before changing rules — and check the real numbers before agreeing to a rule.
- They like small celebrations (confetti / fireworks) and plain-language summaries they can send to the team.
- They answer questions as short numbered replies ("1) … 2) yeah 3) yes too"); offering a recommended default for each works well.
  They try changes on the live site right away — if something "doesn't work", first check whether it was pushed yet.
- Permissions: see §1 (roles.ts). Admin does everything and is the only one who clears logs.
- Data identity: the **customer name comes from Zoho and is never edited** in the dashboard; aliases, numbers and emails
  follow the customer name across every board.
- Secrets: the owner asked whether to show the Client ID/secret — the answer is always "type it only into the app's own
  popup / Vercel, never in chat".
- Session 6: the owner relays rules from **their boss** that aren't negotiable ("my boss wants this, I have no say") — e.g.
  replies go to digital@, digital@ does no sales/training sending. Offer the best way to do *that*, not an alternative goal.
- They want **dangerous actions locked** (typed confirmation) and **mistakes recoverable** — when something looks lost, check
  the archive first and offer to roll back.
- Keep the "important, may change later" items visible in the handoff (e.g. the certificate date rule — "last training day" until 13 Oct, now the day each person was trained).
- Session 7: the owner says **"push it to github"** after almost every change and tries it on the live site within minutes —
  build, scan the diff for secrets, push, poll the live JS for a new string, then tell them **Ctrl + Shift + R**.
- A one-word **"yeah"** after a numbered list of questions with recommended defaults = **all defaults accepted**.
- UI requests come as screenshots + "cluttered / distorted / proper alignment": measure at 1728×958 on real cards (read-only
  browser, §9 #14), keep the existing look, fix layout and fit — no redesigns.
- Session 8: a **"yes yes go ahead … in a new session"** means: write the handoff, put the approved items first for the next
  session, don't do them now. When they say "enhance the UI" they judge by what they see on the pages they use most (they
  checked the Overview after a Fulfillment-only polish) — say clearly which screens a UI change covers, or cover them all.
- They size targets in round numbers and expect the dashboard to count from **the boards**, not Zoho invoices ("use our new
  data"); revenue is the exception (Zoho).
- They want the dashboard to **move cards on by itself** where the outcome is certain (Completed on invoice date merges to
  Payment received; Mark as Completed goes straight to Logistics) rather than leaving manual merge steps.
- Session 9: files they attach in chat (templates, PDFs) are also saved somewhere on disk — find them by name / today's date
  (`D:\New folder\` this time) instead of asking. **Before anything reaches Shreya's printouts, render it** with made-up names
  (§9 #14 PDF check): the new templates looked fine as files but printed blank through the converter.
- Short, direct answers when they say so ("without wasting tokens be direct"); for messages to their **boss** they want very
  short WhatsApp-style text. Non-code help (domains, DNS, Vercel) is welcome — check the facts first (e.g. `nslookup` showed
  the DNS is on Cloudflare, not GoDaddy).
- They use **Admin** on the live site themselves during the day (merges, syncs) — live entries by "Admin" are usually theirs,
  not a test; confirm from the local server log before suspecting your own scripts.
- Session 13: the owner says **"push it to github" after nearly every change** (sometimes "push it obv", typos like
  "pushi t") — do the §11 checklist each time; if nothing changed, say so plainly (they asked twice when nothing was
  left — likely an unsaved edit in their editor: check `git status`, and if their described edit isn't on disk, say it
  isn't saved).
- They edit small things themselves in Cursor (e.g. `pl-5` on the period picker) and ask which file / line to change —
  answer with the exact file:line and the class to change, then push their edit unchanged.
- Visual taste: colours that match the chosen theme ("otherwise it looks really weird"), **mint green** bars on the plain
  white / black themes, **bigger text** in Reports, popups **in the middle of the screen**. They dislike plain pink and
  "all green" brand-teal charts. When a requested colour fails contrast (#98FBCB on white), use the nearest passing
  shade of the same hue and say why in one line.
- Analytics: they built reports in **Zoho Analytics** (query tables by Sumit A Shah) but find its look "terrible"; they
  want Power BI / Tableau-like interactive dashboards **inside this dashboard**, generated by the team themselves.
  Recommend building, not licensing (Power BI / Tableau licence + no direct Zoho Analytics connector).
- "yeah" = all defaults of the last numbered list (again in session 13, for the whole ANALYTICS-PLAN §10).
- They like a folder of screenshots and a pasteable Zoho Sprints status after a day's work (reference memory).
- Session 14:
  - They **paste long generic specs** (written for any company — GitHub / Jira / Figma webhooks, standups). Build the
    parts that fit this team, and say which parts don't.
  - They then trim what they don't want ("I don't need check-ins") and ask for automatic data instead of typing
    ("an auto record of the work"). **Prefer reading from the boards over asking people to type.**
  - Ambiguous one-liners ("align it properly", "where they are tagged"): when it isn't obvious, ask one short question
    with a recommended default. A wrong guess (indented vs in line) cost a round trip.
  - They want new features kept as a **separate idea that can be removed** — own commits, nothing tangled with
    existing code.
  - They notice redundant entry points ("why is it there") — don't add a second way into a page unless asked.
  - "push it to github" in the same message as a new request = push the finished request when done.
- Session 15:
  - "yessir" = all defaults (like "yeah"). "next" = build the next agreed step; "continue" = carry on with the plan.
  - They like **dense analysis but a calm screen**: one toolbar row, panels / menus instead of rows of buttons, sections.
  - Colours must **follow the chosen theme** everywhere (they noticed the meter's fixed teal on Plum at once).
  - They **like the experimental themes** and want more of them.
  - Commit **one commit per step** (session 15 bundled five steps into one commit because they shared files — said so;
    keep commits per step from now on so each idea can be reverted alone).
- Session 16:
  - "yes go ahead" after a restated list = all defaults. "go through the plan and continue with the next step" = take
    the next item of the plan (ANALYTICS-PLAN §11), build it, then propose the one after with defaults.
  - **"commit all 6" meant push** (they were already committed). When a word doesn't match the state (commit vs push),
    pick the meaning that fits the offered options and say which one you took.
  - Slowness is reported as "too much load" — **measure first** (time each call; Mongo read speed), then fix the cause.
  - They want Reports to **fetch only what's on screen** ("only fetch data when clicked and not before that") — keep
    new Reports features lazy (per page / on open).
  - The auto-mode classifier refuses a push not asked for in the latest message — commit, then ask; a new fix after a
    "push it" needs its own "push it".
  - They changed the goal to ₹60 L themselves (Admin ✎) — they use the Admin tools on live.

---

## 9. How to verify without touching team data
No test suite. Pattern used throughout:
1. Headless Chrome via `puppeteer-core@23` (scratch folder) at **1728×958**; intercept and **abort `POST /api/store`** so nothing is saved.
2. Signing in: real PIN sign-in as Admin via `/api/members/sign-in` (read `ADMIN_PIN` from `.env.local` inside the script —
   never print it). To see **another member's view** (role checks use `member.id === "admin"` and the member *name*): put
   `{member:{id:"arti",name:"Arti Sirohi"},token:<admin token>}` in `localStorage th.session` **and intercept
   `POST /api/members/session`** to answer `{ok:true,memberId:"arti"}` — data still loads with the admin cookie, saves stay blocked.
   Remember `localStorage th.board` (training / aed / fulfil / logistics) picks the board. Note: a stand-in view still *saves* as
   Admin (the cookie decides), so it can't test server permissions — see 3.
3. For anything that must write (e.g. server stamping, permissions, full click-through flows), run a second server against a
   **throwaway database**: copy the live data **read-only** into `thinkhealth_qa` (zohoDocs, zohoCustomers, zohoPayments,
   members, **cardEvents**, and kv `zoho_state` / `zoho_items` / `zoho_users` / `zoho_access_token`; set `zoho_state.syncedAt`
   to now so it doesn't sync), then `npx next build` and `MONGODB_DB=thinkhealth_qa CRON_SECRET=<any> npx next start -p 3001`;
   test (writes are fine there), then **drop `thinkhealth_qa`** and stop the server. To act **as a member** against it, compute
   their session token in the script exactly like `sessionToken()` in `pins.ts` (HMAC with `SESSION_SECRET`, or its fallback
   derived from `MONGODB_URI` + `ADMIN_PIN`) — never print it, and only send it to the :3001 server.
4. Data-route changes: save the route outputs first and compare record by record afterwards.
5. Afterwards confirm the shared `cardEvents` has no test entries. For Zoho probing reuse the cached token in Mongo `kv`
   (`zoho_access_token`) — read-only calls only. Fixtures: sagealpha, Checkmate Security, The Ritz Carlton, Mewar Hotels,
   Synopsys `2026-01-385` (AED), Usha Fire Safety (reseller), Medybiz Pharma (3 AED invoices).
6. Live site checks: read-only (`/api/members`, 401s, signed-in GETs, cron "not due"). To confirm a release is live, fetch
   `/follow-up`, list its `_next/static/immutable/chunks/*.js` and grep them for a new string.
7. **Board logic on real data without a browser**: bundle `src/lib/pipeline.ts` with esbuild into the scratch folder
   (`npx esbuild src/lib/pipeline.ts --bundle --platform=node --format=cjs --outfile=<scratch>/pipeline.cjs`), then feed it
   the local server's `/api/pipeline` + `/api/store` GET output (read-only) or synthetic events — used for instalments,
   change date and the Fulfillment board.
8. Modal fit: measure `[role=dialog] .no-scrollbar.min-h-0.flex-1.overflow-y-auto` → `scrollHeight - clientHeight`
   (0, or 16 = only the bottom padding, is fine) on several real cards, including long merge chains and multi-day trainings.
9. Animations (confetti): screenshot frames ~100–300 ms after the click; a `body > canvas` with z-index 9999 means it fired.
10. **Session 5: the auto-mode safety classifier refused copying live data into `thinkhealth_qa`** (PII) and then even code
    searches toward that test. Don't retry it on your own: either ask the owner to allow it (permission rule) or test with
    synthetic data — e.g. the esbuild pattern (#7) with made-up leads/invoices/events (used for the Contacted logic, the
    templates, customer-wide contacts and the name lock), or a browser with every `/api/*` request answered by fake JSON.
11. **Emails**: never send a real email to a customer while testing. A QA database has no `zoho_mail:` doc, so sends fail
    there by design; on live, use **Send a test** (records nothing).
12. **Session 6 pattern (no live data at all) — reuse it:** scripts were in the session scratchpad (gone now), rebuild them:
    - **Fake-API browser run:** `npx next build` + `npx next start -p 3001` (or the dev server), puppeteer-core (Chrome at
      `C:/Program Files/Google/Chrome/Application/chrome.exe`) with request interception answering **every** `/api/*` from
      made-up data (`/api/members/session` → `{ok:true,memberId:"shreya"}`, `/api/pipeline` → 4 made-up PIs, `/api/store` →
      made-up `cardEvents` incl. `set_training_date` + `complete_training` on `pi:<id>` and `fulfil_*` events on
      `fulfil:pi:<id>`, mail/sheet/certificate routes → canned answers, unknown `/api/*` → **abort and list**). localStorage
      `th.session` = `{member:{id:"shreya",name:"Shreya"},token:"fake"}`, `th.board` = `fulfil`. Downloads via CDP
      `Browser.setDownloadBehavior`. `window.open` stubbed. This tested the whole Fulfillment flow and the Clear logs lock.
    - **Server modules with mocks:** esbuild (from the npx cache) with an `onResolve` plugin mapping `server-only`, `./db`,
      `./zohoMail` to small mock files; a fake `globalThis.fetch` for the Zoho Sheet API. Used for reply matching / filing
      and the sheet client (column detection, max serial, date style, append payload, lock).
    - **PDF:** bundle `certPdf.ts` with a `fetch` that reads `public/certificate-fonts`, feed the real design from
      `D:\Projects\certificate-generator\private\backgrounds\` and made-up names; output stays in the scratchpad.
    - A test server left on :3001 (`next start`) survives `TaskStop` — find it with `Get-NetTCPConnection -LocalPort 3001`
      and check its command line before `Stop-Process`.
13. **Restoring cleared logs** is a live-data write the owner asked for — summarise the batch first (counts by author / card
    type, no names), restore with original ids, skip entries already redone, mark the archive rows.
14. **Session 7 patterns (scripts were in the session scratchpad — rebuild):**
    - **Read-only browser on the real local app:** puppeteer-core 23 (installed in the scratchpad), 1728×958, real Admin
      sign-in (`ADMIN_PIN` read from `.env.local`, never printed), `th.board` in localStorage, request interception that
      **aborts every non-GET `/api/*`** except sign-in/session and the certificates **preview** (`"preview":true`, read-only),
      answers `/api/zoho/sync` with "not due". Clicks cards by their doc number; measures `[role=dialog] .overflow-y-auto`
      `scrollHeight - clientHeight`. Optimistic UI changes show but never save; confirm afterwards with a read-only count.
    - **PDF check:** bundle `certPdf.ts` with esbuild, a `fetch` stub reading `public/certificate-fonts`, the real templates +
      made-up names → PDF in the scratchpad; render page 1 with pdf.js 3.11.174 (downloaded next to an HTML page, served by
      a tiny Node server on 127.0.0.1, screenshot with puppeteer — Chrome's `--screenshot` doesn't wait for pdf.js). The
      Read tool can't render PDFs here (no pdftoppm).
    - esbuild bundles that share objects with the test script need `--external:pdf-lib` (two copies break `instanceof`).
15. **Session 13 patterns (scripts were in the session scratchpad — rebuild from this):**
    - **`env.cjs`** loads `.env.local` into `process.env` without printing; every script `require`s it.
    - **Read-only Mongo queries** with the project's own driver (`require("<repo>/node_modules/mongodb")`): Sync log
      (`zohoSyncLog` since a time), `cardEvents` by kind / card id, kv docs **projected without secret fields**.
    - **Server modules on live data without a server:** esbuild-bundle a small TS entry that imports `getSnapshot` +
      `boardsNow` (aliases: `server-only` → empty file, `next/server` → `{ after(){} }`, `--external:mongodb`) — prints
      board cards (e.g. which trainings lack a contact number). `getSnapshot` only *schedules* a sync via `after()`, which
      the stub turns into a no-op.
    - **Admin helper** (`admin.cjs`): POST `/api/members/sign-in` with `ADMIN_PIN` → cookie → GET any route on
      localhost (Git Bash mangles a leading "/" in args: pass `api/…` and add the slash in code). Used for
      `/api/zoho-analytics` (views, `?view=`, `?export=`) and `/api/analytics` (POST report specs, read-only).
    - **Browser checks** (puppeteer-core 23 in the scratchpad, Chrome at `C:/Program Files/Google/Chrome/Application/
      chrome.exe`, 1728×958): abort every non-GET `/api/*` **except** sign-in / session and `POST /api/analytics`
      (report queries are read-only); answer `/api/zoho/sync` with `{"enabled":false}` and `/api/reminders` with
      `{"seen":[]}`; set `th.theme` / `th.bg` / `th.board` / `th.reports.tab` in localStorage; `emulateMediaFeatures`
      `prefers-color-scheme: light` for light shots. Canvas check for charts: count non-transparent pixels.
    - **Zoho Books numbers** via the claude.ai Zoho Books connector (org `60016330017`): `list_invoices` with
      `date_start` / `date_end` and `response_option: 3` returns count + total + balance — compare with Reports.
    - **Palette check:** dataviz skill's `scripts/validate_palette.js "<hex,…>" --mode light --surface "#ffffff"` (and
      `--mode dark --surface "#1c1c1e"`).
    - Inline `node -e '…'` breaks on any apostrophe in the code (bash quoting) — write a `.cjs` file instead.
16. **Session 14 patterns (scratchpad scripts — rebuild from this):**
    - **Route handlers end to end with no database:** esbuild the route modules with a plugin that maps `…/db` to an
      in-memory fake (`find/sort/limit/toArray`, `findOne`, `insertOne` with a duplicate-key 11000 error, `updateOne`
      with `$set/$unset/$push/$inc` + upsert, `findOneAndUpdate`, `distinct`, a small `aggregate`, array-field
      matching like Mongo), and `@/lib/auth` to a fake that reads the member from an `x-test-member` header. Then call
      the exported `GET` / `POST` / `PATCH` with `new Request(…)`.
      Used for the request lifecycle, permissions, notices, tagging (15 + 36 checks).
    - **Pure rules:** esbuild `src/lib/progress/model.ts` + a test file with made-up members / requests (28 checks).
    - **Live boards, read-only:** bundle an entry that imports `getSnapshot`, `boardsNow`, `buildFulfillmentBoard`,
      `buildLogisticsBoard`, `buildTodos` / `buildDone` (aliases `server-only`, `next/server`, `next/headers` → stubs,
      `--external:mongodb`, `NODE_PATH` = repo node_modules, `.env.local` loaded by a small runner) and print each
      person's list.
    - **Browser:** the earlier pattern + `/api/progress*` answered with made-up JSON (snapshot, presence pulse,
      comments), `/api/progress/todos` passed through (real, read-only GET). Measure the page and the dialog scroll at
      1728×958 / 1366×768 / 390.
    - **Secret scan before every push:** a node script that reads `.env.local` and checks the added lines of every
      changed / new file for those values (PINs as whole numbers), `1000.<hex>` tokens, connection strings. It prints
      variable names only.
    - **Live check:** poll both addresses' served JS for a string unique to the release (or its absence after a
      removal) — usually live in 45–70 s.
    - **PowerShell 5.1 traps:** `Get-Content -Raw` + `Set-Content` **mangles UTF-8** (— → â€”) and adds a BOM; never
      edit source files with them (use the Edit / Write tools, or node `fs` with "utf8"). Inline `git commit -m` with
      quotes splits into pathspecs; use `-F file`.
    - The auto-mode classifier sometimes answers "no verdict" several times in a row; after ~6, stop and report. Ten
      in a row ends the turn.
17. **Session 15 patterns (scratchpad scripts — rebuild from this):**
    - **Engine on live data, no server:** `entry.ts` re-exporting `buildRows` (build.ts) and `runQuery` (query.ts) →
      `npx esbuild entry.ts --bundle --platform=node --format=cjs --outfile=engine.cjs`; a script reads `za_tables`
      read-only (`{_id: rows}`), calls `buildRows(t, [], "<today>")` and checks each number against an independent
      calculation from the raw tables (sums add up, counts match). Trainings need the board → use the local server.
    - **Local Admin helpers:** sign in (`POST /api/members/sign-in {memberId:"admin", pin}`), then GET routes or
      `POST /api/analytics {specs}` (read-only report queries); `PUT /api/analytics` = refresh the Zoho Analytics copy
      (cache, same as the automatic refresh). `/api/zoho-analytics?export=<view id>` → `{count, sample}` (5 rows; print
      only the columns you need — never customer details).
    - **Route tests with a fake db:** esbuild the route with a plugin mapping `@/lib/db` → in-memory fake (`findOne`,
      `updateOne` with `$set` / `$unset` + upsert) and `@/lib/auth` → member from an `x-test-member` header; esbuild
      must be installed in the scratchpad (`npm i esbuild`) to use its JS API; load it with `createRequire` in an .mjs.
    - **Browser:** the session 13 / 14 pattern + `th.session` in localStorage = `{member:{id:"admin",name:"Admin"},
      token}` from the sign-in answer (without it the sign-in screen shows); steps: CSS click via `el.click()` (a
      puppeteer click can land on the phone's fixed tab bar), `SELECT:css=>value`, `TYPE:css=>text`, `TEXT:<button
      text>`, `SCROLL:css`, `ESC`, `OUTSIDE`; `FAKE_GOAL=<₹>` answers the goal route in the browser only; set
      `th.goal.cheered` to this month to skip confetti. `el.click()` doesn't fire mousedown, so "click elsewhere
      closes it" doesn't happen in tests.
    - **Secret scan** (`scan.cjs`): added diff lines + untracked files against `.env.local` values (PINs as whole
      numbers), Zoho tokens, Mongo URIs, private keys; prints names only.
    - When **Bash keeps getting "no verdict"**, the PowerShell tool may still work (it did for `tsc` and node scripts on
      27 Oct); file edits can always go through the Edit tool.
    - Contrast check for new themes: a tiny WCAG luminance script (text / muted / brand / button text ≥ 4.5:1).
18. **Session 16 patterns (scratchpad scripts — rebuild from this):**
    - **DB speed** (`speed.cjs`): read `members`, `cardEvents`, `zohoDocs`, `zohoCustomers`, `zohoPayments` whole and
      print MB, ms and KB/s. Normal 4–8 MB/s; **~90 KB/s = Atlas throttling** (M0 over 10 GB / 7 days).
    - **Live timing, read-only** (`live5.cjs`): sign in on the live site as Admin (PIN from `.env.local`, never
      printed), POST `/api/analytics` with 1–2 specs several times; print status, ms, `x-vercel-id`,
      `x-vercel-error` (`FUNCTION_INVOCATION_TIMEOUT` = the 120 s `maxDuration`), and the totals (this FY revenue
      ₹4,21,31,846.16 and owed ₹72,48,982.58 on 27–28 Oct). The Vercel CLI here is **not** signed in — no logs; the
      route now answers 503 with the error text instead.
    - **Store check** (`storetest.cjs`, local): `/api/store` full → `v`; `?v=` → `{same:true}` 0.1 KB; every
      collection identical to a direct Mongo read (sorted JSON); then Reports POST ×2.
    - **Fingerprint** (`fp.cjs`): the `cachedRead` aggregate on its own (needs MongoDB ≥ 7; server is 8.0.34).
    - **Query counting** (`pages.cjs`): puppeteer, record every `POST /api/analytics` body; open a tab, click a page
      pill, go back, change the period — count the queries. In dev, React runs effects twice (the goal meter's
      request shows twice — not in production).
    - **Browser runs on Reports must set `th.reports.mine = "1"`** in localStorage, else the first visit lands on
      My dashboard (the shots script's tab choice is ignored).
    - **Route tests with a fake db** (`rt/`): esbuild the route with `@/lib/db` → in-memory fake (`findOne`,
      `updateOne` with `$set` / `$unset` dotted paths + upsert) and `@/lib/auth` → `x-test-member` header; `@/…`
      resolved to `src/…` + ".ts". 32 checks for `/api/analytics/prefs` + `layout.ts`.
    - **Old-commit code** for timing comparisons: `git archive <commit> src/lib | tar -x -C <scratch>/live`, then
      esbuild from there.
    - **Map outline**: `npm i mapshaper@0.6` in a scratch `tools/` folder; `mapshaper Admin2.shp -filter-fields ST_NM
      -simplify 0.7% keep-shapes -o format=geojson precision=0.001`.

**Session 17 tools and traps (scratchpad scripts; copy what you need):**
- **Fake-Zoho route tests:** `mark/buildq.mjs` bundles `src/app/api/quotations/route.ts` with fakes (`mark/mq/db.ts`,
  `auth.ts`, `fakes.ts`); `mark/qt.cjs` records every Zoho call and checks the bodies (36 checks). Pattern for any
  route that writes to Zoho.
- **Read-only browser checks:** `quotes-ui.cjs W H theme [add]` (list, search, popup, add an item; a browser-only fake
  "connected" answer — it must not catch `?image=` / `?item=` requests); `cat-ui.cjs` (catalogue + New quotation);
  `ov.cjs bg` (Overview + Reports Quotes); `certs-ui.cjs` (Generate certificates → reconnect). All abort non-GET
  `/api/*` (Reports' read-only `POST /api/analytics` allowed).
- **Long scripts:** a long `node -e` / heredoc inside Bash breaks on quotes and backticks — write the script with the
  Write tool and run `node file`. **`\b` written through a JS template string became a backspace character (0x08)** in
  a regex once — check with `grep -P '\x08' file`. Python isn't installed. `sed` can't insert text containing `\n`
  reliably — use the Edit tool.
- **React dev mode runs effects twice:** a second (late) answer reset lines someone had just edited — guard loads with
  a `current` flag in the effect's cleanup (done in the quote popup).
- **`overflow-x-auto` clips absolute dropdowns** (also vertically) — don't wrap a table with pickers in it; stack rows
  on phones instead. **A long unbreakable word (an email) widens a popup past the phone screen** — `min-w-0` on the
  dialog / chip and `truncate` on the text.
- **Puppeteer:** prefer a real `handle.click()` over `el.click()` inside `evaluate` for pickers that use
  `onMouseDown preventDefault`; check what's at the click point with `document.elementFromPoint`.
- **Local dev server:** an old `npm run dev` may still hold port 3000 (a new one fails on 3001's lock) — reuse it.
- **`next build` while the dev server runs is fine** (separate output); run it before every push.

---

## 10. Open items / known gaps

> **History.** Several items below are done or decided (reminders are built; the dashboard writes to Zoho: quotes, Performas,
> statuses; the owner said no to a change-PIN screen and session expiry). The top block lists what is open now.
1. **Temporary**: `ALLOW_PAST_TRAINING_DATES = true` — set to `false` when the owner confirms the back-fill is done.
2. `ZOHO_DAILY_LIMIT` is 2500 (cautious default) — replace with the Zoho plan's real allowance in Vercel and `.env.local`.
3. Potential training's date is stored "for notifications/alerts later" — reminders are not built yet.
4. No "change my PIN" screen; Admin resets PINs via `POST /api/members/pin`. Session tokens don't expire (sign out, or change
   `SESSION_SECRET` to sign everyone out).
5. Nothing is written back to Zoho (dates, merges, notes live only in the dashboard).
6. ~~Invoices paid in instalments~~ — done (see Instalments in §4).
7. Legacy follow-up tasks (`src/lib/followups.ts`) no longer feed the ticker, the sidebar badge or the Overview (session 8); the store still builds them (unused) — remove when convenient.
8. Unused Mongo `leads` collection can be dropped with permission.
9. Optional: custom domain (Vercel → Settings → Domains); the office LAN dev server is no longer needed once the team uses the live site.
10. The `/api/store` GET returns the whole team dataset to any signed-in member (fine for this team; revisit if outside users are added).
11. **`CRON_SECRET` GitHub Actions secret** — confirmed missing on 7 Oct (runs skip with a warning). Repo page → **Settings**
    tab → Security → Secrets and variables → Actions. Even then GitHub's schedule is unreliable (2 of ~20 runs fired on 6 Oct);
    consider an external hourly caller (e.g. cron-job.org → `/api/cron/sync?source=cron-job.org` with the Bearer header).
    The Sync log shows which schedulers actually call.
12. **`npm audit`**: Next.js 16.3 flagged **critical**, `source-map-js` high — pre-existing; plan a careful Next upgrade
    (read `node_modules/next/dist/docs/` first, rebuild, re-test every board).
13. Fulfillment board shows only trainings someone marked **Training completed** on the dashboard (4–5 cards on 6 Oct); older
    paid trainings never marked completed don't appear. If the owner wants them, mark them completed on the training board
    (past dates are allowed) or add a start-date rule.
14. ~~Role rules client-side only~~ — enforced on the server since 7 Oct (`roles.ts` in `/api/store`). Roles go by member
    *name* (e.g. a member named "Arti …"); renaming a member changes what they can do.
15. The GitHub repo is **public** (anyone can read the code; Actions minutes are free). Decide whether it should be private.
16. ~~The Overview page is wider than a phone~~ — fixed in session 8 (the Pipeline card's grid column had no `min-w-0`).
17. **Open question to the owner (7 Oct):** should Ashish, Shikha and Sumit be able to revert *anyone's* changes? Today only
    Admin can; everyone else reverts their own (`canRevert` in roles.ts — one line to widen).
18. Aliases match by exact name (ignoring case/spaces/punctuation). "Chalet Hotel Limited" (singular, 7 docs) is probably the
    same company as "Chalet Hotels Limited" — the owner was told to fix the name in Zoho or ask for looser matching.
19. Vercel Hobby keeps runtime logs ~1 hour only — the Sync log (Mongo `zohoSyncLog`, 90 days) is the record of syncs.
20. **Unconfirmed: threaded reminders.** The Zoho Mail reply call (`action: "reply"` on the first email's messageId) hasn't run
    for real yet. After Priyanka's first reminder, check that card's log: "…, as a reply in the same thread" = works; without
    it, Zoho refused the reply and it went as a new email (same subject) — then check `[zoho mail] reply failed` and fix.
21. **Not click-tested in a browser** (session 5, see §9 #10): the Contacted section, popups, Clear logs per board, purple, name
    lock. Modal fit at 1728×958 with the Contacted section is unmeasured — the AedSmartx right column (Training + Contacted +
    Item description) may now scroll; if so, collapse Item description while a card is in Contacted.
    **Measured 14 Oct (session 9):** it does — ≈336 px overflow on 2026-01-437 (Contacted) at 1728×958. Offered the fix; no answer.
    The Send email popup, reply popup and Template dropdown were click-tested (saves blocked) in session 9.
22. Email templates: edit the Mongo `mailTemplates` doc to change wording (the owner's text kept as given, incl. "if wrongly
    address"). No editing screen yet. ~~Shreya's emails~~ — built in session 6 (`fulfil_gratitude`, placeholder wording, #29).
23. The dashboard now pulls team data every 15 s (was 60 s) — 4× the `/api/store` reads; fine for this team, revisit if it grows.

**Session 6 — next session starts here.** Owner-side setup first (they do these; codes/secrets only into the popups, never in chat):

24. ~~Push the Clear logs lock~~ — pushed in session 7.
25. **Forwarding filter** (Shikha or the Zoho admin, in Shikha's Zoho Mail): Settings → Filters → incoming: *To contains*
    `learn@thinkhealth.in` **and** *Subject contains* `Thank you for hosting` → *Forward to* `digital@thinkhealth.in` (Zoho may
    ask digital@ to confirm). Without it replies stay only in Shikha's mailbox (the ★ still works — it reads her inbox).
26. ~~Connect learn@~~ — connected 10 Oct (the "Gratitude Emails Sent" folder was found/created). Was: Shikha generates a Self Client code signed in as **shikhadixit@** with scope
    `ZohoMail.messages.ALL,ZohoMail.accounts.READ,ZohoMail.folders.ALL` (10 min); Admin → Fulfillment → a Training Completed
    card → Send Gratitude Email → **Connect it** (code + Client ID + Secret). Then **Send a test to** the owner — check it
    arrives and sits in Shikha's **Gratitude Emails Sent** folder (first real run of folder create/move, §6).
27. ~~Connect the master sheet~~ — connected 12 Oct and checked (columns, SN 2135, certificate no. 2128). Was: Self Client code signed in as **digital@** with
    scope `ZohoSheet.dataAPI.READ,ZohoSheet.dataAPI.UPDATE`; Admin → a Gratitude Email Sent card → Generate Certificate →
    **Connect the sheet** (sheet link + code + Client ID + Secret). The popup shows detected columns, row count, last serial,
    last 2 rows — **ask for a screenshot and check it** (column mapping, serial, date format) before anyone generates.
28. ~~Upload the two designs~~ — uploaded 12 Oct (the A4 Photoedit templates; converted by `certBackground.ts`). Was: `cpr-aed.pdf` (Basic Life Support) and
    `cpr-aed-first-aid.pdf` (CPR, AED & First Aid) from `D:\Projects\certificate-generator\private\backgrounds\`.
    No manage-designs screen otherwise: the upload prompt only appears while one is missing — add a small Admin "Designs"
    button if they need to replace one later.
29. **Gratitude email wording**: the owner will send the real template → update `DEFAULTS.fulfil_gratitude` in
    `mailTemplates.ts` **and** the Mongo doc `mailTemplates/fulfil_gratitude` (the doc wins once it exists). Keep "Thank you
    for hosting" in the subject (filter) and `{ref}` (keeps threads apart).
30. **First real use — verify with the owner:** (a) **one small real batch** first: new rows at the end of the sheet, serial =
    last + 1, certificate no. `FAT-OD/dd-mm-yyyy/serial`, the date read by Zoho Sheet as the right date (dd/mm vs mm/dd!),
    course/location correct; open the PDF before printing. (b) First real **reply**: ★ within the next hourly sync, Sync log
    shows "1 gratitude reply", the reply popup shows the body. If any Zoho call fails, the message shows in the popup / Sync
    log (`mailError`) — fix against Zoho's real response (the calls were never run for real, §6).
31. **`CRON_SECRET` GitHub secret** (#11) matters more now — replies and filing ride on the hourly sync. Steps in §2.
32. ~~Certificate date for multi-day trainings = last training day~~ — **changed in session 8**: names are given per training
    day and each certificate / sheet row carries that person's day (§3). Built and click-tested with saves blocked; not yet
    used for real — check the first real multi-day batch in the sheet.
33. **digital@'s folder** for the forwarded replies "will be created later" — that's a filter in digital@'s own Zoho Mail; the
    dashboard doesn't read digital@'s mail. Only build something if the owner asks.
34. Shreya's **Open in Zoho Mail** opens digital@'s inbox, not the exact email (the forwarded copy has another id). Improve
    only if asked (would need digital@'s mail connected).
35. The **certificate-generator** repo (`D:\Projects\certificate-generator`, github.com/Jasmeet1025/certificate-generator,
    public) has its TypeScript rebuild committed locally but **not pushed**; the dashboard carries its own copy
    (`certPdf.ts`) — keep the two layouts in step if either changes.
36. `parseNames` keeps any line with letters — a stray "Total:" or "Regards" line from a pasted email becomes a name; the preview
    shows it (she should delete it). Could filter common email words if it bites.
37. Only Admin connects mailboxes/the sheet and uploads designs; Admin is the owner (and whoever knows the Admin PIN).
    The app records clears/changes as "Admin" — it can't tell people apart (#147). Consider personal admin logins if that matters.
38. **Test batches on Classic Citi Investments (Pune)** (`fulfil:pi:982417000020306048`): two `fulfil_certs` from the owner's
    tests on 12 Oct (1 name, SN 2136; 3 names, SN 2136–2138 — rows since deleted from the sheet; both moves undone). The card
    shows "moved back after 3 names…". Server-only kind (nobody can revert it in the app) — delete the two events only if the
    owner says so; until then the next real batch on that card simply replaces them.
39. ~~Designs stored as 4.4 MB templates~~ — **replaced 14 Oct** with the owner's new templates, stored as converted
    backgrounds (bls 0.54 MB, fa 0.48 MB). **Was:** **Uploaded designs are stored as the 4.4 MB A4 templates** (uploaded before the convert-on-upload existed); each PDF
    converts them in the browser. Re-uploading them now would store the 0.9 MB background — optional.
40. The Generate popup's facts strip shows the **course of the chosen design**; the owner hasn't seen the Ready state
    (flower + Download) after the polish — it only shows after a real Generate.
41. (13 Oct: Shikha set the Chalet Hotels Limited concerned email back to Roohi.Khanna@marriott.com — the gmail problem is gone; the 20 rows / batch question remains.) **JW Sahar card — real or test?** (see "Start of the next session" #2). Its customer-wide **concerned email is now
    shreyathinkhealth@gmail.com** (was Roohi.Khanna@marriott.com), so every later gratitude email for **Chalet Hotels Limited**
    would go to Shreya's gmail until it's changed back (Change under the head-count, or the email dropdown in the popup).
    The 20 rows SN 2165–2184 are in the master sheet (the sheet had grown to 2164 by hand in between).
42. **Completed on invoice date leaves unmerged quotations** in Quotations (e.g. Diana Builwell's Quotation-24-002198, Arrowline's
    Quotation-24-001524): the PI is merged on, its quote never was. Offered to tidy them; the owner hasn't answered.
44. **8 false `zoho_change` entries** in live `cardEvents` (docs all still in Zoho): ids `zoho:ql3b4gnmc4wr70qj`, `zoho:nve84dkr3ag3zg7e`,
    `zoho:met74bzrkmi1as31`, `zoho:5t69w2o5lx83q2kj`, `zoho:rcpbmxm0q6jaxtt3`, `zoho:f5x909f637yanabu`, `zoho:tvnmuma6krmur7m5`,
    `zoho:yejx5jxvuf3yu7za`. Text only (cards unaffected), but each blocks a real notice for that merge later. Delete only
    with the owner's OK. The 2 real ones (13 Oct 09:04 IST, Performa-25-698 / -757) stay.
    **Done in session 9 (14 Oct):** all 8 deleted (a direct Mongo delete guarded by id + kind + "Zoho Books" — not refused
    this time), plus a **9th** written **14 Oct 08:25 IST** (`zoho:cj1o7knuu607vq7v`, Quotation-24-002637 — still in Zoho;
    owner OK'd). Its merge (12 Oct 15:29 IST) is newer than any copy that lacked the quote, so the fixed code skips it →
    almost certainly a **tab never reloaded since before 12 Oct 13:09 IST running the old code**. The server accepts
    `zoho_change` from any browser, so stale tabs can write more → see #59. Live log 733 entries, 2 `zoho_change`.
59. ~~Server-side check for `zoho_change`~~ — **built in session 9** (not pushed): `stampCardEvents` (`/api/store`) drops a
    new `zoho_change` when both cards of the merge still exist on the server's board (`zohoCardsNow` → `boardsNow(snap)
    .board.exists`, built only when a new notice arrives; kept if the copy can't be read). Checked read-only on real data:
    all 9 deleted notices' merges → dropped, the 2 real ones → kept. A stale tab keeps retrying its notice each pull
    (dropped silently) until it's reloaded.
43. **Shreya tests on the live board** with her own gmail as the concerned email. Suggest the owner tell her to use
    **Send a test to** (nothing recorded) instead — every real send / Generate is permanent (server-only events, sheet rows).

**Session 8 — tips: what to enhance next** (offer these when the owner asks "what next"; build only on their go-ahead):

45. ~~**The 3 approved items**~~ — done in session 9. Was: delete the 8 false notices, live greeting "Dear {person},",
    Priyanka's AED targets (ask the numbers).
46. **Same clean-up for the other boards.** The owner said "everything looks cluttered" and then "not much UI is changed" after
    only the Fulfillment board was polished. Apply the `FulfilItem` pattern (doc + date on one line, training, people ·
    trainers · alias, one state pill, no redundant chips) to the Training, AedSmartx and Logistics cards (`DocItem` in
    FollowUps.tsx), and the 4-step tracker idea to the Training card (Lead → Quote → PI → Scheduled → Completed → Invoice →
    Paid) and Logistics card. Measure 0 px modal overflow at 1728×958 on real cards after every change (§9 #8, #14).
47. **Admin "Templates" screen** for the email wording (`mailTemplates` docs: AED onboarding + gratitude) — today wording
    changes need a database edit (#22, #29). Show the variables ({person}, {location}, {course}, {dates}, {people}, {ref}).
48. **Admin delete of a single change-log entry** (e.g. a false `zoho_change`) from the Changes panel, with a confirm — so fixes
    like #44 don't need database access (the classifier refuses direct writes).
49. **Server-side check for mandatory alias + email** when a training is scheduled (today only the board enforces it; an old
    tab before Ctrl + Shift + R can still schedule without them).
50. **Remove the legacy follow-up system** (`src/lib/followups.ts`, store `followUps`, `NeedsAttention` leftovers): it no longer
    shows anywhere but is still built and synced. Also unused `kpi.ts` exports (`fyStats`, `deliveredIn`, `breakdown`).
51. **Overview extras:** a people column per trainer/client is there; consider per-trainer targets, a "scheduled but date
    passed, not marked completed" warning (trainings forgotten on the board), and Pipeline from the board's quotations
    instead of Zoho's open quotes (today the Pipeline card is still Zoho-based).
52. **AED people:** AED trainings count 0 people (`BoardTraining.people` = 0 for AED). If Priyanka's targets should include
    people, record attendees when she marks an AED training completed.
53. **Reliable hourly sync:** `CRON_SECRET` GitHub secret (owner) or an external caller (cron-job.org →
    `/api/cron/sync?source=cron-job.org`) — gratitude replies and filing ride on it (#11, #31).
54. **Next.js upgrade** (`npm audit`: Next 16.3 critical) — careful job: read `node_modules/next/dist/docs/` first, rebuild,
    re-test every board (#12).
55. **First real runs to watch** (ask the owner for a screenshot): multi-day Generate (dates per row in the sheet), Generate
    from Training Completed (log says "made from a list already at hand"), threaded AED reminders (#20), first gratitude reply
    ★ (#30b).
56. **Tidy quotations left by Completed on invoice date** (#42) — offered twice, no answer yet.
57. **Mobile pass** on the card modals (Training / AedSmartx / Logistics) — the Fulfillment modal columns got `min-w-0`; the
    others may still be pushed wider than a phone by long emails.
58. `ALLOW_PAST_TRAINING_DATES` is still on (#1) — ask whether the back-fill is done.

**Session 10 — open items** (the feature backlog is `MONDAY-PLAN.md`):

60. **Chalet 352 / 455** printed "JW Marriott Mumbai Sahar" (locked now). If either was at another hotel: undo the move to
    Certificates Generated → *Change* location → Generate again (adds rows; old rows stay in the sheet).
61. **4 Classic Citi test rows** in the master sheet (Admin, 15 Oct 08:13–09:42, 1 name each) — owner deletes by hand;
    their `fulfil_certs` events stay (server-only).
62. **Samhi's first batch** (13 Oct 16:44, 30 rows as "Samhi Hotels Private Limited") — likely duplicate rows in the sheet
    next to the 14 Oct "Fairfield…" batch; ask Shreya whether she deleted them.
63. **Old aliases** "Yogesh Ghumaste" (Classic Citi) and "Arwa Hyderabadwala" (FLAME University) are valid aliases under the
    new meaning; move them to the concerned person's name only if the owner wants.
64. **"Chalet Hotel Limited" vs "Chalet Hotels Limited"** are still two customers (exact name match) — fix in Zoho Books.
65. A tab on old code (before Ctrl + Shift + R) can't schedule: the server drops its date entry silently (it comes back
    at the next pull without the date). Tell the team if someone says "my schedule vanished".
66. `src/lib/kpi.ts` has **CRLF** line endings (most files LF) — scripted edits must handle both.
67. The 9 px modal overflow on a **starred Gratitude Email Sent card with a reply** (seen with a fake state) is pre-existing
    and within the 16 px bottom padding; re-measure if that column's content grows.
68. Reply check for Priyanka: until hello@ is reconnected **and** she sends a real email, it has never run against Zoho.

**Session 11 — open items:**

69. ~~Reminder emails not pushed~~ — pushed 19 Oct ~16:35 IST on the owner's "push the rest"; first run was due to send 3
    (see "Start of the next session" #2). WhatsApp (Anantya) left for 20 Oct by the owner.
70. **Second Vercel cron** (`/api/cron/reminders`) is untested on Vercel — confirm the deploy succeeds and the cron shows
    under Project → Settings → Cron Jobs.
71. **learn@'s connection can't create mail folders** (`INVALID_OAUTHSCOPE` on POST /folders) — any new folder must be made
    by hand in Shikha's Zoho Mail (the error now says so), or Admin reconnects learn@ with `ZohoMail.folders.ALL`.
72. Postponement emails go only to the **current** trainers (a trainer removed in the same postponement isn't told).
73. **"Change date"** (correction) sends no email; reminders simply follow the new date. Offer a "date changed" email if the
    owner wants it.
74. The reminder lock / dedupe rely on server events; a run that sends but fails to record would re-send next run (none seen).
75. The Training completed gate is browser-only (an old tab before Ctrl + Shift + R still shows the button).
76. Calendar `useBoardCards` fetches `/api/pipeline` (~4,000 leads) on the calendar page — fine now; watch if it feels slow.
77. AedSmartx card 2026-01-449 (Mahindra Lifespace): left column overflows 6 px past the padding (a two-line note + wrapped
    email tag) — offered to trim, no answer.
78. **WhatsApp (Anantya AI)**: no public API docs. Needed from the owner: docs link, API key (build an Admin "Connect
    WhatsApp" popup, kv secret like the mailboxes), two Meta-approved **Utility** templates — Reminder: "Training Reminder ·
    Customer name: {{1}} · Location/Alias: {{2}} · Concerned Person's name: {{3}} · Concerned Person's Email: {{4}} ·
    Training Date: {{5}} · Training Persons: {{6}} · Number of People Expected At Training: {{7}}"; Postponed: "Training
    Postponed to {{1}} — sorry for the inconvenience" + the same fields — and the WhatsApp numbers of Sumit, Shikha,
    Ashish, Priyanka. Then send from the same `runTrainingReminders` loop on the same days.
79. External trainers (e.g. Ganesh) get no reminders and no colour of their own — add emails / numbers when the owner has them.
80. **My day + renewals** — agreed defaults (19 Oct, "yeah ig"): top of the Overview, own items (Admin sees all, grouped);
    pull **training invoices back to 1 Apr 2024** once (~100 calls) and keep training invoices 27 months; expiry = training
    day + 2 years (invoice date for pre-dashboard ones; ignore `cf_certificate_expiry` — 24 invoices have it, one typo:
    19 Sep 2026 invoice says 16 Sep 2026); owner = the invoice's sales person if a member, else Shikha; shows 90 days
    before, red at 30; one per training, grouped by client; Quote sent / Not renewing / Snooze 1 week, clears itself when
    a new quotation for that client appears; no escalation / WhatsApp yet. **Careful:** the board's Zoho window
    (`trainingSince`, previous FY start) must not drop the older invoices in the full check — keep them in a separate kind
    or flag, or the live site's reconcile will delete them.
81. Today's live changes by the team (not tests): Priyanka postponed K Raheja to Thu 22 Oct and Tata Motors Pune to Mon 26
    Oct (08:56–08:57 IST), logged a call, marked one AED not required; Shikha fixed FLAME's location / concerned person.
    FLAME (17 Oct) still needs **Training completed**.
82. `MONDAY-PLAN.md` §0–§2 are mostly done / answered (push done 17 Oct; year target → from Oct). Update it when the
    next feature starts.
83. Test data: none written (saves blocked in every browser run; 0 entries, 0 `reminderSeen` docs). The only real email was
    the owner-approved [TEST] reminder to sshah@ (filed in /Sent/Training Reminders).
84. Scripts from this session were in the session scratchpad (gone): read-only puppeteer runs (saves blocked, `/api/zoho/sync`
    answered "not due", stand-in member via `/api/members/session` interception, a patched `window.fetch` to move a training
    to today in the browser only), esbuild of `reminderPlan.ts` for the day table, and an Admin fetch script for the
    `/api/mail/reminders` preview / test / file routes. Rebuild them from §9.

**Session 12 — open items:**

85. **WhatsApp hasn't sent on the live site yet** (see "Start of the next session" #2). Facts at 15:20 IST 20 Oct:
    settings `ready`; lock `until: 0`; live syncs 14:00 (full, 34 s) and 15:00 (quick, 9 s) logged no `whatsapp` and no
    `whatsappError`; 0 `training_whatsapp` events; the pushed code (`git show 98381ce` = working tree) dry-run against
    live data **would send 5**. Remaining suspects = the silent exits in `runTrainingReminders` (`VERCEL_ENV`, `lock()`).
    The emails' first run on 20 Oct 08:18 used the same two checks and worked. Fix path: Vercel logs, or add a
    `reminderNote` (why nothing was sent) to `ReminderRun` → Sync log, push, watch the next hourly line. If the 5 were
    sent by a later run, note that Sierragold's went as a catch-up of the 19 Oct key ("in 2 days").
86. **First real WhatsApp:** confirm the message id is parsed (`training_whatsapp.messageId`) and the text renders as the
    preview (bold, icons). The owner tested only v1 from the popup; v4 hasn't been test-sent by Claude (owner's number
    allowed without asking — "my own number, no need to ask").
87. **Contact number required to schedule** — the owner asked for "mandatory" and "can't mark completed without";
    Claude made it required in the schedule forms too (like location + email) and said so. Server still accepts a date
    without it (`missingCertFields` unchanged) — change both together if the owner wants it server-side.
88. Every training scheduled before 20 Oct has **no contact number** → "no number" on the card and blocked completion
    until the team adds it. AED cards use Priyanka's last-called number in reminders (no picker there).
89. `phoneOk` accepts 10–13 digits with + ( ) - spaces; the "Same as original" list is the customer's Zoho phones (may be
    landlines without a code — the picker says why Save stays off).
90. Template text lives in three places that must agree: Anantya (approved), `WhatsAppSetup.tsx` `TEXT` (+ samples),
    `whatsappValues` order. The test route's made-up values too.
91. WhatsApp **postponement** messages only for postponements after `POSTPONED_SINCE` (19 Oct 10:00 UTC), as emails.
92. Anantya's `ContactName` is set to the trainer's first name on every send — it may create / rename contacts in their
    Anantya inbox; harmless so far.
93. **Revenue forecast:** month-end counts quotes ≤ 15 days old only; Diana's (30 Jun) and Sierragold's (16 Jul) are
    expired → October "booked" = 0 until their PIs exist (Diana's PI now exists, Performa-25-1127 — check it shows as
    booked if its status is open).
94. The 26 px phone overflow fix on the revenue chart hides every other month label below `sm`.
95. The local dev server shares the live database: settings saved on localhost are live at once (WhatsApp was set up
    there). A local server never sends (production-only) — but its tabs can still run the hourly Zoho sync.
96. `next build` while `next dev` runs worked on 20 Oct (separate output dirs in Next 16).
97. Scripts this session (scratchpad, gone after the session): `admin.cjs` (Admin sign-in via `ADMIN_PIN` from
    `.env.local`, GET any route, writes JSON), puppeteer read-only runs (saves aborted, `/api/zoho/sync` → `{enabled:
    false}`), and the **reminder dry run** (`dry/`): esbuild bundle of `trainingReminders.ts` with `./whatsapp`
    `sendWaTemplate`, `./fulfilServer` `recordServerEvent`, `./zohoMail` send/file/list and the lock's `./db` swapped for
    fakes (only for importer `trainingReminders.ts`), `VERCEL_ENV=production`, global `fetch` blocked — prints what it
    would send. Rebuild from this description when needed.
98. Test data: none written to `cardEvents` / Sync log by Claude. WhatsApp settings were saved by the owner. No real
    WhatsApp sent by Claude.
99. **Owner's Zoho Sprints list (20 Oct)** — waiting on us: v4 templates (done since), contact numbers (team),
    `CRON_SECRET`, Diana with Shikha, certificate filter + wording. Next: check 21 Oct reminders; **My day + renewals**.
    Suggestions given: pre-training check 2 days before (no number / email / participant list / trainer clash → WhatsApp
    trainer + Shikha), quotes about to expire (day 10 of 15, no PI → sales person), AED battery & pads expiry (90 days,
    Priyanka), overdue payments by age (0–30 / 31–60 / 60+, stalled part-payments), profit per training (needs where
    costs live), participant-list form for clients.
100. #78 (WhatsApp) is done; #70's cron is confirmed accepted by Vercel (deploy went through, route exists) but its first
     run left no trace on 20 Oct (it wrote nothing then) — from 21 Oct it writes its own Sync log line.

**Session 13 — open items** (closed: #85 — WhatsApp works since 20 Oct 16:01; #86 — message ids are stored on every
`training_whatsapp`):

101. **Contact numbers / completions:** Diana (21 Oct) and Sierragold (22 Oct, still a quote — PI needed) not completed;
     every older training still lacks a number. The team should add them (card → Change). Consider a ticker / My day
     item "add the contact number" once My day exists.
102. **"No. of People" and the contact number are browser-only rules** (server `missingCertFields` checks location +
     email only). An old tab (no Ctrl + Shift + R) can still schedule without them. Make them server rules together only
     if the owner wants (it would also block old tabs' schedules silently — tell the team first).
103. **0 schedules with a checked head-count yet** (`set_training_date.people`): nobody has scheduled since the release.
     Check the first one: the Overview people count, the reminder's "Number of People" and the card's "(PI: n)".
104. **Reports data freshness:** `za_tables` refreshes only when someone opens Reports (> 6 h old) or Admin presses
     Refresh. Ask the owner how often Zoho Analytics itself syncs from Books (if hourly, a 2–3 h refresh is enough; if
     daily, say so on the page). A Vercel cron could refresh it too (Hobby = daily crons only).
105. **Reports Phase 2** (owner to confirm): own dashboards (save a set of tiles, drag / resize — `react-grid-layout` or
     a small own grid), drill-through from a bar to the documents behind it → open the card on its board
     (`/follow-up?open=`), hover cards. Then Phase 3–7 per `ANALYTICS-PLAN.md` §6.
106. **Rebuild the owner's Zoho Analytics query tables** as datasets / measures (churn risk, Marriott conversion /
     outstanding, YoY by type / sector / state, stock on hand, product prices, KPI) — needs each one's SQL (the API gives
     only columns + source tables, `ANALYTICS-SCHEMA.md`). Check every rebuilt number against Zoho Analytics' own result.
107. **Wider data for Reports** (`ANALYTICS-PLAN` Phase 1b): add tables to `build.ts` `TABLES` (Bills, Bill Item,
     Purchase Orders, Purchase Order Items, Vendors, Vendor Payments, Expenses, Expense Item, Accounts, Accrual
     Transactions, stock flows, Credit Notes…) — **check each money column's export format first** (a column shown as
     "K" / "M" in the workspace is lossy). Margin / profit numbers: **Admin only** by default.
108. **Builder window height:** ~900 / 958 px at 1728×958 (centred, measured on live). Owner was offered a shorter
     window with the left column scrolling — no answer.
109. **Theme palettes other than Plain / Black are not CVD-validated** (chosen to match the themes; bars are named on
     their axis and every chart has a table, so colour never carries identity alone). Validate them with the dataviz
     script before using them for legends with many series.
110. **Colour by name** (`colourMap`, FNV hash + probing) keeps a name's colour across charts, but two names on one
     chart that hash to the same slot shift each other when a filter hides one — rare; if the owner notices, switch to a
     stored per-field colour list.
111. **Phones:** no theme picker (sidebar only on desktop); Reports work on phones (charts stack, 0 px page overflow at
     390 px) but the filter bar wraps to 3–4 rows.
112. **Pre-existing modal scroll:** Tata Motors Pune AedSmartx card 55 px, Sent-to-Logistics cards ~19 px at 1728×958
     (not caused by the step tracker — measured with it hidden). Offered to trim; no answer.
113. **`npm audit`** still flags Next 16.3 (critical) — plan a careful upgrade (§10 #54); echarts 5.6.0 added no
     advisories of its own that blocked the build.
114. **Screenshots** of 22 Oct live outside the repo (`D:\Projects\Training Dashboard\Screenshots 2026-10-22\`) — real
     customer names and revenue; don't commit them (the repo is public).
115. **`ANALYTICS-PLAN.md` / `ANALYTICS-SCHEMA.md` are public** (repo is public): table / column names, row counts,
     workspace number, dashboard names — no data, no secrets; the owner was told. Don't add customer-level numbers there.
116. `zohoAnalytics.ts` `?export=<id>` returns the first 5 rows of any table to Admin (a look only) — keep it Admin-only.
117. "My day" + certificate renewals (§10 #80) — still agreed, not started; the Reports engine can feed a Renewals
     dashboard once certificate expiry data is in (Phase 1b + the 2024–25 invoices back-fill in #80).

**Session 14 — open items:**

118. **Next job: advanced Reports** (owner, 26 Oct — see "Start of the next session" #2). It overlaps ANALYTICS-PLAN
     Phase 2 (choose tiles per user, drag / resize, drill-through) and Phase 3 (comparisons, targets, parameters).
     **Data limits to check first:**
     - Sector / type / chain / state / city come from Zoho customer fields (`model.ts`). Many customers have blanks —
       measure the share before promising sector reports.
     - Margin / profit needs Bills / Purchase tables (Phase 1b, not loaded yet; `build.ts` `TABLES`).
     - The money columns' export format must be exact (no "K").
     - The ₹50 L goal needs: incl. or ex tax? Revenue = invoices (`sales` dataset, ex-tax `amount`).
119. **Progress tracker is a "separate idea, may be removed later"** (owner). To remove it, revert **newest first**:
     `git revert b81bab6 909f3d0 7448dfe f899c00 09c4495`. Reverting `09c4495` alone conflicts with the later commits.
     Its collections (§7) would stay, unused. It also changed shared files (AppShell nav / badge / heartbeat,
     `PageHeader` `titleAside`, card `Header` `ask`, FollowUps link-open for Fulfillment / Logistics cards,
     `/reports` redirect for single-board members) — all of that goes with the reverts.
120. **Not built from the tracker plan:** P3 evening digest (6 PM; Vercel Hobby = within the hour), P4+ tool webhooks
     (GitHub / Vercel / Jira… — this team barely uses them), check-ins (dropped by the owner).
121. **Load added by the tracker:**
     - Every signed-in visible tab posts the heartbeat every 30 s; each beat runs `needsReplyIds` (2–3 small Mongo
       queries).
     - The to-do / work-done route rebuilds all boards per call (every 60 s per open tracker tab, ~100–300 ms).
     - Fine for 7 people. Watch Vercel function usage if the team grows; the beat could go to 60 s.
122. **Tagging edge cases:**
     - @ matches **first names** (two members with the same first name would both be tagged).
     - A @mention on a closed request still tags until replied.
     - A ping re-tags the person waited on even if they replied before.
123. **Tata Motors Pune AED** — Priyanka marked it "Training not required" at 09:14 on 26 Oct, 13 min after the 5-day
     reminder. Unconfirmed whether intended (the owner was told).
124. **Arti's to-do** lists 5–6 "Mark AED delivered" items, some old (Synopsys 2026-01-385, SP Nexus 2026-01-364). She
     may want to hide them (Logistics → hide) or they're genuinely undelivered — ask.
125. **Shikha's to-do:** Diana (21 Oct) and Sierragold (22 Oct) "Mark completed or postpone", overdue. Contact numbers
     are still missing on every training.
126. `npm audit` / Next 16.3 upgrade still pending (#113).

**Session 15 — open items:**

127. ~~Training value on payment cards~~ — **done** (`7b2ff08`, session 16): `BoardTraining.piNumber` / `invoiceNumber`;
     55 of 56 valued. §3 "Reports + database — session 16".
128. ~~Batch 2 not built / browser-checked~~ — **done** (`2a94484`, 3 bugs fixed on the way).
129. ~~(f) "My dashboard"~~ — **done** (`bb387fa`). Tweaks ("Change this chart") still live in the browser (#137).
130. ~~#18 India map~~ — **done** (`25a5e6b`, DataMeet outline, CC BY 4.0).
131. **Cohort counts can be 1 off** — the first purchase is found by normalised name (`nameKey`: "USHA FIRE SAFETY" =
     "Usha Fire Safety") but customers are counted by exact spelling; Zoho has a few names in two spellings. Fixing it
     everywhere = count customers by `nameKey` (changes "Customers billed" slightly) — ask the owner first.
132. **₹11 Cr of quotes over 90 days old are still "open" in Zoho** (Team & pipeline → Open quotes by age) — ask the
     owner whether to close them in Zoho or treat quotes over N days as expired in Reports.
133. **Overdue concentration:** ₹30 L of ₹31.3 L overdue is on Sumit A Shah's accounts (Collections) — tell the owner.
134. **Days to pay by invoice month** counts paid invoices only, so recent months look faster (the tile says so).
135. **Price · volume · mix** works item by item; "units" mean different things across groups (AEDs vs training
     people), so the overall bridge is a rough guide — the AED-only tile is the clean one. The note says so.
136. **Segment rules** (New ≤ 180 days since first invoice; Champions = last ≤ 180 days and 4+ invoices; Loyal; Promising;
     At risk / Hibernating = 1–2 years; Lost > 2 years) are my proposal, not the owner's — show them and adjust.
137. **"Change this chart" tweaks live in the browser** (localStorage); saved views live on the server. If the owner
     wants tweaks to follow people across computers, move them into `reportPrefs` with (f).
138. **Comparison default changed to "vs last year"** — for "This month" the KPIs now compare with the same days of
     last year's month (before: last month). Mentioned to the owner.
139. **Saved reports' builder** (`Builder.tsx`) doesn't offer the new options (compare modes, exclude / contains /
     ranges, analyses, new chart kinds) — they exist only on the official dashboards. Add if the owner builds reports.
140. **Commits:** keep one per step (owner preference noted in §8). Everything through `6dfab55` is pushed (29 Oct).

**Session 16 — open items:**

141. **Atlas M0 transfer limit (10 GB out / 7 days).** Throttled on 27 Oct, normal again 28 Oct 08:30 after the
     fixes. What still reads a lot: each server instance reloads the Zoho copy (`zohoDocs` 3.3 MB + payments, items)
     whenever a sync changed something (~hourly, per warm instance); a new instance reads the Reports copy (0.55 MB)
     and, for trainings, the board. If it throttles again: measure (§9 #18), then consider gzipping `zohoDocs` or
     asking the colleague who owns Cluster0's Atlas account to move to a paid tier (the owner can't see that account).
142. **Old tabs** keep pulling the full team data every 15 s until reloaded (Ctrl + Shift + R). The server answers
     them from memory (little Mongo cost), but it's Vercel bandwidth — remind the team after each release.
143. **The three ⚠ reports** (ANALYTICS-PLAN §11 #25–#27) — proposed, waiting for the owner's yes:
     1) **#25 Gross margin** by product / customer — copy Bills + Bill Items; margin = selling price − the item's
        average purchase cost over the last 12 months (true FIFO later if needed); **Admin only**.
     2) **#26 Freight %** — the shipping charge on invoices first (check the export format — "K" lossy values);
        freight paid to transporters (Bills) later.
     3) **#27 Stock on hand / days of cover** — copy the stock tables if the workspace has them; seen by Sales users.
     Before building: look at those tables read-only through the app's `/api/zoho-analytics` (pace ≥ 2.5 s).
144. **Builder** (`Builder.tsx`, saved reports) still lacks the new options (compare modes, ranges, analyses, map,
     heatmap…) — #139.
145. **My dashboard:** nobody has customised yet (0 `reportPrefs` docs on 28 Oct); Admin hasn't set a starting layout
     (built-in `START`: 4 numbers, revenue by month, owed by age, open quotes by age, trainings by month, top 10
     customers). Ask the owner whether that starting layout suits the team.
146. **Pages:** a click-to-filter pick clears when you change page (by design — like Power BI's per-page cross-filter);
     the page is remembered per tab per browser. If the owner wants a pick to carry across pages, drop `setPick(null)`
     in `goTo`.
147. **India map:** square-root shading (one big state otherwise blanks the rest); Delhi / Goa are too small to see —
     the bars beside it carry them. Keep the DataMeet credit line (CC BY 4.0 requires it).
148. **Reports `maxDuration` is 120 s** (Vercel). Cold loads are ~5 s now; if a new dataset makes them slow again,
     keep the "only what the page needs" rule (`datasetRows(today, withTrainings)`) rather than raising the limit.
149. **Local dev server = live database.** Every local browser test reads the shared cluster too (session 16's tests
     added to the 27 Oct traffic) — keep test runs few and short, and don't leave local tabs open.
150. **NEXT TASK (owner, 28 Oct, end of session 17) — the quotation flow "like Zoho Books but better: less annoyance,
     faster, smoother, cleaner, user friendly".** The owner will paste the Zoho "New Customer" screenshot again.
     Owner's words: *"when adding a new customer, right after a customer is added, let user create the quote
     immediately after … check how the customer creation in the zoho books work then see the mandatory fields. also at
     the email sending phase after the quotation is created, actually the user will download the quotation as pdf then
     attach it to the email and send it. now i want an option to download that quotation directly from our quotation
     creation, it should create and attach to email, also give option to add attachments."*
     **What I understood (restate this, with the defaults, and wait for "yeah"):**
     - **A. New customer like Zoho's form, but one short screen.** Zoho's "New Customer" (screenshot): Customer Type
       (Business / Individual), Primary Contact (Salutation, First Name, **Last Name — "mandatory to sync this contact
       with Zoho CRM"**), Company Name, **Display Name\***, Email, Work Phone + Mobile (+91), Customer Language,
       Communication Channels (Email / SMS / WhatsApp); tabs Other Details (**GST Treatment\***, **Place of
       Supply\***, PAN, **Tax Preference\*** Taxable / Tax Exempt), Address, Contact Persons, **Custom Fields\***
       (= **Type\*** and **Sector\***, see §6), Reporting Tags, Remarks. "Prefill from the GST portal using the
       customer's GSTIN" sits at the top. *Default:* one screen — Business/Individual toggle; contact (salutation,
       first, **last required**), company (Display Name = company, editable), email, mobile + work phone; **GSTIN
       first**: when typed, fill the state (its first 2 digits = GST state code) and PAN (characters 3–12) and set
       GST treatment "Registered business – regular"; without GSTIN → "Unregistered business" (Individual →
       "Consumer"); place of supply = state; tax preference Taxable (Exempt asks for the reason Zoho needs); **Type**
       (default "New Customer") and **Sector** (required, Zoho's 19 options); billing address (street, city, PIN —
       optional). Everything Zoho marks required is required here, with the same names.
     - **B. Quote right after.** On "Create customer" the quote popup opens on the same screen with that customer and
       contact already in "To" (today it already opens — make it seamless: no second search, no re-entering, the
       new contact ticked, product type / lead source defaults).
     - **C. PDF + email step after the quote is created** (today `send=true` lets Zoho send its own standard email):
       after Save, a **done screen** with **Download PDF** (`GET /estimates/{id}?accept=pdf` through our server) and
       **Email it**: To (contact persons, ticked), Cc, Subject + Body prefilled from Zoho's own quote email template
       (`GET /estimates/{id}/email`), **the quotation PDF attached automatically**, **+ Add attachments** (files from
       the computer: brochures, certificates), then **Send** → Zoho Books' estimate email API
       (`POST /estimates/{id}/email`, attachments as multipart) — Zoho marks the quote **Sent** and keeps it in the
       quote's history. *Default:* the popup's buttons become "Save as draft" and "Save and email…" (the email step
       opens with everything filled — one more click to send); "Download PDF" is always on the done screen.
     - **D. "Better than Zoho":** fewer fields on screen (defaults filled, rarely-used ones behind "More"), keyboard
       friendly (Enter adds the item, Tab order), no page reloads, remembers the last sales person, clear errors in
       plain words, totals always visible, everything Zoho needs filled so Zoho never refuses.
     **Check before building (read-only):** the email endpoint's attachment limits and whether `ZohoBooks.estimates.UPDATE`
     (or `CREATE`) covers emailing (else the scope line grows again → Admin reconnects once more);
     `contacts` POST body for `custom_fields` (Type / Sector by `customfield_id`), `gst_treatment` values
     (`business_gst`, `business_none`, `consumer`, `overseas`, `business_sez`, …), `tax_exemption_id` for Exempt.
     **Traps:** Vercel's request body limit is **4.5 MB** — attachments uploaded through our API must stay under it
     (say so on screen; or upload each file separately); never send a real email in testing (the email route must be
     production-only like quotes; test with the owner's own test customer + sshah@thinkhealth.in); the PDF is Zoho's
     ("Spreadsheet Template 2025"), don't make our own.
     **Open questions to ask with defaults:** send the email from Zoho Books (default; marks Sent, org address) or from
     the person's own Zoho Mail mailbox (the app already has Mail connections — replies come to them)? Keep Zoho's
     standard email as a one-click "Send with Zoho's standard email"? Attachment size cap (default 4 MB total)?
     **BUILT and live 29 Oct (cloud session, after the owner's "yeah"): steps 1, 2, 4–6 = `3f39f9e`, `3d37345`,
     `6be4365`, `2f3b049`; step 7 kept (production only); step 8 done — Admin reconnected Quotations 29 Oct 16:50 IST
     (`newCustomers: true`). NOT yet proven against Zoho: the email send (multipart, PDF attached) — first live send by
     the owner to themselves. See "Update — Fri 30 Oct" at the top.** The plan as restated:
     **Restated 29 Oct (session 18) — waiting for the owner's "yeah", build one commit per step:**
     1) fix #151 first: new customers send Zoho's mandatory Type (default "New Customer") + Sector; Last Name required;
     2) a one-screen new customer: Business / Individual, Last Name, company = display name, email, mobile, GSTIN
        (fills state, PAN, GST treatment), Type, Sector; salutation / work phone / address / tax-exempt behind "More";
     3) the quote opens straight away for that customer;
     4) after Save: a done screen with Download PDF (Zoho's) and "Email it";
     5) the email step: To / Cc, subject + body from Zoho's template, the PDF already attached, + Add attachments
        (4 MB total), sent through Zoho Books (marks the quote Sent);
     6) remember the last sales person, Enter adds an item, plain errors;
     7) writes and sends only from production;
     8) Admin reconnects Quotations once (add an email scope if Zoho needs one).
151. **Bug in what's live: new customers miss Zoho's mandatory custom fields.** `createCustomer` (`src/lib/quotations.ts`)
     sends no `custom_fields`, but Zoho's contact fields **Type** (`cf_type`, id `982417000008274205`) and **Sector**
     (`cf_sector`, id `982417000011023041`) are `is_mandatory: true` → Zoho will most likely refuse "Create in Zoho
     and quote". Also Last Name is optional in our form but needed for the Zoho CRM sync. Fix as step 1 of #150
     (Type default "New Customer"; Sector required; Last Name required).
152. **No real quote or customer made through the page yet** (as of 28 Oct evening). First live test (owner): a test
     customer with their own email → Save as draft → check in Zoho → Send → delete / decline the test quotes. Things
     only a real call proves: custom fields by `customfield_id` accepted; Zoho applies each item's tax when `tax_id`
     is omitted; notes/terms as sent; salesperson by name.
153. **State codes** in `INDIA_STATES`: the big states are certain; OR (Odisha), UK (Uttarakhand), CG, DN, LD, AN
     are Zoho's codes as far as I know but unverified — the first new customer from one of them will tell (Zoho's
     error shows in the form).
154. **Item pictures:** each picture's first view is one Zoho API call (`GET /items/{id}/image`); kept in the server's
     memory (400) and a week in the browser. `zoho_items.image` is known only after a full sync; until then every
     item is tried and the ones that fail go to the end of the catalogue.
155. **The popup's GST / total is an estimate** of Zoho's; the done screen shows Zoho's figure and warns if they differ.
156. **Overview colours:** the Overview's meters, bars, lines and legends use `--chart-1` / `--chart-2`, set from the
     theme's Reports palette by `useChartColors()` (`reports/Chart.tsx`). The "Behind" warning stays on the label only
     (owner OK'd, 28 Oct).
157. **Reports Key numbers:** a numbers-only first page also shows the first two charts of the following sections,
     half width in one row (`pagesOf` → `half`; grouped as "with the numbers"); they stay on their own pages too.
158. **Region:** functions run in `bom1` (Mumbai) since 28 Oct (`vercel.json`). If Vercel crons or anything
     region-bound misbehave, that's the first suspect; reverting = remove `"regions"`.
159. **Reports filters:** owner said (28 Oct) "if I use the filters I don't think the reports are changing" — checked:
     on the server every Quotes and Sales tile changes with Sector = Healthcare (31/31); filters skip only tiles whose
     data lacks the field (stock: no customer/sales person; freight: no item; margin: no courier). Not reproduced —
     ask which tab / filter when it comes up.
160. ~~Accepted (session 17 "yessir") but not built: quotes older than 90 days count as expired in Reports (#132);
     count customers by `nameKey` (#131).~~ — both built in session 18 (`5bec8a8`, `4d26eaa`).
161. **Answer caches** (session 17): Reports answers kept 10 min in the browser (trainings 1 min) and cleared on a new
     copy / Refresh now; server caches `signedInMember` names 60 s and `dataState` 20 s. If a change "doesn't show",
     these are why — Refresh now clears the browser one.
162. **Reports phase 5 — new business reports (next after #150; restate with defaults first):** renewals due (pads /
     batteries by AED age, certificate renewals); sales-person monthly targets; quote follow-up (unanswered 7 / 15 /
     30 days); cash coming in over 30 / 60 / 90 days; stock health for every brand (dead stock, turns, order-by date);
     purchase-price change alerts; customer value; lead-source return; trainings vs target.
163. **Reports phase 6:** builder field wells (Axis / Values / Legend / Tooltip, several measures), export PDF / Excel,
     a scheduled email (production-only, §11 #5), a data-freshness banner.
164. **Reports leftovers:** drill-through and small multiples (phase 4); chart lines / targets are per browser only
     (`th.reports.tweaks.<tab>` — could be saved on dashboard items); the "see Collections →" link cards on merged tabs
     weren't built; **the canvas can't leave a gap above an item** (`verticalCompactor` floats items up) — the owner
     asked for "anywhere"; if they insist on gaps, push-aside needs a custom compactor (`noCompactor` let pushed items
     overlap).
165. **Stored dashboards:** `reportDashboards` holds docs written by three shapes in one day (pages of 4 `slots`,
     rooms `items` without places, canvas `items` with `x/y/w/h`); `upgrade` reads them all. They are rewritten in the
     new shape only when someone saves — leave `upgrade` in place.

---

## 11. Changing things without breaking the live site (read before the first edit)

The dashboard is **in daily use by 7 people**, the local server **shares the live database**, and **every push to
`master` is a production release**. These are the habits that kept the sessions incident-free — and the traps found (session 16's slowdown: the free
database's weekly transfer limit — see "Database traffic" below).

**Before you change anything**
1. Read the relevant part of §3 and the code around it; match the surrounding style (comments explain *why*, owner's
   words and dates in comments, short functions, Tailwind classes inline). `AGENTS.md`: this Next.js (16.3) differs from
   training data — read `node_modules/next/dist/docs/` before Next-specific code (route handlers, `after()`).
2. For anything structural, **restate in numbered steps with a recommended default per question** and wait for "yeah".
   Small visual fixes the owner points at (screenshot + "fix the ui"): just fix, measure, report.
3. Check whether the thing is **live data**: `cardEvents`, `members`, `entries`, `reports`, kv connections are real.
   `zohoDocs` / `zohoCustomers` / `zohoPayments` / `za_tables` are caches of Zoho (rebuildable) — still never delete
   them by hand.

**While building**
4. **Never write test data to the shared database.** Browser tests abort every non-GET `/api/*` (allow sign-in /
   session and read-only `POST /api/analytics`); scripts are read-only; for flows that must write, use a throwaway
   `thinkhealth_qa` database only with the owner's OK (§9 #3, #10).
5. **Never send** emails / WhatsApps except a [TEST] to the owner (sshah@thinkhealth.in / their own number). Sending
   code runs only in production (`VERCEL_ENV`), so a local server can't send by accident — keep it that way.
6. **New event kinds** need: `types.ts` kind, `roles.ts` (`canWriteEvent`, `SERVER_KINDS` if server-only), `cascade.ts`
   if it's a flow step, `pipeline.describeEvent` (change log), replay in `pipeline.ts`. A new *field* on an existing
   kind (like `people`) needs none of the role changes — `/api/store` keeps unknown fields.
7. **Zoho sync window:** `zohoSync.reconcile` deletes tracked docs it no longer lists (previous-FY window). Never put
   older or wider data into `zohoDocs` — keep it separate (as `za_tables`, or the renewals back-fill plan in #80).
8. **Reports:** add fields / measures in `model.ts` (with a `def`) and their values in `build.ts` — never ad-hoc
   queries in the UI. Verify every new money measure against Zoho Books (Zoho Books connector `list_invoices`
   `response_option: 3`, or Zoho Analytics' own report). Check the **export format** of any new column first (lossy "K").
   Pace Zoho Analytics calls (≥ 2.5 s); read stored tokens only through the app's routes (direct token reads were
   refused as "credential exploration").
9. **Popups:** a `fixed` overlay inside page content can centre on the whole page (tall / transformed ancestors) —
   render popups opened from page content with `createPortal(…, document.body)` (`MiniNew`, Builder). Modals must fit
   1728×958 without inner scroll (measure `scrollHeight − clientHeight`, 0–16 px OK).
10. **ECharts:** dispose / re-init when the chart's box changes (`getDom()` check); colours come from the theme
    (`THEME_PALETTES`, `MINT_*`); text uses ink tokens, never the series colour; no second y-axis ever.
11. **Themes:** a new theme = `globals.css` `[data-bg]` gradient (+ token overrides if experimental) + `AppShell`
    `THEMES` entry + `Chart.tsx` `THEME_PALETTES` entry. Light themes have no prefix, dark ones `dark-`.
12. **Files:** `kpi.ts` is CRLF; the rest LF (git warns, harmless). Edit with the Edit tool; avoid `node -e` with
    apostrophes; never `sed` across many files without checking the match count.

**Database traffic (session 16 — the free cluster allows 10 GB out a week):** before adding anything that runs
repeatedly (a poll, a per-request read, a per-page fetch), work out **bytes per call × calls per hour × open tabs**.
Never read a whole collection on a timer — use `readAll` (`src/lib/cachedRead.ts`, downloads only on change) or a
versioned "nothing new" answer like `/api/store`. Keep big caches compressed (`za_tables` `gz`). Keep Reports lazy:
only the open page's tiles, and the board only when a tile needs trainings.

**Before every push (the owner asks often — do all of it every time)**
13. `npx tsc --noEmit -p tsconfig.json` and `npx next build` pass.
14. **Secret scan** of the diff *and* new untracked files against `.env.local` values (Zoho client / secret / refresh
    token, `MONGODB_URI`, `ADMIN_PIN`, `CLEAR_LOGS_PIN`) and token-like strings (`1000.<hex>`). Never print them.
15. Read-only browser check of the changed screen at 1728×958 (and 390 px if layout changed), light + one dark theme.
16. Commit with a clear message (what the owner sees + why) and the attribution line; `git push origin master`.
17. Poll both addresses (`work.thinkhealth.in`, `training-dashboard-xfwl.vercel.app`) until a string unique to the change
    appears in the served JS (constants may be minified — pick a CSS class or text), then tell the owner it's live and
    **Ctrl + Shift + R**.
18. **Stored shapes (session 18 crash):** before pushing a change to anything stored (Mongo docs, localStorage), ask
    "what if a document in the *old* shape is read?" — people save between pushes, even within the hour. Read old
    shapes forgivingly on the server (like `upgrade` for `reportDashboards`) and add a test with an old document.
    Also run `npm test` and `git fetch` + `git log HEAD..origin/master` (another session may have pushed).

**Safe-by-default suggestions for what to build next** (each small, additive, reversible):
- **Read-only first:** new Reports datasets / dashboards, new KPI tiles, new ticker lines — they can't damage data.
- **Behind Admin first:** new connections and tools (like Zoho Analytics) start Admin-only; widen after the owner tries.
- **Additive fields** on existing events (like `people`) rather than new kinds; old entries keep working.
- **Browser-only rules first** (they don't refuse old tabs' writes); move to the server only with the owner's OK and a
  note to the team (an old tab would lose its change silently).
- **One release per idea:** small commits the owner can try live within minutes; don't bundle unrelated changes.
- **Undo path:** every board action is a revertable `cardEvents` entry; keep new actions that way (no direct edits of
  Zoho data, no deletes of entries without the owner's explicit OK and an archive copy).

import { test } from "node:test";
import assert from "node:assert/strict";
import { favouritePages, pageOf } from "@/lib/pageFirst";

// Made-up data only.
const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 3);
const use = {
  "/accounts": { n: 20, last: now },
  "/quotations": { n: 10, last: now - DAY },
  "/overview": { n: 8, last: now },
  "/items": { n: 30, last: now - 35 * DAY }, // used a lot, but over a month ago: faded
  "/calendar": { n: 2, last: now }, // only twice
};

test("pageOf groups a page by its first part", () => {
  assert.equal(pageOf("/accounts"), "/accounts");
  assert.equal(pageOf("/quotations/123?x=1"), "/quotations");
  assert.equal(pageOf("/"), "/");
});

test("favouritePages: most used first, leaving out the page you're on, faded and rarely used ones", () => {
  assert.deepEqual(favouritePages("/accounts", 3, now, use), ["/quotations", "/overview"]);
  assert.deepEqual(favouritePages("/overview", 3, now, use), ["/accounts", "/quotations"]);
  assert.deepEqual(favouritePages("/calendar", 1, now, use), ["/accounts"]);
  assert.deepEqual(favouritePages("/accounts", 3, now, {}), []);
});

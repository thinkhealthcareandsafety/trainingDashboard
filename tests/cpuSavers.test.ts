// Vercel CPU (4 Dec, over the free 4 h a month): idle tabs check less often, but never slower while someone uses them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { IDLE_AFTER_MS, IDLE_EVERY_MS, liveCheckDue } from "@/lib/live";

test("a tab in use checks on every tick, exactly as before", () => {
  assert.equal(liveCheckDue(0, 5_000, true), true);
  assert.equal(liveCheckDue(IDLE_AFTER_MS - 1, 5_000, true), true);
});

test("an idle tab checks every 20 s", () => {
  assert.equal(liveCheckDue(IDLE_AFTER_MS, 5_000, true), false);
  assert.equal(liveCheckDue(IDLE_AFTER_MS + 60_000, IDLE_EVERY_MS - 1, true), false);
  assert.equal(liveCheckDue(IDLE_AFTER_MS + 60_000, IDLE_EVERY_MS, true), true);
});

test("faster watchers (quiz board, portal) never back off", () => {
  assert.equal(liveCheckDue(10 * IDLE_AFTER_MS, 1_000, false), true);
});

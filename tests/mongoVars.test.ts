import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// 4 Dec: an edit turned "$$ROOT" into "$ROOT" (a field that doesn't exist), so every document got the same hash and
// changed Zoho / Sales documents stopped coming through. Mongo's system variables always take two dollar signs.
const VARS = ["ROOT", "CURRENT", "NOW", "REMOVE", "this", "value"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

test("Mongo variables keep both dollar signs", () => {
  const bad = files("src").flatMap((f) =>
    readFileSync(f, "utf8").split("\n").flatMap((line, i) => (VARS.some((v) => new RegExp(`(^|[^$])"\\$${v}"`).test(line)) ? [`${f}:${i + 1}`] : [])));
  assert.deepEqual(bad, []);
});

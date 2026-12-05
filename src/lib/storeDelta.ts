/*
 * Team data, only what changed (5 Dec, Vercel CPU). Any card save made /api/store send every open tab the whole card log
 * again (~2.4 MB of JSON built on the server each time). The server already keeps the card log in 128 parts, each with
 * its own fingerprint (cachedRead.ts). The browser now says which parts it has (a short code per part) and gets only the
 * parts that moved; small collections come only when they changed. Used by the route and by the browser (store.tsx).
 */

export const PARTS = 128;
const CODE = 6; // characters per part in the browser's list

/** More card log ids saved between two pulls than this: the next pull takes the card log whole (keeps the address short). */
export const MAX_SAVED_IDS = 40;

/**
 * The version string ("member|fp|fp|fp|fp", /api/store) with one collection's part blanked, so the next pull sends that
 * collection whole and the rest only if they changed. A version that isn't in that shape is dropped entirely.
 */
export function dropVersionPart(v: string, index: number): string {
  const parts = v.split("|");
  if (index < 0 || parts.length < index + 2) return "";
  parts[index + 1] = "";
  return parts.join("|");
}

/** A short, fixed-width code for one part's fingerprint ("" = an empty part). */
export function partCode(fp: string | undefined): string {
  if (!fp) return "-".repeat(CODE);
  let h1 = 0x811c9dc5, h2 = 0x1234567;
  for (let i = 0; i < fp.length; i++) {
    const c = fp.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
  }
  return ((h1 % 46656) * 46656 + (h2 % 46656)).toString(36).padStart(CODE, "0").slice(-CODE);
}

/** Every part's code in order: what the browser sends back as `p`. */
export const partsKey = (fps: Map<number, string>): string => Array.from({ length: PARTS }, (_, b) => partCode(fps.get(b))).join("");

/** What changed in the card log since the browser's `p`, or null when the browser should take it whole. */
export type PartsDelta = { moved: number[]; docs: unknown[]; b: number[]; gone: string[]; p: string };

type Parts = { fp: Map<number, string>; byId: Map<string, { b: number; doc: unknown }> };

/**
 * The parts whose code differs from the browser's, plus the parts of the ids the browser saved since its last pull (a
 * save the server refused then comes back as it really is; an id the server doesn't have goes in `gone`).
 * `strip` turns a stored document into what the browser gets (no `_id`).
 */
export function partsDelta(parts: Parts, browserKey: string, saved: string[], strip: (doc: unknown) => unknown): PartsDelta | null {
  if (browserKey.length !== PARTS * CODE) return null;
  const moved = new Set<number>();
  for (let b = 0; b < PARTS; b++) if (browserKey.slice(b * CODE, b * CODE + CODE) !== partCode(parts.fp.get(b))) moved.add(b);
  const gone: string[] = [];
  for (const id of saved) {
    const e = parts.byId.get(id);
    if (e) moved.add(e.b);
    else gone.push(id);
  }
  const docs: unknown[] = [], b: number[] = [];
  if (moved.size) for (const e of parts.byId.values()) if (moved.has(e.b)) { docs.push(strip(e.doc)); b.push(e.b); }
  return { moved: [...moved].sort((x, y) => x - y), docs, b, gone, p: partsKey(parts.fp) };
}

/**
 * The browser's side: its card log (with each document's part) patched by a delta, in the server's own order — a changed
 * document stays in place, gone ones drop out, new ones go at the end (cachedRead.ts readParts).
 */
export function applyPartsDelta<T extends { id: string }>(docs: T[], partOf: Map<string, number>, d: PartsDelta): { docs: T[]; partOf: Map<string, number> } {
  const moved = new Set(d.moved), gone = new Set(d.gone);
  const fresh = new Map<string, { doc: T; b: number }>();
  d.docs.forEach((doc, i) => fresh.set((doc as T).id, { doc: doc as T, b: d.b[i] }));
  const out: T[] = [], outPart = new Map<string, number>();
  for (const doc of docs) {
    if (gone.has(doc.id)) continue;
    const f = fresh.get(doc.id);
    if (f) { out.push(f.doc); outPart.set(doc.id, f.b); fresh.delete(doc.id); continue; }
    const b = partOf.get(doc.id);
    if (b !== undefined && moved.has(b)) continue; // its part moved and it isn't there any more
    out.push(doc);
    if (b !== undefined) outPart.set(doc.id, b); // (a local save the server hasn't answered for yet has no part)
  }
  for (const [id, { doc, b }] of fresh) { out.push(doc); outPart.set(id, b); }
  return { docs: out, partOf: outPart };
}

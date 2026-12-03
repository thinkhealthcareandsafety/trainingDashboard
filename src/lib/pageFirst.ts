/*
 * The page you're on goes first (owner, 3 Dec: "massive loading timers … focus more loading power to those specific
 * pages … rest can slowly go into sleep"). While the database is throttled, every request shares one slow pipe, so:
 *  - the page's own requests are watched (the same watcher the loading bar uses);
 *  - the shared background loads (team data, trainings, Zoho lists) wait until the page has what it asked for;
 *  - each person's most-used pages are counted in their own browser, and once the page is quiet the top few are made
 *    ready ahead (their code, and the main list of the three heaviest pages), so they open at once.
 * Nothing here writes anywhere but this browser's localStorage.
 */

type T = { active: Map<number, number>; next: number; acted: number; bg: boolean; subs: Set<() => void> };
type W = Window & { __thLoad3?: T };

const USER_WINDOW_MS = 2500; // a request this soon after a click / key / page change counts as the person's
const GIVE_UP_MS = 60_000;
const QUIET = [/\/api\/changes/, /\/api\/portal\/changes/, /\/api\/zoho\/sync$/, /\/api\/progress\/presence/];

/** Watches the page's own requests (anything asked for just after a click, a key, a page change or the first load). */
export function loadTracker(): T {
  const w = window as W;
  if (w.__thLoad3) return w.__thLoad3;
  const t: T = { active: new Map(), next: 0, acted: performance.now(), bg: false, subs: new Set() };
  w.__thLoad3 = t;
  const tell = () => t.subs.forEach((f) => f());
  const act = () => { t.acted = performance.now(); };
  window.addEventListener("pointerdown", act, true);
  window.addEventListener("keydown", act, true);
  window.addEventListener("popstate", act);
  const real = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const path = url.split("?")[0];
    const quiet = t.bg || (QUIET.some((r) => r.test(path)) && !(method === "POST" && /\/api\/zoho\/sync$/.test(path))); // "Sync now" shows it
    if (quiet || performance.now() - t.acted > USER_WINDOW_MS) return real(input, init);
    const id = t.next++;
    t.active.set(id, performance.now());
    tell();
    return real(input, init).finally(() => { t.active.delete(id); tell(); });
  };
  return t;
}

/** The oldest page request still worth waiting for (started less than a minute ago), or null. */
export function oldestRequest(t: T, now: number): number | null {
  let first: number | null = null;
  for (const [id, at] of t.active) {
    if (now - at > GIVE_UP_MS) { t.active.delete(id); continue; }
    if (first === null || at < first) first = at;
  }
  return first;
}

/** A background request: never shown on the loading bar and never counted as the page's own. */
export function bgFetch(input: string, init?: RequestInit): Promise<Response> {
  if (typeof window === "undefined") return fetch(input, init);
  const t = loadTracker();
  t.bg = true;
  try { return window.fetch(input, init); } finally { t.bg = false; }
}

let settled: Promise<void> | null = null;
/**
 * Resolves once the page's own first requests are done (quiet for a moment), or after 20 s at most — the shared
 * background loads wait on it so the page gets the whole pipe first. Once per visit to the site.
 */
export function pageSettled(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (settled) return settled;
  const t = loadTracker();
  const start = performance.now();
  settled = new Promise((done) => {
    let quietSince = 0;
    const iv = setInterval(() => {
      const now = performance.now();
      if (now - start > 20_000) { clearInterval(iv); return done(); }
      if (now - start < 600) return; // the page's components ask for their data in the first moment
      if (oldestRequest(t, now) !== null) { quietSince = 0; return; }
      quietSince ||= now;
      if (now - quietSince >= 800) { clearInterval(iv); done(); }
    }, 200);
  });
  return settled;
}

// ---- Ready-ahead copies of the heaviest pages' main list ----

/** The pages whose main list is worth getting ready ahead, and the address it comes from (plain reads only). */
export const READY_AHEAD: Record<string, string> = {
  "/accounts": "/api/accounts",
  "/training-management": "/api/training-management",
  "/overview": "/api/overview",
};
const KEEP_MS = 5 * 60_000; // a ready copy older than this isn't used
const ready = new Map<string, { at: number; res: Promise<Response> }>();

/** Gets a page's main list ready in the background (at most once per 5 minutes). */
export function readyAhead(url: string) {
  const had = ready.get(url);
  if (had && Date.now() - had.at < KEEP_MS) return;
  const res = bgFetch(url, { cache: "no-store" }).then((r) => { if (!r.ok) ready.delete(url); return r; });
  res.catch(() => ready.delete(url));
  ready.set(url, { at: Date.now(), res });
}

/**
 * The page's main list: the ready copy at once when there is one (then `fresh` with the newest, quietly), else a normal
 * request. `use` gets the JSON each time.
 */
export function loadMain<J>(url: string, use: (j: J, fresh: boolean) => void, fail: () => void) {
  const had = ready.get(url);
  ready.delete(url);
  const live = () => fetch(url, { cache: "no-store" }).then((r) => r.json() as Promise<J>);
  if (had && Date.now() - had.at < KEEP_MS) {
    had.res.then((r) => r.clone().json() as Promise<J>).then((j) => use(j, false)).catch(() => {});
    // The newest quietly after (the server answers this one from its own memory).
    setTimeout(() => { bgFetch(url, { cache: "no-store" }).then((r) => r.json() as Promise<J>).then((j) => use(j, true)).catch(() => {}); }, 1500);
    return;
  }
  live().then((j) => use(j, true)).catch(fail);
}

// ---- Which pages each person uses ----

const USE_KEY = "th.pageUse.v1";
type Use = Record<string, { n: number; last: number }>;

/** The page's group ("/accounts/x" counts as "/accounts"). */
export const pageOf = (path: string) => "/" + (path.split("?")[0].split("/")[1] ?? "");

/** Counts a visit (older visits fade: each 7 days halves them). */
export function countVisit(path: string, now = Date.now()) {
  const p = pageOf(path);
  if (p === "/") return;
  try {
    const use = JSON.parse(localStorage.getItem(USE_KEY) ?? "{}") as Use;
    const had = use[p];
    const n = had ? had.n * Math.pow(0.5, (now - had.last) / (7 * 86_400_000)) : 0;
    use[p] = { n: n + 1, last: now };
    localStorage.setItem(USE_KEY, JSON.stringify(use));
  } catch {}
}

/** This person's most-used pages, most first, leaving out `except` (only pages visited a few times). */
export function favouritePages(except: string, max = 3, now = Date.now(), use?: Use): string[] {
  let u = use;
  if (!u) { try { u = JSON.parse(localStorage.getItem(USE_KEY) ?? "{}") as Use; } catch { u = {}; } }
  const here = pageOf(except);
  return Object.entries(u ?? {})
    .map(([p, v]) => [p, v.n * Math.pow(0.5, (now - v.last) / (7 * 86_400_000))] as const)
    .filter(([p, n]) => p !== here && n >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([p]) => p);
}

// Watch from the very start, so the page's first requests are counted before any component asks for its data.
if (typeof window !== "undefined") loadTracker();

/** Pages that show the shared team data or trainings themselves: there it is the page's own data and loads at once. */
const SHARED_PAGES = ["/overview", "/calendar", "/follow-up", "/dashboard"];
/** When the shared background loads may start: at once on pages that show them, else once the page has its data. */
export function afterPage(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (SHARED_PAGES.includes(pageOf(window.location.pathname))) return Promise.resolve();
  return pageSettled();
}

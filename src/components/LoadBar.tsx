"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/*
 * Owner, 26 Nov: "a loader on every screen — a bar that fills, with the seconds counting — so nobody thinks it's stuck".
 * Watches the page's own requests: anything asked for just after a click, a key, a page change or the first load. The
 * background checks (live updates each few seconds, the sync heartbeat, polls) start on their own timers, so they never
 * show it. Appears only if something takes longer than a moment.
 * Owner, 2 Dec ("the loader is mega stuck, also looks ass"): each request counts for at most a minute (the server gives
 * up at 60 s anyway, so anything older is hung or long-lived), and it's a slim bar with a small calm pill.
 */

const SHOW_AFTER_MS = 350;
const USER_WINDOW_MS = 2500; // a request this soon after a click / key / page change counts as the person's
const GIVE_UP_MS = 60_000;
const QUIET = [/\/api\/changes/, /\/api\/portal\/changes/, /\/api\/zoho\/sync$/, /\/api\/progress\/presence/];

type T = { active: Map<number, number>; next: number; acted: number; subs: Set<() => void> };
type W = Window & { __thLoad2?: T };

function tracker(): T {
  const w = window as W;
  if (w.__thLoad2) return w.__thLoad2;
  const t: T = { active: new Map(), next: 0, acted: performance.now(), subs: new Set() };
  w.__thLoad2 = t;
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
    const quiet = QUIET.some((r) => r.test(path)) && !(method === "POST" && /\/api\/zoho\/sync$/.test(path)); // "Sync now" shows it
    if (quiet || performance.now() - t.acted > USER_WINDOW_MS) return real(input, init);
    const id = t.next++;
    t.active.set(id, performance.now());
    tell();
    return real(input, init).finally(() => { t.active.delete(id); tell(); });
  };
  return t;
}

/** The oldest request still worth waiting for (started less than a minute ago), or null. */
function oldest(t: T, now: number): number | null {
  let first: number | null = null;
  for (const [id, at] of t.active) {
    if (now - at > GIVE_UP_MS) { t.active.delete(id); continue; }
    if (first === null || at < first) first = at;
  }
  return first;
}

export function LoadBar() {
  const path = usePathname();
  const [state, setState] = useState<{ on: boolean; secs: number; fill: number; done: boolean }>({ on: false, secs: 0, fill: 0, done: false });
  const shown = useRef(false);

  useEffect(() => { const t = tracker(); t.acted = performance.now(); }, [path]);

  useEffect(() => {
    const t = tracker();
    let hide: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const now = performance.now(), since = oldest(t, now);
      if (since !== null) {
        const ms = now - since;
        if (ms < SHOW_AFTER_MS && !shown.current) return;
        shown.current = true;
        clearTimeout(hide);
        // Fills fast at first, then slower, never quite full until it's done.
        setState({ on: true, secs: Math.floor(ms / 1000), fill: 95 * (1 - Math.exp(-ms / 6000)), done: false });
      } else if (shown.current) {
        shown.current = false;
        setState((s) => ({ ...s, fill: 100, done: true }));
        hide = setTimeout(() => setState({ on: false, secs: 0, fill: 0, done: false }), 450);
      }
    };
    t.subs.add(tick);
    const iv = setInterval(tick, 200);
    return () => { t.subs.delete(tick); clearInterval(iv); clearTimeout(hide); };
  }, []);

  if (!state.on) return null;
  const label = state.done ? "Done" : state.secs < 2 ? "Loading" : state.secs < 15 ? `Loading · ${state.secs}s` : `Still working · ${state.secs}s`;
  // Inline colours with fallbacks: the coordinators' portal has its own stylesheet without the staff theme's names.
  const brand = "var(--brand, var(--action, #034f72))", line = "var(--line, #d3dfe7)";
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[9999] transition-opacity duration-300" style={{ opacity: state.done ? 0 : 1 }}>
      <div className="h-[2px] w-full origin-left transition-transform duration-300 ease-out" style={{ background: brand, transform: `scaleX(${state.fill / 100})` }} />
      <div className="absolute left-1/2 top-2.5 flex -translate-x-1/2 items-center gap-2 rounded-full py-1.5 pl-2 pr-3 text-[12.5px] font-medium backdrop-blur"
        style={{ border: `1px solid ${line}`, background: "color-mix(in srgb, var(--surface, #fff) 94%, transparent)", color: "var(--ink-2, #3a5263)", boxShadow: "0 8px 24px -10px rgba(0,0,0,.35)" }}>
        {state.done
          ? <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="var(--low, #15803d)" strokeWidth="2" aria-hidden><path d="M3.5 8.5l3 3 6-7" /></svg>
          : <span className="size-3.5 animate-spin rounded-full" style={{ border: `2px solid ${line}`, borderTopColor: brand }} aria-hidden />}
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{label}</span>
      </div>
    </div>
  );
}

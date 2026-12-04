"use client";

import { useEffect, useRef } from "react";

/** The same event as store.ZOHO_SYNCED (kept here as a string so store.tsx can import this file without a cycle). */
const ZOHO_SYNCED = "th:zoho-synced";

/*
 * Live refresh (owner, 13 Nov: "whatever I do it should show up immediately without me having to refresh"). One watcher per
 * tab asks /api/changes every few seconds while the tab is visible (and at once when it comes back), and tells the page
 * what changed:
 *  - TEAM_CHANGED: the team's shared data (the store pulls it);
 *  - ZOHO_SYNCED:  our Zoho copies (a sync brought something, or the dashboard just changed a document) — the boards,
 *                  Quotations and the story reload their Zoho data on it;
 *  - WORK_CHANGED: quotations, Trainings, the coordinators' portal — those pages reload.
 * Pages subscribe with useLive(); nothing reloads the whole page, and an open form isn't touched.
 */
export const TEAM_CHANGED = "th:team-changed";
export const WORK_CHANGED = "th:work-changed";
const EVERY_MS = 5000;
/*
 * Idle tabs (4 Dec, Vercel CPU over the free 4 h a month: ~4,000 checks in 12 h, mostly from screens left open): a staff
 * tab nobody has touched for 2 minutes checks every 20 s; the first touch, key or mouse move checks at once and goes back
 * to every 5 s. Anyone using the dashboard sees changes exactly as before. Not for faster pages (quiz board) or the portal.
 */
export const IDLE_AFTER_MS = 2 * 60_000, IDLE_EVERY_MS = 20_000;
let lastInput = Date.now();
let inputHooked = false;
const onInput: (() => void)[] = [];
/** Whether a timed check runs now: always while the tab is in use; every IDLE_EVERY_MS once idle (idle-aware watchers only). */
export function liveCheckDue(idleMs: number, sinceCheckMs: number, idleAware: boolean): boolean {
  return !idleAware || idleMs < IDLE_AFTER_MS || sinceCheckMs >= IDLE_EVERY_MS;
}
/** When the person last used this tab (shared by the live watcher and the sidebar's sync heartbeat). */
export function idleFor(now = Date.now()): number { return now - lastInput; }
/** Starts watching for use of the tab (once); `wake` runs when someone comes back after being idle. */
export function watchInput(wake?: () => void): () => void {
  if (wake) onInput.push(wake);
  if (!inputHooked && typeof window !== "undefined") {
    inputHooked = true;
    const used = () => {
      const wasIdle = idleFor() >= IDLE_AFTER_MS;
      lastInput = Date.now();
      if (wasIdle) for (const f of [...onInput]) f();
    };
    for (const ev of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"]) window.addEventListener(ev, used, { passive: true, capture: true });
  }
  return () => { const i = wake ? onInput.indexOf(wake) : -1; if (i >= 0) onInput.splice(i, 1); };
}

type Versions = { team: number; work: number; zoho: string };

/** Starts the tab's watcher; returns its stop. The portal watches /api/portal/changes (no staff sign-in there). */
/** `everyMs`: faster while something is happening live (owner, 21 Nov: the quiz board, a training day). */
export function watchChanges(url = "/api/changes", everyMs = EVERY_MS): () => void {
  let last: Versions | null = null;
  let stopped = false;
  let busy = false;
  let checkedAt = 0;
  const idleAware = url === "/api/changes" && everyMs === EVERY_MS;
  const check = async (force = false) => {
    if (busy || stopped || document.visibilityState !== "visible") return;
    if (!force && !liveCheckDue(idleFor(), Date.now() - checkedAt, idleAware)) return;
    busy = true;
    checkedAt = Date.now();
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) return;
      const v = (await r.json()) as Versions;
      if (last) {
        if (v.team !== last.team) window.dispatchEvent(new Event(TEAM_CHANGED));
        if (v.zoho !== last.zoho) window.dispatchEvent(new Event(ZOHO_SYNCED));
        if (v.work !== last.work) window.dispatchEvent(new Event(WORK_CHANGED));
      }
      last = v;
    } catch {
      // offline for a moment: the next check catches up
    } finally {
      busy = false;
    }
  };
  check(true);
  const t = setInterval(() => check(), everyMs);
  const unhook = idleAware ? watchInput(() => check(true)) : () => {};
  const onShow = () => { if (document.visibilityState === "visible") check(true); };
  document.addEventListener("visibilitychange", onShow);
  window.addEventListener("focus", onShow);
  return () => {
    stopped = true;
    clearInterval(t);
    unhook();
    document.removeEventListener("visibilitychange", onShow);
    window.removeEventListener("focus", onShow);
  };
}

/**
 * Reload when one of these changes ("work": quotations / Trainings / portal; "zoho": our Zoho copies; "team": shared
 * data). `load` is read fresh each time, so it can see the latest state (e.g. skip while a form has unsaved edits).
 */
export function useLive(load: () => void, topics: ("work" | "zoho" | "team")[], enabled = true) {
  const ref = useRef(load);
  useEffect(() => { ref.current = load; });
  const key = topics.join(",");
  useEffect(() => {
    if (!enabled) return;
    const names = key.split(",").map((t) => (t === "work" ? WORK_CHANGED : t === "zoho" ? ZOHO_SYNCED : TEAM_CHANGED));
    const run = () => ref.current();
    for (const n of names) window.addEventListener(n, run);
    return () => { for (const n of names) window.removeEventListener(n, run); };
  }, [key, enabled]);
}

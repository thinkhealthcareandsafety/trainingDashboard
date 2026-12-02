"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/*
 * The sliding column board (Follow-ups, 30 Sept; Accounts, 2 Dec): columns side by side, never a horizontal page scroll.
 * As many columns as fit at their minimum width; the rest slide in with ◀ ▶, the arrow keys or a swipe; the board ends at
 * the bottom of the window and each column scrolls on its own (body marked data-col-body, height var(--fu-col-h)).
 */
// As many columns as fit at MIN_COL_W (enough for the column name); the rest slide in with ◀ ▶,
// the arrow keys or a swipe. A wide screen shows every column.
export const MIN_COL_W = 184;
export const GAP_PX = 8; // gap-2
const MIN_COL_H = 280;

/** How many columns fit in the board's width, and which one is first on screen. */
export function useColumnWindow(total: number, minWidth = MIN_COL_W) {
  const viewRef = useRef<HTMLDivElement>(null);
  const [perView, setPerView] = useState(Math.min(7, total));
  const [offset, setOffset] = useState(0);
  // Never below 0: right after switching boards, perView can briefly be larger than the new column count.
  const maxOffset = Math.max(0, total - perView);

  useLayoutEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const measure = () => setPerView(Math.max(1, Math.min(total, Math.floor((el.clientWidth + GAP_PX) / (minWidth + GAP_PX)))));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [total, minWidth]);
  useEffect(() => setOffset((o) => Math.max(0, Math.min(o, maxOffset))), [maxOffset]);

  const move = useCallback((step: number) => setOffset((o) => Math.max(0, Math.min(maxOffset, o + step))), [maxOffset]);

  // ← / → move the board, unless someone is typing or a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true]") || document.querySelector("[role=dialog], [role=alertdialog]")) return;
      e.preventDefault();
      move(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  // Horizontal swipe on touch screens; vertical swipes keep scrolling the column.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = touch.current;
      touch.current = null;
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    },
  };
  return { viewRef, perView, offset, maxOffset, move, swipe };
}

/** Column height that makes the board end at the bottom of the window, whatever the header wraps to. */
export function useFitHeight() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [colH, setColH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const fit = () => {
      const body = page.querySelector<HTMLElement>("[data-col-body]");
      const main = page.parentElement;
      if (!body || !main) return;
      // Space the layout keeps below the page (bottom tab bar on small screens), net of the page's own margin.
      const reserve = parseFloat(getComputedStyle(main).paddingBottom) + parseFloat(getComputedStyle(page).marginBottom);
      const bottom = page.getBoundingClientRect().bottom + window.scrollY;
      const next = Math.max(MIN_COL_H, Math.floor(body.clientHeight + window.innerHeight - reserve - bottom));
      setColH((h) => (h === next ? h : next));
    };
    fit();
    const late = setTimeout(fit, 600); // after the page's entry animation
    const ro = new ResizeObserver(fit);
    ro.observe(page);
    window.addEventListener("resize", fit);
    return () => {
      clearTimeout(late);
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  return { pageRef, colH };
}

/** ◀ / ▶ — slides the board one column left or right. */
export function SlideButton({ dir, disabled, onClick }: { dir: "left" | "right"; disabled: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "left" ? "Show columns to the left" : "Show columns to the right"}
      title={dir === "left" ? "Previous column" : "Next column"}
      className="grid size-7 place-items-center rounded-md border border-line bg-surface text-ink-2 transition hover:border-line-strong hover:text-ink disabled:cursor-default disabled:opacity-35 disabled:hover:border-line disabled:hover:text-ink-2"
    >
      <svg viewBox="0 0 10 10" className="size-2.5" fill="currentColor" aria-hidden>
        {dir === "left" ? <path d="M7.5 1 2 5l5.5 4z" /> : <path d="M2.5 1 8 5 2.5 9z" />}
      </svg>
    </button>
  );
}

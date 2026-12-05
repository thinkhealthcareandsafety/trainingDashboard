"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Announcement, CalendarEntry, CardEvent, Member, TickerItem, TrainingsResponse } from "./types";
import { addDays, ymd } from "./dates";
import { buildTickerItems } from "./ticker";
import { cascadeOf } from "./cascade";
import { useSession } from "./session";
import { boardsFor, ownsEntry } from "./roles";
import { TEAM_CHANGED, watchChanges } from "./live";
import { afterPage, bgFetch } from "./pageFirst";
import { MAX_SAVED_IDS, applyPartsDelta, dropVersionPart, type PartsDelta } from "./storeDelta";

// Calendar entries, announcements, members and the boards' change log are cached in the browser and, when the server
// has MONGODB_URI configured, shared with the whole team through /api/store (only changed documents are sent).
// (The old follow-up tasks were removed on 13 Nov 2026: nothing showed them any more.)

const KEYS = {
  entries: "th.entries.v2",
  announcements: "th.announcements.v2",
  members: "th.members.v1",
  cardEvents: "th.cardEvents.v1",
  tickerSnooze: "th.tickerSnooze.v1",
};

function load<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {}
  return fallback();
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

const uid = () => Math.random().toString(36).slice(2, 10);

/** A revert waiting for "Revert all": the changes picked, and the later steps of their flow that go with them. */
export type PendingRevert = { targets: CardEvent[]; later: CardEvent[]; by: string };

type SharedName = "entries" | "announcements" | "members" | "cardEvents";
type SharedDoc = { id: string } & Record<string, unknown>;
const SHARED: SharedName[] = ["entries", "announcements", "members", "cardEvents"];
// The team's changes show up on everyone's screen within seconds: the live watcher (live.ts) says when something changed,
// and the store pulls then (owner, 13 Nov). This slower pull is only the safety net — and a tab brought back pulls at once.
const PULL_MS = 60_000;

function seedEntries(today: Date): CalendarEntry[] {
  const c = new Date().toISOString();
  const e = (days: number, p: Omit<CalendarEntry, "id" | "date" | "createdAt">): CalendarEntry => ({
    ...p,
    id: uid(),
    date: ymd(addDays(today, days)),
    createdAt: c,
    demo: true,
  });
  return [
    e(0, { type: "meeting", title: "Client call — Orion IT Park", startTime: "11:00", endTime: "11:30", allDay: false }),
    e(2, { type: "meeting", title: "Audit prep with trainers", startTime: "15:00", endTime: "16:00", allDay: false }),
    e(4, { type: "event", title: "AED stock review", allDay: true }),
  ];
}

function seedAnnouncements(today: Date): Announcement[] {
  return [
    { id: "a1", text: "New AED Awareness course launches 1 Oct", priority: "low", startsAt: addDays(today, -2).toISOString(), endsAt: addDays(today, 10).toISOString(), demo: true },
  ];
}

/** Window event fired when a Zoho sync has finished (new data in the copy) — pages reload their Zoho data on it. */
export const ZOHO_SYNCED = "th:zoho-synced";

export interface Toast {
  id: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface Store {
  ready: boolean;
  now: Date;
  data: TrainingsResponse | null;
  syncing: boolean;
  refresh: () => Promise<void>;
  /** "team" = shared through MongoDB; "browser" = this device only. */
  storage: "team" | "browser";
  /** Zoho Books users (owners) and customers (clients) for pickers. */
  team: string[];
  customers: string[];

  entries: CalendarEntry[];
  saveEntry: (e: CalendarEntry) => void;
  deleteEntry: (id: string) => void;

  /** Follow-ups board: people using it, and every change they made to a card (revertable). */
  members: Member[];
  /** Adds a member (id given when the server already set their PIN under it). */
  addMember: (name: string, id?: string) => Member;
  cardEvents: CardEvent[];
  addCardEvents: (events: Omit<CardEvent, "id" | "at">[]) => CardEvent[];
  /** Adds ready-made events (e.g. Zoho notices with deterministic ids), skipping ids already recorded. */
  recordCardEvents: (events: CardEvent[]) => void;
  /**
   * Reverts changes (one id, or several together). When that would also revert later steps of the flow (cascade.ts),
   * it asks first: the request waits in `pendingRevert` until confirmed.
   */
  revertCardEvent: (id: string | string[], by: string) => void;
  pendingRevert: PendingRevert | null;
  confirmRevert: () => void;
  cancelRevert: () => void;
  /** Wipes every card event for the whole team (PIN-locked on the server). */
  /** No cardIds = everything, which also needs `confirm` (the word typed in the popup). */
  clearCardEvents: (pin: string, by: string, cardIds?: string[], confirm?: string) => Promise<{ ok: boolean; cleared?: number; error?: string }>;

  announcements: Announcement[];

  ticker: TickerItem[];
  snoozeTicker: (id: string, hours: number) => void;

  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside <StoreProvider>");
  return s;
}

export function newId() {
  return uid();
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // The team data and Zoho data need a signed-in session (the API refuses otherwise).
  const { verified, member } = useSession();
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [data, setData] = useState<TrainingsResponse | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [cardEvents, setCardEvents] = useState<CardEvent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [tickerSnooze, setTickerSnooze] = useState<Record<string, string>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [meta, setMeta] = useState<{ team: string[]; customers: string[] }>({ team: [], customers: [] });
  // Saves are gated on this state (not a ref) so the empty initial state is never written
  // over stored data, including during React's dev double-mount.
  const [hydrated, setHydrated] = useState(false);

  // Load persisted state once on the client (avoids SSR/hydration mismatch).
  useEffect(() => {
    const today = new Date();
    setEntries(load(KEYS.entries, () => seedEntries(today)));
    setMembers(load(KEYS.members, () => []));
    setCardEvents(load(KEYS.cardEvents, () => []));
    // Gone from the app: live Zoho customers replaced th.leads; the old follow-up tasks were removed (13 Nov).
    try { for (const k of ["th.leads.v1", "th.followups.v2", "th.removedTriggers.v2"]) localStorage.removeItem(k); } catch {}
    setAnnouncements(load(KEYS.announcements, () => seedAnnouncements(today)));
    setTickerSnooze(load(KEYS.tickerSnooze, () => ({})));
    setHydrated(true);
  }, []);

  // ---- Team storage (MongoDB via /api/store) ----
  const [remote, setRemote] = useState(false);
  const inflight = useRef(0);
  const lastLocalChange = useRef(0);
  const synced = useRef<Record<SharedName, Map<string, string>>>({
    entries: new Map(), announcements: new Map(), members: new Map(), cardEvents: new Map(),
  });
  // The card log's parts as the server last sent them (storeDelta.ts): the next pull gets only the parts that moved.
  const cardParts = useRef<{ p: string; partOf: Map<string, number> }>({ p: "", partOf: new Map() });
  const cardEventsNow = useRef<CardEvent[]>([]);
  useEffect(() => { cardEventsNow.current = cardEvents; }, [cardEvents]);
  const applyServer = useCallback((json: Record<string, unknown>) => {
    const kept = new Set((json.kept as string[] | undefined) ?? []);
    const delta = json.cardEventsDelta as PartsDelta | undefined;
    const docsOf = (c: SharedName): SharedDoc[] => (json[c] as SharedDoc[]) ?? [];
    let cards: CardEvent[] | null = null;
    if (delta) {
      const next = applyPartsDelta(cardEventsNow.current, cardParts.current.partOf, delta);
      cards = next.docs;
      cardParts.current = { p: delta.p, partOf: next.partOf };
    } else if (!kept.has("cardEvents")) {
      cards = (json.cardEvents as CardEvent[]) ?? [];
      const parts = json.cardEventsParts as { p: string; b: number[] } | undefined;
      cardParts.current = parts ? { p: parts.p, partOf: new Map(cards.map((d, i) => [d.id, parts.b[i]])) } : { p: "", partOf: new Map() };
    }
    for (const c of SHARED) {
      if (c === "cardEvents") { if (cards) synced.current[c] = new Map(cards.map((d) => [d.id, JSON.stringify(d)])); }
      else if (!kept.has(c)) synced.current[c] = new Map(docsOf(c).map((d) => [d.id, JSON.stringify(d)]));
    }
    if (!kept.has("entries")) setEntries((json.entries as CalendarEntry[]) ?? []);
    if (!kept.has("announcements")) setAnnouncements((json.announcements as Announcement[]) ?? []);
    if (!kept.has("members")) setMembers((json.members as Member[]) ?? []);
    if (cards) { cardEventsNow.current = cards; setCardEvents(cards); }
  }, []);

  useEffect(() => {
    if (!verified) setRemote(false); // signed out: stop syncing team data
  }, [verified]);

  // The version of the team data this tab last took in full: the server answers "same" while nothing changed (27 Oct —
  // the free database's weekly transfer limit). Cleared on every save, so a change the server refused still disappears
  // at the next pull.
  const version = useRef("");
  // Card log ids saved since the last pull: the server sends their parts back as it has them (a refused save disappears).
  const savedCards = useRef(new Set<string>());
  useEffect(() => {
    if (!hydrated || !verified) return;
    let stop = false;
    const pull = async (first: boolean) => {
      try {
        const sent = [...savedCards.current];
        const q = new URLSearchParams();
        if (version.current) {
          q.set("v", version.current);
          if (cardParts.current.p) q.set("p", cardParts.current.p);
          if (sent.length) q.set("s", sent.join(","));
        }
        const res = await bgFetch(`/api/store${q.size ? `?${q}` : ""}`, { cache: "no-store" });
        const json = await res.json();
        if (stop || !json.enabled || json.error || json.same) return;
        // Never overwrite edits that haven't reached the server yet.
        if (!first && (inflight.current > 0 || Date.now() - lastLocalChange.current < 5000)) return;
        const hasData = json.cardEventsDelta || (json.kept as string[] | undefined)?.length || SHARED.some((c) => ((json[c] as unknown[]) ?? []).length > 0);
        // First connect to an empty database: keep local data and let the push effects upload it.
        if (first && !hasData) setRemote(true);
        else {
          applyServer(json);
          version.current = typeof json.v === "string" ? json.v : "";
          if (version.current) for (const id of sent) savedCards.current.delete(id);
          else savedCards.current.clear();
          setRemote(true);
        }
      } catch {}
    };
    // The page you opened goes first (owner, 3 Dec): the team data waits until it has what it asked for.
    void afterPage().then(() => { if (!stop) pull(true); });
    // A hidden tab waits: it pulls again the moment it's shown (below).
    const t = setInterval(() => { if (document.visibilityState === "visible") pull(false); }, PULL_MS);
    const onShow = () => { if (document.visibilityState === "visible") pull(false); };
    // Someone changed the team's data: pull now, and once more a moment later in case this tab was mid-save (a pull waits
    // 5 s after a local change so it doesn't undo it).
    let again: ReturnType<typeof setTimeout> | undefined;
    const onTeam = () => { pull(false); clearTimeout(again); again = setTimeout(() => pull(false), 5500); };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    window.addEventListener(TEAM_CHANGED, onTeam);
    const unwatch = watchChanges();
    return () => {
      stop = true;
      clearInterval(t);
      clearTimeout(again);
      unwatch();
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
      window.removeEventListener(TEAM_CHANGED, onTeam);
    };
  }, [hydrated, verified, applyServer]);

  const push = useCallback((c: SharedName, docs: SharedDoc[]) => {
    const prev = synced.current[c];
    const next = new Map(docs.map((d) => [d.id, JSON.stringify(d)]));
    const upserts = docs.filter((d) => prev.get(d.id) !== next.get(d.id));
    const deletes = [...prev.keys()].filter((id) => !next.has(id));
    synced.current[c] = next;
    if (!upserts.length && !deletes.length) return;
    inflight.current++;
    lastLocalChange.current = Date.now();
    // The next pull checks what was saved (5 Dec): card log ids by name (only their parts come back; too many → take it
    // whole), any other collection whole — so a change the server refused still disappears.
    if (c === "cardEvents") {
      for (const d of upserts) savedCards.current.add(d.id);
      for (const id of deletes) savedCards.current.add(id);
      if (savedCards.current.size > MAX_SAVED_IDS) { version.current = ""; savedCards.current.clear(); }
    } else version.current = dropVersionPart(version.current, SHARED.indexOf(c));
    fetch("/api/store", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ collection: c, upserts, deletes }) })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
      })
      .catch(() => {
        synced.current[c] = prev; // retry on the next change
      })
      .finally(() => {
        inflight.current--;
      });
  }, []);

  useEffect(() => { if (remote) push("entries", entries as unknown as SharedDoc[]); }, [remote, entries, push]);
  useEffect(() => { if (remote) push("announcements", announcements as unknown as SharedDoc[]); }, [remote, announcements, push]);
  useEffect(() => { if (remote) push("members", members as unknown as SharedDoc[]); }, [remote, members, push]);
  useEffect(() => { if (remote) push("cardEvents", cardEvents as unknown as SharedDoc[]); }, [remote, cardEvents, push]);

  // Browser cache (also the only storage when MongoDB isn't configured).
  useEffect(() => { if (hydrated) save(KEYS.entries, entries); }, [hydrated, entries]);
  useEffect(() => { if (hydrated) save(KEYS.announcements, announcements); }, [hydrated, announcements]);
  useEffect(() => { if (hydrated) save(KEYS.members, members); }, [hydrated, members]);
  useEffect(() => { if (hydrated) save(KEYS.cardEvents, cardEvents); }, [hydrated, cardEvents]);
  useEffect(() => { if (hydrated) save(KEYS.tickerSnooze, tickerSnooze); }, [hydrated, tickerSnooze]);

  const refresh = useCallback(async (force = false) => {
    setSyncing(true);
    try {
      const res = await bgFetch(`/api/trainings${force ? "?refresh=1" : ""}`, { cache: "no-store" });
      const json = (await res.json()) as TrainingsResponse;
      const next = { ...json, pipeline: json.pipeline ?? [] };
      if (next.error && next.trainings.length === 0) {
        // Zoho unavailable: keep showing the last good data (from memory or this browser), flagged.
        setData((d) => {
          const last = d && d.trainings.length ? d : load<TrainingsResponse | null>("th.lastBooks.v1", () => null);
          return last ? { ...last, error: next.error } : next;
        });
      } else {
        setData(next);
        if (!next.error && next.source === "zoho") save("th.lastBooks.v1", next);
      }
    } catch (e) {
      setData((d) => (d ? { ...d, error: String(e) } : { source: "mock", syncedAt: new Date().toISOString(), trainings: [], pipeline: [], error: String(e) }));
    } finally {
      setSyncing(false);
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!verified) return;
    const pullMeta = () =>
      bgFetch("/api/zoho/meta", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => setMeta({ team: j.team ?? [], customers: j.customers ?? [] }))
        .catch(() => {});
    let stop = false;
    void afterPage().then(() => { if (!stop) pullMeta(); });
    // Asleep while the tab is hidden.
    const t = setInterval(() => { if (document.visibilityState === "visible") pullMeta(); }, 5 * 60_000);
    return () => { stop = true; clearInterval(t); };
  }, [verified]);

  // Initial load + near-real-time polling every 5 minutes; clock ticks every minute.
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(tick);
  }, []);
  useEffect(() => {
    if (!verified) return;
    let stop = false;
    void afterPage().then(() => { if (!stop) refresh(); });
    const poll = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 5 * 60_000);
    // The sidebar's sync panel announces a finished Zoho sync: load the new copy straight away.
    const onSynced = () => refresh();
    window.addEventListener(ZOHO_SYNCED, onSynced);
    return () => {
      stop = true;
      clearInterval(poll);
      window.removeEventListener(ZOHO_SYNCED, onSynced);
    };
  }, [refresh, verified]);
  // The Overview, calendar and ticker count the boards' trainings: reload them a few seconds after the team changes a card
  // (one reload for a burst of changes).
  const eventsKey = useMemo(() => `${cardEvents.length}:${cardEvents.reduce((m, e) => (e.at > m ? e.at : m), "")}:${cardEvents.filter((e) => e.revertedAt).length}`, [cardEvents]);
  const firstKey = useRef<string | null>(null);
  useEffect(() => {
    if (!verified) return;
    if (firstKey.current === null) { firstKey.current = eventsKey; return; }
    if (firstKey.current === eventsKey) return;
    firstKey.current = eventsKey;
    const t = setTimeout(() => refresh(), 3000);
    return () => clearTimeout(t);
  }, [eventsKey, verified, refresh]);

  // Once Zoho is live, the sample (demo) calendar entries and announcements disappear.
  useEffect(() => {
    if (!data || !hydrated) return;
    if (data.source === "zoho" && !data.error) {
      setEntries((cur) => (cur.some((e) => e.demo) ? cur.filter((e) => !e.demo) : cur));
      setAnnouncements((cur) => (cur.some((a) => a.demo) ? cur.filter((a) => !a.demo) : cur));
    }
  }, [data, hydrated]);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = uid();
    setToasts((ts) => [...ts, { ...t, id }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 10_000);
  }, []);
  const dismissToast = useCallback((id: string) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);

  const saveEntry = useCallback((e: CalendarEntry) => {
    setEntries((cur) => (cur.some((x) => x.id === e.id) ? cur.map((x) => (x.id === e.id ? e : x)) : [...cur, e]));
  }, []);

  const deleteEntry = useCallback(
    (id: string) => {
      const victim = entries.find((x) => x.id === id);
      if (!victim) return;
      setEntries((cur) => cur.filter((x) => x.id !== id));
      toast({ text: `Deleted "${victim.title}"`, actionLabel: "Undo", onAction: () => setEntries((c) => [...c, victim]) });
    },
    [entries, toast],
  );

  const addMember = useCallback(
    (name: string, id?: string) => {
      const clean = name.trim();
      const existing = members.find((m) => m.name.toLowerCase() === clean.toLowerCase());
      if (existing) return existing;
      const m: Member = { id: id ?? uid(), name: clean, createdAt: new Date().toISOString() };
      setMembers((cur) => [...cur, m]);
      return m;
    },
    [members],
  );

  const addCardEvents = useCallback((events: Omit<CardEvent, "id" | "at">[]) => {
    // Events saved together keep their order: each gets its own millisecond.
    const t0 = Date.now();
    const created = events.map((e, i): CardEvent => ({ ...e, id: uid() + uid(), at: new Date(t0 + i).toISOString() }));
    if (created.length) setCardEvents((cur) => [...cur, ...created]);
    return created;
  }, []);

  const recordCardEvents = useCallback((events: CardEvent[]) => {
    if (!events.length) return;
    setCardEvents((cur) => {
      const have = new Set(cur.map((e) => e.id));
      const add = events.filter((e) => !have.has(e.id));
      return add.length ? [...cur, ...add] : cur;
    });
  }, []);

  const applyRevert = useCallback((ids: Set<string>, by: string) => {
    const at = new Date().toISOString();
    setCardEvents((cur) => cur.map((e) => (!e.revertedAt && ids.has(e.id) ? { ...e, revertedAt: at, revertedBy: by } : e)));
  }, []);
  // Every board's flow only runs forward: reverting a step also reverts the later steps of that flow, so a card never
  // ends up half-way (cascade.ts). When there are any, the team member confirms first (see RevertConfirm).
  const [pendingRevert, setPendingRevert] = useState<PendingRevert | null>(null);
  const revertCardEvent = useCallback((id: string | string[], by: string) => {
    const ids = new Set(Array.isArray(id) ? id : [id]);
    const targets = cardEvents.filter((e) => ids.has(e.id) && !e.revertedAt);
    if (!targets.length) return;
    const later = cascadeOf(targets, cardEvents);
    if (later.length) setPendingRevert({ targets, later, by });
    else applyRevert(ids, by);
  }, [cardEvents, applyRevert]);
  const confirmRevert = useCallback(() => {
    if (!pendingRevert) return;
    applyRevert(new Set([...pendingRevert.targets, ...pendingRevert.later].map((e) => e.id)), pendingRevert.by);
    setPendingRevert(null);
  }, [pendingRevert, applyRevert]);
  const cancelRevert = useCallback(() => setPendingRevert(null), []);

  const clearCardEvents = useCallback(async (pin: string, by: string, cardIds?: string[], confirm?: string) => {
    try {
      const res = await fetch("/api/store/clear-logs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin, by, ...(cardIds ? { cardIds } : { confirm }) }) });
      const json = (await res.json()) as { ok?: boolean; cleared?: number; error?: string };
      if (!res.ok || !json.ok) return { ok: false, error: json.error ?? "Couldn't clear the logs" };
      // Those events are gone on the server (cards added to Potential training are kept); drop them here too,
      // and from the synced snapshot, so nothing is pushed back or deleted twice.
      const scope = cardIds ? new Set(cardIds) : null;
      const cleared = (e: CardEvent) => e.kind !== "add_potential" && (!scope || e.cardIds.some((id) => scope.has(id)));
      setCardEvents((cur) => {
        for (const e of cur) if (cleared(e)) synced.current.cardEvents.delete(e.id);
        return cur.filter((e) => !cleared(e));
      });
      return { ok: true, cleared: json.cleared };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }, []);

  const snoozeTicker = useCallback((id: string, hours: number) => {
    setTickerSnooze((s) => ({ ...s, [id]: new Date(Date.now() + hours * 3_600_000).toISOString() }));
  }, []);

  const ticker = useMemo(() => {
    if (!data) return [];
    // Upcoming Training-board trainings: everyone but the AedSmartx-only trainer (Priyanka), who sees her AED trainings;
    // AED trainings: members with that board; invoices, renewals and pace: members with the Training board.
    const boards: string[] = member ? boardsFor(member) : ["training"];
    const aedOnly = boards.includes("aed") && !boards.includes("training");
    const mine = (i: TickerItem) => i.id.startsWith("up:") && i.board === "training" ? !aedOnly : !i.board || boards.includes(i.board);
    // Meetings and events: only the member's own (the whole-calendar viewers receive everyone's, but the ticker is personal).
    const own = member ? entries.filter((e) => ownsEntry(member, e)) : [];
    return buildTickerItems(data.trainings, data.board ?? [], data.aedBoard ?? [], own, announcements, now).filter(
      (i) => mine(i) && (!tickerSnooze[i.id] || new Date(tickerSnooze[i.id]) < now),
    );
  }, [data, entries, announcements, now, tickerSnooze, member]);

  const value: Store = {
    ready,
    now,
    data,
    syncing,
    refresh: () => refresh(true),
    storage: remote ? "team" : "browser",
    team: meta.team,
    customers: meta.customers,
    entries,
    saveEntry,
    deleteEntry,
    members,
    addMember,
    cardEvents,
    addCardEvents,
    recordCardEvents,
    revertCardEvent,
    pendingRevert,
    confirmRevert,
    cancelRevert,
    clearCardEvents,
    announcements,
    ticker,
    snoozeTicker,
    toasts,
    toast,
    dismissToast,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

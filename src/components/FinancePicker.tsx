"use client";

import { useEffect, useRef, useState } from "react";
import { type Finance, type FinanceChoices, type NeedFinance, samePerson } from "@/lib/accountsRules";
import { Modal, btn, inputCls, selectCls } from "./ui";

/*
 * The finance person on a PI (owner, 2–3 Dec): a "Finance person" dropdown with the customer's contacts in Zoho marked
 * Finance (Designation or Department), the only one picked at first (several: the one used last for the customer), and
 * "+ Add new" → full name, contact number, email. What's chosen goes on the PI's 3 Finance fields; a new person is saved
 * to the customer in Zoho as Finance by the server (lib/accounts.ts recordFinance). Used by Convert to PI, Make PI, the
 * PI editor and Accounts → Overdue invoices.
 */

export const isNeedFinance = (j: unknown): j is NeedFinance => Boolean(j && typeof j === "object" && (j as { needFinance?: unknown }).needFinance === true);
export const financeReady = (f: Finance | null | undefined): f is Finance => Boolean(f && f.name.trim() && f.phone.trim() && f.email.trim());
const BLANK: Finance = { name: "", phone: "", email: "" };
const nameOf = (f: Finance) => f.name || f.email || f.phone;
const hasAny = (f: Finance | null | undefined): f is Finance => Boolean(f && (f.name || f.phone || f.email));
const trimmed = (f: Finance): Finance => ({ name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim() });

/** The customers' Finance contacts in Zoho and who's picked at first (api/finance-people). */
export async function loadFinanceChoices(ids: string[], fresh = false): Promise<Record<string, FinanceChoices>> {
  const r = await fetch(`/api/finance-people?customer=${ids.map(encodeURIComponent).join(",")}${fresh ? "&fresh=1" : ""}`).catch(() => null);
  const j = r ? ((await r.json().catch(() => ({}))) as { choices?: Record<string, FinanceChoices>; error?: string }) : { error: "Couldn't reach the server" };
  if (!j.choices) throw new Error(j.error ?? "Couldn't read their Zoho contacts");
  return j.choices;
}

/**
 * The dropdown. `value` is what's on the PI now (shown as "(on the PI)" when it isn't one of their Finance contacts);
 * empty, the picked one is chosen and passed to `onChange`. Remount it (key) to start again from `value`.
 */
export function FinanceSelect({ customerId, value, onChange, disabled = false, onPI = "on the PI" }: {
  customerId?: string; value: Finance | null; onChange: (f: Finance | null) => void; disabled?: boolean; onPI?: string;
}) {
  const [choices, setChoices] = useState<Finance[] | null>(customerId ? null : []);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string>("");
  const [typed, setTyped] = useState<Finance>(BLANK);
  const start = useRef(value);
  const change = useRef(onChange);
  change.current = onChange;

  useEffect(() => {
    let live = true;
    const settle = (list: Finance[], pick: Finance | null) => {
      if (!live) return;
      setChoices(list);
      const v = start.current;
      if (hasAny(v)) { const k = list.findIndex((c) => samePerson(c, v)); setSel(k >= 0 ? String(k) : "cur"); return; }
      const k = pick ? list.findIndex((c) => samePerson(c, pick)) : -1;
      if (k >= 0) { setSel(String(k)); change.current(list[k]); } else setSel(list.length ? "" : "new");
    };
    if (!customerId) { settle([], null); return; }
    loadFinanceChoices([customerId]).then((m) => settle(m[customerId]?.choices ?? [], m[customerId]?.pick ?? null)).catch((e: Error) => { setErr(e.message); settle([], null); });
    return () => { live = false; };
  }, [customerId]);

  const pickSel = (s: string) => {
    setSel(s);
    if (s === "new") onChange(hasAny(typed) ? typed : null);
    else if (s === "cur") onChange(start.current);
    else if (s === "") onChange(null);
    else onChange(choices?.[Number(s)] ?? null);
  };
  const type = (k: keyof Finance, v: string) => { const t = { ...typed, [k]: v }; setTyped(t); onChange(t); };
  const chosen = sel === "cur" ? start.current : sel !== "" && sel !== "new" ? choices?.[Number(sel)] : undefined;
  const field = (k: keyof Finance, label: string, t: string) => (
    <label className="block">
      <span className="text-[13px] text-muted">{label}</span>
      <input className={`${inputCls} mt-1 !h-10 text-[15px]`} type={t} value={typed[k]} disabled={disabled} onChange={(e) => type(k, e.target.value)} />
    </label>
  );

  return (
    <div className="min-w-0">
      <select className={`${selectCls} w-full !h-10 text-[15px]`} value={choices ? sel : ""} disabled={disabled || !choices} onChange={(e) => pickSel(e.target.value)} aria-label="Finance person">
        {!choices && <option value="">Reading their Zoho contacts…</option>}
        {choices && sel === "" && <option value="">Pick their finance person…</option>}
        {choices && hasAny(start.current) && sel !== "" && !choices.some((c) => samePerson(c, start.current!)) && <option value="cur">{nameOf(start.current)} ({onPI})</option>}
        {choices?.map((c, k) => <option key={k} value={String(k)}>{nameOf(c)}</option>)}
        {choices && <option value="new">+ Add new</option>}
      </select>
      {chosen && (chosen.phone || chosen.email) && <p className="mt-1 truncate text-[13.5px] text-ink-2" title={[chosen.phone, chosen.email].filter(Boolean).join(" · ")}>{[chosen.phone, chosen.email].filter(Boolean).join(" · ")}</p>}
      {choices && !choices.length && sel === "new" && <p className="mt-1 text-[13px] text-muted">{err ? `Couldn't read their Zoho contacts (${err}).` : "No one is marked Finance on this customer in Zoho yet."}</p>}
      {sel === "new" && (
        <div className="mt-2 space-y-2">
          {field("name", "Full name", "text")}
          {field("phone", "Contact number", "tel")}
          {field("email", "Email", "email")}
          <p className="text-[12.5px] text-muted">Saved to the customer in Zoho as Finance.</p>
        </div>
      )}
    </div>
  );
}

type Ask = { customerId?: string; customer: string; title: string; intro?: React.ReactNode; button: string; error?: string };

/** `pick(ask)` opens a box with the dropdown and resolves with the finance person, or null when closed; render `box`. */
export function useFinancePick(): { pick: (a: Ask) => Promise<Finance | null>; box: React.ReactNode } {
  const [ask, setAsk] = useState<Ask | null>(null);
  const done = useRef<((f: Finance | null) => void) | null>(null);
  const pick = (a: Ask) => new Promise<Finance | null>((resolve) => { done.current = resolve; setAsk(a); });
  const finish = (f: Finance | null) => { done.current?.(f); done.current = null; setAsk(null); };
  return { pick, box: ask ? <PickBox ask={ask} onDone={finish} /> : null };
}

function PickBox({ ask, onDone }: { ask: Ask; onDone: (f: Finance | null) => void }) {
  const [v, setV] = useState<Finance | null>(null);
  return (
    <Modal open onClose={() => onDone(null)} title={ask.title}>
      {ask.intro && <div className="-mt-1 text-[14.5px] text-ink-2">{ask.intro}</div>}
      <p className="mt-3 text-[13.5px] font-medium text-ink-2">Finance person</p>
      <div className="mt-1"><FinanceSelect customerId={ask.customerId} value={null} onChange={setV} /></div>
      {ask.error && <p className="mt-2 text-[14px] text-high">{ask.error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={btn.ghost} onClick={() => onDone(null)}>Cancel</button>
        <button type="button" className={btn.primary} disabled={!financeReady(v)} onClick={() => v && onDone(trimmed(v))}>{ask.button}</button>
      </div>
    </Modal>
  );
}

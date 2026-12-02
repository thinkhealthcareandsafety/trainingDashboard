"use client";

import { useRef, useState } from "react";
import type { Finance } from "@/lib/accountsRules";
import { Modal, btn, inputCls } from "./ui";

/*
 * "Who handles payments?" (owner, 2 Dec): a PI needs the customer's finance person (required in Zoho). Making a PI fills it
 * in by itself from the one used last; only when there's none the server answers { needFinance } and this box asks: the
 * customer's contact persons in Zoho as one-tap choices, or type a new one. What's chosen goes on the PI, becomes the
 * customer's finance person and is added to the customer in Zoho.
 */

export type NeedFinance = { needFinance: true; customer: string; known: Finance | null; contacts: { name: string; phone: string; email: string; designation: string }[]; error?: string };
export const isNeedFinance = (j: unknown): j is NeedFinance => Boolean(j && typeof j === "object" && (j as { needFinance?: unknown }).needFinance === true);

/** `ask(need)` opens the box and resolves with the finance person, or null when closed; render `box` somewhere. */
export function useFinanceAsk(): { ask: (need: NeedFinance) => Promise<Finance | null>; box: React.ReactNode } {
  const [need, setNeed] = useState<NeedFinance | null>(null);
  const done = useRef<((f: Finance | null) => void) | null>(null);
  const ask = (n: NeedFinance) => new Promise<Finance | null>((resolve) => { done.current = resolve; setNeed(n); });
  const finish = (f: Finance | null) => { done.current?.(f); done.current = null; setNeed(null); };
  return { ask, box: need ? <FinanceBox need={need} onDone={finish} /> : null };
}

function FinanceBox({ need, onDone }: { need: NeedFinance; onDone: (f: Finance | null) => void }) {
  const [v, setV] = useState<Finance>(need.known ?? { name: "", phone: "", email: "" });
  const field = (k: keyof Finance, label: string, type: string) => (
    <label className="block">
      <span className="text-[13.5px] text-muted">{label}</span>
      <input className={`${inputCls} mt-1 !h-10 text-[15px]`} type={type} value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} />
    </label>
  );
  const ready = v.name.trim() && v.phone.trim() && v.email.trim();
  return (
    <Modal open onClose={() => onDone(null)} title="Who handles payments?">
      <p className="-mt-1 text-[14.5px] text-ink-2">The PI for <b className="font-semibold text-ink">{need.customer}</b> needs their finance person. It&apos;s used on their next PIs too, and added to the customer in Zoho.</p>
      {need.contacts.length > 0 && (
        <div className="mt-3">
          <p className="text-[13.5px] text-muted">Their contacts in Zoho</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {need.contacts.map((c, k) => (
              <button key={k} type="button" onClick={() => setV({ name: c.name, phone: c.phone, email: c.email })}
                className="rounded-full border border-line px-3 py-1.5 text-left text-[14px] text-ink-2 hover:border-line-strong hover:text-ink" title={[c.phone, c.email].filter(Boolean).join(" · ")}>
                {c.name || c.email}{c.designation ? <span className="text-muted"> · {c.designation}</span> : null}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mt-3 space-y-2">
        {field("name", "Full name", "text")}
        {field("phone", "Contact number", "tel")}
        {field("email", "Email address", "email")}
      </div>
      {need.error && <p className="mt-2 text-[14px] text-high">{need.error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={btn.ghost} onClick={() => onDone(null)}>Cancel</button>
        <button type="button" className={btn.primary} disabled={!ready} onClick={() => onDone({ name: v.name.trim(), phone: v.phone.trim(), email: v.email.trim() })}>Make the PI</button>
      </div>
    </Modal>
  );
}

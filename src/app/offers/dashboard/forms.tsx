"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { FormError } from "@/components/form-error";
import { confirmCodeAsAdmin, saveOffer, saveVendor, type DashState } from "./actions";

function useResetOnSave(state: DashState, keep: boolean) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !keep) ref.current?.reset();
  }, [state, keep]);
  return ref;
}

export type VendorValues = { id?: string; name: string; phone: string | null; commission_pct: number; notes: string | null; active: boolean };
export type VendorLabels = { vendorName: string; vendorPhone: string; vendorRate: string; vendorNotes: string; vendorActive: string; save: string };

export function VendorEditor({ initial, labels }: { initial: VendorValues; labels: VendorLabels }) {
  const [state, action, pending] = useActionState(saveVendor, undefined);
  const ref = useResetOnSave(state, Boolean(initial.id));
  const f = (k: string) => `${initial.id ?? "new"}-v-${k}`;
  return (
    <form ref={ref} action={action} className="mt-3 space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="label" htmlFor={f("name")}>{labels.vendorName}</label>
          <input className="field" id={f("name")} name="name" required minLength={2} maxLength={100} dir="auto" defaultValue={initial.name} />
        </div>
        <div>
          <label className="label" htmlFor={f("rate")}>{labels.vendorRate}</label>
          <input className="field" id={f("rate")} name="commission_pct" inputMode="decimal" dir="ltr" defaultValue={String(initial.commission_pct)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={f("phone")}>{labels.vendorPhone}</label>
        <input className="field" id={f("phone")} name="phone" type="tel" dir="ltr" defaultValue={initial.phone ?? ""} />
      </div>
      <div>
        <label className="label" htmlFor={f("notes")}>{labels.vendorNotes}</label>
        <input className="field" id={f("notes")} name="notes" maxLength={500} dir="auto" defaultValue={initial.notes ?? ""} />
      </div>
      {initial.id && (
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="active" defaultChecked={initial.active} /> {labels.vendorActive}
        </label>
      )}
      <FormError message={state?.error} />
      <button className="btn" disabled={pending}>{labels.save}</button>
    </form>
  );
}

export type OfferValues = {
  id?: string; vendor_id: string; title: string; discount_label: string; details: string | null; terms: string | null;
  community_ids: string[]; starts_on: string; ends_on: string | null; commission_pct: number | null;
  max_per_member: number; max_total: number | null; status: string;
};
export type OfferLabels = {
  fVendor: string; fTitle: string; fTitlePlaceholder: string; fDiscount: string; fDiscountPlaceholder: string; fDetails: string;
  fTerms: string; fTermsPlaceholder: string; fStart: string; fEnd: string; fRate: string; fPerMember: string; fMaxTotal: string;
  fCommunities: string; fAllCommunities: string; fStatus: string; status: Record<string, string>; save: string;
};

export function OfferEditor({
  initial, labels, vendors, communities,
}: { initial: OfferValues; labels: OfferLabels; vendors: { id: string; name: string }[]; communities: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(saveOffer, undefined);
  const ref = useResetOnSave(state, Boolean(initial.id));
  const [all, setAll] = useState(initial.community_ids.length === 0);
  const f = (k: string) => `${initial.id ?? "new"}-o-${k}`;
  return (
    <form ref={ref} action={action} className="mt-3 space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={f("vendor")}>{labels.fVendor}</label>
          <select className="field" id={f("vendor")} name="vendor_id" defaultValue={initial.vendor_id} required>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={f("discount")}>{labels.fDiscount}</label>
          <input className="field" id={f("discount")} name="discount_label" required maxLength={40} dir="auto" defaultValue={initial.discount_label} placeholder={labels.fDiscountPlaceholder} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={f("title")}>{labels.fTitle}</label>
        <input className="field" id={f("title")} name="title" required minLength={3} maxLength={120} dir="auto" defaultValue={initial.title} placeholder={labels.fTitlePlaceholder} />
      </div>
      <div>
        <label className="label" htmlFor={f("details")}>{labels.fDetails}</label>
        <textarea className="field" id={f("details")} name="details" rows={2} maxLength={1000} dir="auto" defaultValue={initial.details ?? ""} />
      </div>
      <div>
        <label className="label" htmlFor={f("terms")}>{labels.fTerms}</label>
        <input className="field" id={f("terms")} name="terms" maxLength={500} dir="auto" defaultValue={initial.terms ?? ""} placeholder={labels.fTermsPlaceholder} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor={f("start")}>{labels.fStart}</label>
          <input className="field" id={f("start")} name="starts_on" type="date" defaultValue={initial.starts_on} />
        </div>
        <div>
          <label className="label" htmlFor={f("end")}>{labels.fEnd}</label>
          <input className="field" id={f("end")} name="ends_on" type="date" defaultValue={initial.ends_on ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={f("status")}>{labels.fStatus}</label>
          <select className="field" id={f("status")} name="status" defaultValue={initial.status}>
            {Object.entries(labels.status).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor={f("rate")}>{labels.fRate}</label>
          <input className="field" id={f("rate")} name="commission_pct" inputMode="decimal" dir="ltr" defaultValue={initial.commission_pct ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={f("per")}>{labels.fPerMember}</label>
          <input className="field" id={f("per")} name="max_per_member" type="number" min={1} max={50} defaultValue={initial.max_per_member} />
        </div>
        <div>
          <label className="label" htmlFor={f("max")}>{labels.fMaxTotal}</label>
          <input className="field" id={f("max")} name="max_total" type="number" min={1} defaultValue={initial.max_total ?? ""} />
        </div>
      </div>
      <fieldset>
        <legend className="label">{labels.fCommunities}</legend>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="all_communities" checked={all} onChange={(e) => setAll(e.target.checked)} /> {labels.fAllCommunities}
        </label>
        {!all && (
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {communities.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="community_ids" value={c.id} defaultChecked={initial.community_ids.includes(c.id)} />
                <span dir="auto">{c.name}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <FormError message={state?.error} />
      <button className="btn" disabled={pending}>{labels.save}</button>
    </form>
  );
}

/** Confirm a code with the bill. With a fixed code (a follow-up row), only the amount is asked. */
export function ConfirmCode({ code, amount, labels }: { code?: string; amount?: number | null; labels: { code: string; amount: string; confirm: string } }) {
  const [state, action, pending] = useActionState(confirmCodeAsAdmin, undefined);
  const ref = useResetOnSave(state, false);
  if (code && state?.ok) return <span className="text-sm font-semibold text-accent">✓ {state.message}</span>;
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-end gap-2">
      {code ? (
        <input type="hidden" name="code" value={code} />
      ) : (
        <div className="w-36">
          <label className="label" htmlFor="admin-code">{labels.code}</label>
          <input className="field font-mono uppercase" id="admin-code" name="code" required dir="ltr" placeholder="LM-XXXXX" />
        </div>
      )}
      <div className="w-32">
        {!code && <label className="label" htmlFor={`admin-amount-${code ?? "new"}`}>{labels.amount}</label>}
        <input className="field" id={`admin-amount-${code ?? "new"}`} name="amount" required inputMode="decimal" dir="ltr" aria-label={labels.amount} defaultValue={amount ?? ""} />
      </div>
      <button className="btn" disabled={pending}>{labels.confirm}</button>
      {state?.ok && <span className="text-sm font-semibold text-accent">✓ {state.message}</span>}
      {state?.error && <span className="text-sm font-semibold text-danger">{state.error}</span>}
    </form>
  );
}

export function CopyButton({ value, label, done }: { value: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost px-3 py-1.5 text-sm"
      onClick={() => navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
    >
      {copied ? `✓ ${done}` : label}
    </button>
  );
}

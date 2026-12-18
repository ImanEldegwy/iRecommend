"use client";

import { useActionState, useState, type ReactNode } from "react";
import { FormError } from "@/components/form-error";
import {
  checkCode, confirmCode, joinMerchant, proposeOffer, registerMerchant, saveMerchantProfile,
  type CodeState, type MerchantState,
} from "./actions";

type MerchantAction = (prev: MerchantState, form: FormData) => Promise<MerchantState>;

/** A small form wrapper: shows the action's error, or its success message instead of the form. */
function ActionForm({ action, children, className = "space-y-3", keepOpen = false }: {
  action: MerchantAction; children: ReactNode; className?: string; keepOpen?: boolean;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  if (state?.ok && !keepOpen) return <p role="status" className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-accent">✓ {state.message}</p>;
  return (
    <form action={run} className={className}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      {state?.ok && <p role="status" className="text-sm font-semibold text-accent">✓ {state.message}</p>}
      <FormError message={state?.error} />
    </form>
  );
}

export function ProfileForm({ children }: { children: ReactNode }) {
  return <ActionForm action={saveMerchantProfile}>{children}</ActionForm>;
}
export function RegisterForm({ children }: { children: ReactNode }) {
  return <ActionForm action={registerMerchant}>{children}</ActionForm>;
}
export function JoinForm({ children }: { children: ReactNode }) {
  return <ActionForm action={joinMerchant}>{children}</ActionForm>;
}
export function ProposeForm({ children }: { children: ReactNode }) {
  return <ActionForm action={proposeOffer}>{children}</ActionForm>;
}

export type CodeLabels = { code: string; codePlaceholder: string; check: string; amount: string; confirm: string; another: string };

/**
 * Check a customer's code, then confirm it with the bill. A scanned QR opens the page with the code
 * already checked on the server (initial), so the cashier only types the amount.
 */
export function CodeForm({ vendorId, labels, initial }: { vendorId: string; labels: CodeLabels; initial?: CodeState }) {
  const [key, setKey] = useState(0);
  return (
    <Steps key={key} vendorId={vendorId} labels={labels} initial={key === 0 ? initial : undefined} onReset={() => setKey((k) => k + 1)} />
  );
}

function Steps({ vendorId, labels, initial, onReset }: { vendorId: string; labels: CodeLabels; initial?: CodeState; onReset: () => void }) {
  const [checked, check, checking] = useActionState<CodeState, FormData>(checkCode, initial);
  const [confirmed, confirm, confirming] = useActionState<CodeState, FormData>(confirmCode, undefined);
  const state = confirmed ?? checked;
  const code = state && "code" in state ? state.code : undefined;

  if (state?.step === "done") {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-xl bg-accent-soft px-3 py-3 font-bold text-accent">✓ {state.message}</p>
        <button type="button" className="btn-ghost w-full" onClick={onReset}>{labels.another}</button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <form action={check} className="space-y-2">
        <input type="hidden" name="vendor_id" value={vendorId} />
        <label className="label" htmlFor="code">{labels.code}</label>
        <div className="flex gap-2">
          <input
            className="field font-mono text-lg uppercase tracking-widest" id="code" name="code" required dir="ltr"
            autoComplete="off" autoCapitalize="characters" placeholder={labels.codePlaceholder} defaultValue={code}
            readOnly={checked?.step === "checked"}
          />
          {checked?.step !== "checked" && <button className="btn shrink-0" disabled={checking}>{labels.check}</button>}
        </div>
      </form>

      {state?.step === "error" && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{state.message}</p>}

      {checked?.step === "checked" && (
        <form action={confirm} className="space-y-2">
          <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-accent" dir="auto">✓ {checked.message}</p>
          {confirmed?.step === "checked" && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{confirmed.message}</p>}
          <input type="hidden" name="vendor_id" value={vendorId} />
          <input type="hidden" name="code" value={checked.code} />
          <label className="label" htmlFor="amount">{labels.amount}</label>
          <input className="field text-lg" id="amount" name="amount" required inputMode="decimal" dir="ltr" autoFocus />
          <div className="flex gap-2">
            <button className="btn flex-1" disabled={confirming}>{labels.confirm}</button>
            <button type="button" className="btn-ghost" onClick={onReset}>{labels.another}</button>
          </div>
        </form>
      )}
    </div>
  );
}

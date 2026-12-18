"use client";

import { useActionState, useState } from "react";
import { checkCode, confirmCode, type VendorState } from "./actions";

export type VendorLabels = { code: string; codePlaceholder: string; check: string; amount: string; confirm: string; another: string };

/** Check a customer's code, then confirm it with the bill. One action state drives both steps. */
export function VendorForm({ token, labels }: { token: string; labels: VendorLabels }) {
  const [key, setKey] = useState(0);
  return <Steps key={key} token={token} labels={labels} onReset={() => setKey((k) => k + 1)} />;
}

function Steps({ token, labels, onReset }: { token: string; labels: VendorLabels; onReset: () => void }) {
  const [checked, check, checking] = useActionState<VendorState, FormData>(checkCode, undefined);
  const [confirmed, confirm, confirming] = useActionState<VendorState, FormData>(confirmCode, undefined);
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
        <input type="hidden" name="token" value={token} />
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
          <input type="hidden" name="token" value={token} />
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

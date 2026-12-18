"use client";

import { useActionState } from "react";
import { FormError } from "@/components/form-error";
import { claimOffer, reportUse } from "./actions";

/** "Get my code": the page shows the code once the action has saved it. */
export function ClaimButton({ offerId, label }: { offerId: string; label: string }) {
  const [state, action, pending] = useActionState(claimOffer, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="offer_id" value={offerId} />
      <button className="btn w-full" disabled={pending}>🎟️ {label}</button>
      <FormError message={state?.error} />
    </form>
  );
}

export type ReportLabels = { iUsedIt: string; billAmount: string; send: string; notMe: string; thanksUsed: string; thanksNot: string };

/** "I used it" (with the bill) or, for a code the vendor confirmed, "I didn't use it". */
export function ReportUse({ claimId, mode, labels }: { claimId: string; mode: "used" | "not_used"; labels: ReportLabels }) {
  const [state, action, pending] = useActionState(reportUse, undefined);
  if (state?.ok) return <p className="text-sm font-semibold text-accent">{mode === "used" ? labels.thanksUsed : labels.thanksNot}</p>;
  if (mode === "not_used") {
    return (
      <form action={action}>
        <input type="hidden" name="claim_id" value={claimId} />
        <input type="hidden" name="used" value="no" />
        <button className="text-sm font-semibold text-danger hover:underline" disabled={pending}>{labels.notMe}</button>
        <FormError message={state?.error} />
      </form>
    );
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold text-accent">{labels.iUsedIt}</summary>
      <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
        <input type="hidden" name="claim_id" value={claimId} />
        <input type="hidden" name="used" value="yes" />
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor={`amt-${claimId}`}>{labels.billAmount}</label>
          <input className="field" id={`amt-${claimId}`} name="amount" inputMode="decimal" dir="ltr" />
        </div>
        <button className="btn" disabled={pending}>{labels.send}</button>
      </form>
      <FormError message={state?.error} />
    </details>
  );
}

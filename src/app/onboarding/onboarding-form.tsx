"use client";

import { useActionState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import type { Dict } from "@/lib/i18n";
import { submitOnboarding } from "./actions";

type Defaults = { full_name?: string; phone?: string; building?: string; unit_number?: string };

export function OnboardingForm({ t, defaults, submitLabel }: { t: Dict["onboarding"]; defaults: Defaults; submitLabel: string }) {
  const [state, action, pending] = useActionState(submitOnboarding, undefined);

  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <div>
        <label className="label" htmlFor="full_name">{t.fullName}</label>
        <input className="field" id="full_name" name="full_name" required defaultValue={defaults.full_name} autoComplete="name" />
      </div>
      <div>
        <label className="label" htmlFor="phone">{t.phone}</label>
        <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" defaultValue={defaults.phone} autoComplete="tel" />
        <p className="hint">{t.phoneHint}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="building">{t.building}</label>
          <input className="field" id="building" name="building" required defaultValue={defaults.building} />
        </div>
        <div>
          <label className="label" htmlFor="unit_number">{t.unit}</label>
          <input className="field" id="unit_number" name="unit_number" required defaultValue={defaults.unit_number} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="proof">{t.proof}</label>
        <input className="field" id="proof" name="proof" type="file" accept="image/*,application/pdf" />
        <p className="hint">{t.proofHint}</p>
      </div>
      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{submitLabel}</button>
    </form>
  );
}

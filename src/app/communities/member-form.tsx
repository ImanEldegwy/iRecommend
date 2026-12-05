"use client";

import { useActionState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { saveMembership } from "./actions";

export type MemberFormLabels = {
  aboutYou: string;
  fullName: string;
  phone: string;
  phoneHint: string;
  yourHome: string;
  building: string;
  unit: string;
  proof: string;
  proofHint: string;
  name: string;
  namePlaceholder: string;
  city: string;
  description: string;
  submit: string;
};

/** Join a community (mode "join") or ask for a new one (mode "create"). */
export function MemberForm({
  mode,
  code,
  needsProfile,
  t,
}: {
  mode: "join" | "create";
  code?: string;
  needsProfile: boolean;
  t: MemberFormLabels;
}) {
  const [state, action, pending] = useActionState(saveMembership, undefined);

  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <input type="hidden" name="mode" value={mode} />
      {code && <input type="hidden" name="code" value={code} />}

      {mode === "create" && (
        <>
          <div>
            <label className="label" htmlFor="name">{t.name}</label>
            <input className="field" id="name" name="name" required minLength={2} maxLength={80} placeholder={t.namePlaceholder} />
          </div>
          <div>
            <label className="label" htmlFor="city">{t.city}</label>
            <input className="field" id="city" name="city" maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="description">{t.description}</label>
            <textarea className="field" id="description" name="description" rows={3} maxLength={1000} />
          </div>
        </>
      )}

      {needsProfile && (
        <fieldset className="space-y-4">
          <legend className="font-bold">{t.aboutYou}</legend>
          <div>
            <label className="label" htmlFor="full_name">{t.fullName}</label>
            <input className="field" id="full_name" name="full_name" required autoComplete="name" />
          </div>
          <div>
            <label className="label" htmlFor="phone">{t.phone}</label>
            <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" autoComplete="tel" />
            <p className="hint">{t.phoneHint}</p>
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-4">
        <legend className="font-bold">{t.yourHome}</legend>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="building">{t.building}</label>
            <input className="field" id="building" name="building" required maxLength={40} />
          </div>
          <div>
            <label className="label" htmlFor="unit_number">{t.unit}</label>
            <input className="field" id="unit_number" name="unit_number" required maxLength={20} />
          </div>
        </div>
        {mode === "join" && (
          <div>
            <label className="label" htmlFor="proof">{t.proof}</label>
            <input className="field" id="proof" name="proof" type="file" accept="image/*,application/pdf" />
            <p className="hint">{t.proofHint}</p>
          </div>
        )}
      </fieldset>

      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{t.submit}</button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { FormError } from "@/components/form-error";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { submitProviderRequest, type ProviderRequestState } from "./actions";

type Labels = {
  phone: string; name: string; kind: string; message: string; messagePlaceholder: string; send: string; sent: string;
  kinds: Record<string, string>;
};

export function ProviderForm({ t }: { t: Labels }) {
  const [state, action, pending] = useActionState<ProviderRequestState, FormData>(submitProviderRequest, undefined);
  if (state?.ok) {
    return <p role="status" className="card border-accent bg-accent-soft font-semibold">✓ {t.sent}</p>;
  }
  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <div className="space-y-1">
        <label className="label" htmlFor="p-phone">{t.phone}</label>
        <input id="p-phone" className="field" name="phone" type="tel" inputMode="tel" dir="ltr" required maxLength={30} autoComplete="tel" />
      </div>
      <div className="space-y-1">
        <label className="label" htmlFor="p-name">{t.name}</label>
        <input id="p-name" className="field" name="name" required minLength={2} maxLength={100} dir="auto" autoComplete="name" />
      </div>
      <fieldset className="space-y-2">
        <legend className="label">{t.kind}</legend>
        {Object.entries(t.kinds).map(([value, label], i) => (
          <label key={value} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input type="radio" name="kind" value={value} required defaultChecked={i === 0} className="accent-accent" />
            <span className="font-semibold">{label}</span>
          </label>
        ))}
      </fieldset>
      <div className="space-y-1">
        <label className="label" htmlFor="p-message">{t.message}</label>
        <textarea id="p-message" className="field min-h-24" name="message" maxLength={1000} dir="auto" placeholder={t.messagePlaceholder} />
      </div>
      {/* Left empty by people; bots fill it in. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{t.send}</button>
    </form>
  );
}

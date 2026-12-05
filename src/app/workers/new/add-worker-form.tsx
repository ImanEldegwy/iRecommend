"use client";

import Link from "next/link";
import { useActionState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import type { Dict } from "@/lib/i18n";
import { addWorker } from "./actions";

type TradeGroup = { label: string; trades: { id: number; label: string }[] };

export function AddWorkerForm({ t, groups }: { t: Dict["addWorker"]; groups: TradeGroup[] }) {
  const [state, action, pending] = useActionState(addWorker, undefined);

  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <div>
        <label className="label" htmlFor="name">{t.name}</label>
        <input className="field" id="name" name="name" required minLength={2} />
      </div>
      <div>
        <label className="label" htmlFor="phone">{t.phone}</label>
        <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" />
      </div>
      <fieldset>
        <legend className="label">{t.trades}</legend>
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1.5 text-xs font-bold text-muted">{g.label}</p>
              <div className="flex flex-wrap gap-2">
                {g.trades.map((tr) => (
                  <label key={tr.id} className="cursor-pointer">
                    <input type="checkbox" name="trades" value={tr.id} className="peer sr-only" />
                    <span className="inline-block rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                      {tr.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>
      <FormError message={state?.error} />
      {state?.existingId && (
        <Link href={`/workers/${state.existingId}`} className="btn-ghost w-full">
          {t.openExisting}: {state.existingName}
        </Link>
      )}
      <button className="btn w-full" disabled={pending}>{t.submit}</button>
    </form>
  );
}

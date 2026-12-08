"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import type { Dict } from "@/lib/i18n";
import { addWorker, lookupPhone, type PhoneLookup } from "./actions";
import { displayPhone } from "@/lib/validation";
import { ReviewFields, type Labels } from "../[id]/review/review-form";

type TradeGroup = { label: string; trades: { id: number; label: string }[] };

export function AddWorkerForm({ t, groups, review }: {
  t: Dict["addWorker"];
  groups: TradeGroup[];
  review: { userId: string; thisMonth: string; maxPhotos: number; t: Labels };
}) {
  const [state, action, pending] = useActionState(addWorker, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const lastLookup = useRef("");
  const [lookup, setLookup] = useState<PhoneLookup>({ here: null, elsewhere: null });
  const { here, elsewhere } = lookup;

  // The number may already be recommended in other communities: offer the name and categories they use,
  // filling only what the member hasn't typed or chosen yet.
  async function checkElsewhere(phone: string) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 8 || digits === lastLookup.current) return;
    lastLookup.current = digits;
    const result = await lookupPhone(phone);
    setLookup(result);
    const found = result.here ? null : result.elsewhere;
    const form = formRef.current;
    if (!found || !form) return;
    const name = form.elements.namedItem("name") as HTMLInputElement | null;
    if (name && !name.value.trim()) name.value = found.name;
    const boxes = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="trades"]'));
    if (!boxes.some((b) => b.checked)) {
      for (const b of boxes) b.checked = found.tradeIds.includes(Number(b.value));
    }
  }

  return (
    <form ref={formRef} onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <div>
        <label className="label" htmlFor="phone">{t.phone}</label>
        <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" onBlur={(e) => checkElsewhere(e.currentTarget.value)} />
      </div>
      {here && (
        <div role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950">
          <p className="font-bold">{t.duplicate}</p>
          <Link href={`/workers/${here.id}/review`} className="btn w-full">✍️ {t.reviewExisting}: {here.name}</Link>
        </div>
      )}
      {!here && elsewhere && (
        <p role="status" className="rounded-xl border border-accent bg-accent-soft p-3 text-sm font-semibold">
          🤝 {elsewhere.message}
        </p>
      )}
      <div>
        <label className="label" htmlFor="name">{t.name}</label>
        <input className="field" id="name" name="name" required minLength={2} dir="auto" />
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
      <div className="space-y-5 border-t border-border pt-4">
        <div>
          <h2 className="text-lg font-extrabold">{t.experienceTitle}</h2>
          <p className="hint mt-1">{t.experienceHint}</p>
        </div>
        <ReviewFields userId={review.userId} thisMonth={review.thisMonth} maxPhotos={review.maxPhotos} t={review.t} />
      </div>
      <FormError message={state?.error} />
      {state?.similar && state.similar.length > 0 && (
        <div role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950">
          <p className="font-bold">{t.similarTitle}</p>
          <ul className="space-y-1.5">
            {state.similar.map((w) => (
              <li key={w.id}>
                <Link href={`/workers/${w.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 font-semibold">
                  <span dir="auto">{w.name}</span>
                  <span className="text-xs text-muted" dir="ltr">{displayPhone(w.phone)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-sm">{t.similarHint}</p>
          <label className="flex items-start gap-2 text-sm font-semibold">
            <input type="checkbox" name="confirm_new" value="1" required className="mt-1 size-4 shrink-0 accent-accent" />
            <span>{t.notTheSame}</span>
          </label>
        </div>
      )}
      {state?.existingId && (
        <Link href={`/workers/${state.existingId}`} className="btn-ghost w-full">
          {t.openExisting}: {state.existingName}
        </Link>
      )}
      <button className="btn w-full" disabled={pending}>{t.submit}</button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { FormError } from "@/components/form-error";
import { bookListing } from "../actions";

type Labels = { title: string; intro: string; note: string; notePlaceholder: string; phone: string; button: string; sending: string };

export function BookingForm({ id, phone, t }: { id: string; phone: string; t: Labels }) {
  const [state, action, pending] = useActionState(bookListing, undefined);
  return (
    <form action={action} className="card space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <p className="font-bold">{t.title}</p>
        <p className="text-sm text-muted">{t.intro}</p>
      </div>
      <div>
        <label className="label" htmlFor="book-note">{t.note}</label>
        <textarea className="field" id="book-note" name="note" rows={2} maxLength={300} dir="auto" placeholder={t.notePlaceholder} />
      </div>
      <div>
        <label className="label" htmlFor="book-phone">{t.phone}</label>
        <input className="field" id="book-phone" name="phone" type="tel" inputMode="tel" dir="ltr" required defaultValue={phone} />
      </div>
      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{pending ? t.sending : t.button}</button>
    </form>
  );
}

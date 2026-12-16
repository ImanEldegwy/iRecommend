"use client";

import { useActionState, useEffect, useRef } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { saveContact } from "./actions";

export type ContactFormLabels = {
  fSection: string; fName: string; fNamePlaceholder: string; fPhone: string; fPhoneHint: string; fEmail: string; fNote: string;
  fNotePlaceholder: string; fHours: string; fHoursPlaceholder: string; fPinned: string; save: string;
};
export type ContactValues = { id?: string; section: string; name: string; phone: string | null; email: string | null; note: string | null; hours: string | null; pinned: boolean };

/** Add or edit one official number. Leaders only; the server checks again. */
export function ContactForm({ sections, labels, initial }: { sections: { value: string; label: string }[]; labels: ContactFormLabels; initial: ContactValues }) {
  const [state, action, pending] = useActionState(saveContact, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !initial.id) formRef.current?.reset();
  }, [state, initial.id]);
  const f = (k: string) => `${initial.id ?? "new"}-${k}`;

  return (
    <form ref={formRef} onSubmit={keepFormOnSubmit(action)} className="mt-3 space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={f("section")}>{labels.fSection}</label>
          <select className="field" id={f("section")} name="section" defaultValue={initial.section}>
            {sections.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={f("name")}>{labels.fName}</label>
          <input className="field" id={f("name")} name="name" required minLength={2} maxLength={80} dir="auto" defaultValue={initial.name} placeholder={labels.fNamePlaceholder} />
        </div>
        <div>
          <label className="label" htmlFor={f("phone")}>{labels.fPhone}</label>
          <input className="field" id={f("phone")} name="phone" inputMode="tel" dir="ltr" defaultValue={initial.phone ?? ""} />
          <p className="hint">{labels.fPhoneHint}</p>
        </div>
        <div>
          <label className="label" htmlFor={f("email")}>{labels.fEmail}</label>
          <input className="field" id={f("email")} name="email" type="email" maxLength={120} dir="ltr" defaultValue={initial.email ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={f("hours")}>{labels.fHours}</label>
          <input className="field" id={f("hours")} name="hours" maxLength={80} dir="auto" defaultValue={initial.hours ?? ""} placeholder={labels.fHoursPlaceholder} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={f("note")}>{labels.fNote}</label>
        <input className="field" id={f("note")} name="note" maxLength={200} dir="auto" defaultValue={initial.note ?? ""} placeholder={labels.fNotePlaceholder} />
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="pinned" defaultChecked={initial.pinned} /> {labels.fPinned}
      </label>
      <FormError message={state?.error} />
      <button className="btn w-full sm:w-auto" disabled={pending}>{labels.save}</button>
    </form>
  );
}

"use client";

import { useActionState, useEffect, useRef } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { saveDate } from "./actions";

export type DateFormLabels = {
  fTitle: string; fTitlePlaceholder: string; fKind: string; fStart: string; fEnd: string; fEndHint: string;
  fNote: string; fNotePlaceholder: string; save: string;
};
export type DateValues = { id?: string; title: string; kind: string; starts_on: string; ends_on: string | null; note: string | null };

/** Add or edit one date. Leaders only; the server checks again. */
export function DateForm({ kinds, labels, initial }: { kinds: { value: string; label: string }[]; labels: DateFormLabels; initial: DateValues }) {
  const [state, action, pending] = useActionState(saveDate, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !initial.id) formRef.current?.reset();
  }, [state, initial.id]);
  const f = (k: string) => `${initial.id ?? "new"}-${k}`;

  return (
    <form ref={formRef} onSubmit={keepFormOnSubmit(action)} className="mt-3 space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div>
        <label className="label" htmlFor={f("title")}>{labels.fTitle}</label>
        <input className="field" id={f("title")} name="title" required minLength={2} maxLength={120} dir="auto" defaultValue={initial.title} placeholder={labels.fTitlePlaceholder} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor={f("kind")}>{labels.fKind}</label>
          <select className="field" id={f("kind")} name="kind" defaultValue={initial.kind}>
            {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={f("start")}>{labels.fStart}</label>
          <input className="field" id={f("start")} name="starts_on" type="date" required defaultValue={initial.starts_on} />
        </div>
        <div>
          <label className="label" htmlFor={f("end")}>{labels.fEnd}</label>
          <input className="field" id={f("end")} name="ends_on" type="date" defaultValue={initial.ends_on ?? ""} />
          <p className="hint">{labels.fEndHint}</p>
        </div>
      </div>
      <div>
        <label className="label" htmlFor={f("note")}>{labels.fNote}</label>
        <input className="field" id={f("note")} name="note" maxLength={200} dir="auto" defaultValue={initial.note ?? ""} placeholder={labels.fNotePlaceholder} />
      </div>
      <FormError message={state?.error} />
      <button className="btn" disabled={pending}>{labels.save}</button>
    </form>
  );
}

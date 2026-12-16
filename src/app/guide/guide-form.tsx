"use client";

import { useActionState, useEffect, useRef } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { saveGuide } from "./actions";

export type GuideFormLabels = {
  fTopic: string; fQuestion: string; fQuestionPlaceholder: string; fAnswer: string; fAnswerPlaceholder: string;
  fSort: string; fSortHint: string; save: string;
};
export type GuideValues = { id?: string; topic: string; question: string; answer: string; sort: number };

/** Add or edit one question. Leaders only; the server checks again. */
export function GuideForm({ topics, labels, initial }: { topics: { value: string; label: string }[]; labels: GuideFormLabels; initial: GuideValues }) {
  const [state, action, pending] = useActionState(saveGuide, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !initial.id) formRef.current?.reset();
  }, [state, initial.id]);
  const f = (k: string) => `${initial.id ?? "new"}-${k}`;

  return (
    <form ref={formRef} onSubmit={keepFormOnSubmit(action)} className="mt-3 space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="label" htmlFor={f("topic")}>{labels.fTopic}</label>
          <select className="field" id={f("topic")} name="topic" defaultValue={initial.topic}>
            {topics.map((tp) => <option key={tp.value} value={tp.value}>{tp.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={f("sort")}>{labels.fSort}</label>
          <input className="field" id={f("sort")} name="sort" type="number" min={0} max={9999} inputMode="numeric" defaultValue={initial.sort} />
          <p className="hint">{labels.fSortHint}</p>
        </div>
      </div>
      <div>
        <label className="label" htmlFor={f("question")}>{labels.fQuestion}</label>
        <input className="field" id={f("question")} name="question" required minLength={3} maxLength={160} dir="auto" defaultValue={initial.question} placeholder={labels.fQuestionPlaceholder} />
      </div>
      <div>
        <label className="label" htmlFor={f("answer")}>{labels.fAnswer}</label>
        <textarea className="field min-h-32" id={f("answer")} name="answer" required minLength={3} maxLength={1500} dir="auto" defaultValue={initial.answer} placeholder={labels.fAnswerPlaceholder} />
      </div>
      <FormError message={state?.error} />
      <button className="btn w-full sm:w-auto" disabled={pending}>{labels.save}</button>
    </form>
  );
}

"use client";

import { useActionState, useEffect, useRef } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { answerQuestion } from "../actions";

type Labels = { yourAnswer: string; linkWorker: string; noWorker: string; addWorkerHint: string; postAnswer: string };

export function AnswerForm({ questionId, workers, t, showWorker = true }: { questionId: string; workers: { id: string; label: string }[]; t: Labels; showWorker?: boolean }) {
  const [state, action, pending] = useActionState(answerQuestion.bind(null, questionId), undefined);
  const formRef = useRef<HTMLFormElement>(null);
  // Clear the form only after a successful post; on an error everything stays.
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state?.ok]);

  return (
    <form ref={formRef} onSubmit={keepFormOnSubmit(action)} className="card space-y-3">
      <div>
        <label className="label" htmlFor="body">{t.yourAnswer}</label>
        <textarea className="field min-h-20" id="body" name="body" required minLength={2} maxLength={4000} dir="auto" />
      </div>
      {showWorker && (
      <div>
        <label className="label" htmlFor="worker_id">{t.linkWorker}</label>
        <select className="field" id="worker_id" name="worker_id" defaultValue="">
          <option value="">{t.noWorker}</option>
          {workers.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
        </select>
        <p className="hint">{t.addWorkerHint}</p>
      </div>
      )}
      <FormError message={state?.error} />
      <button className="btn w-full sm:w-auto sm:px-6" disabled={pending}>{t.postAnswer}</button>
    </form>
  );
}

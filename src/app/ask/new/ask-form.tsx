"use client";

import { useActionState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { askQuestion } from "../actions";

type Labels = {
  questionTitle: string;
  questionTitlePlaceholder: string;
  details: string;
  trade: string;
  noTrade: string;
  post: string;
};

export function AskForm({ t, trades }: { t: Labels; trades: { id: number; label: string }[] }) {
  const [state, action, pending] = useActionState(askQuestion, undefined);
  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">{t.questionTitle}</label>
        <input className="field" id="title" name="title" required minLength={5} maxLength={200} dir="auto" placeholder={t.questionTitlePlaceholder} />
      </div>
      <div>
        <label className="label" htmlFor="body">{t.details}</label>
        <textarea className="field min-h-24" id="body" name="body" maxLength={4000} dir="auto" />
      </div>
      <div>
        <label className="label" htmlFor="trade_id">{t.trade}</label>
        <select className="field" id="trade_id" name="trade_id" defaultValue="">
          <option value="">{t.noTrade}</option>
          {trades.map((tr) => <option key={tr.id} value={tr.id}>{tr.label}</option>)}
        </select>
      </div>
      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{t.post}</button>
    </form>
  );
}

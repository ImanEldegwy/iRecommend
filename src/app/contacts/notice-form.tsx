"use client";

import { useActionState, useEffect, useRef } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { addNotice } from "./actions";

type Labels = { noticeBody: string; noticePlaceholder: string; noticeEnds: string; noticePost: string };

/** Leaders post a short notice from the office. */
export function NoticeForm({ labels }: { labels: Labels }) {
  const [state, action, pending] = useActionState(addNotice, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} onSubmit={keepFormOnSubmit(action)} className="mt-3 space-y-3">
      <div>
        <label className="label" htmlFor="notice-body">{labels.noticeBody}</label>
        <textarea id="notice-body" name="body" className="field min-h-20" required minLength={3} maxLength={300} dir="auto" placeholder={labels.noticePlaceholder} />
      </div>
      <div>
        <label className="label" htmlFor="notice-ends">{labels.noticeEnds}</label>
        <input id="notice-ends" name="ends_on" type="date" className="field" />
      </div>
      <FormError message={state?.error} />
      <button className="btn" disabled={pending}>{labels.noticePost}</button>
    </form>
  );
}

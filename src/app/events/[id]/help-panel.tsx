"use client";

import { useActionState, useState } from "react";
import { HandHeart } from "lucide-react";
import { FormError } from "@/components/form-error";
import { helpCampaign } from "../actions";

export type HelpLabels = {
  title: string; btn: string; note: string; notePlaceholder: string; share: string; youHelp: string;
  edit: string; undo: string; over: string; count: string;
};

/** "I'll help" on a campaign: one tap, an optional note, and a way to take it back. */
export function HelpPanel({ eventId, mine, over, t }: {
  eventId: string; mine: { note: string | null } | null; over: boolean; t: HelpLabels;
}) {
  const [state, action, pending] = useActionState(helpCampaign, undefined);
  const [editing, setEditing] = useState(false);

  if (over) return <p className="card text-center text-muted">{t.over}</p>;

  if (mine && !editing) {
    return (
      <section className="card space-y-3 border-accent bg-accent-soft/40">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-white dark:text-black"><HandHeart className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold">{t.youHelp}</span>
            {mine.note && <span className="block text-sm text-muted" dir="auto">“{mine.note}”</span>}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn-ghost" onClick={() => setEditing(true)}>{t.edit}</button>
          <form action={action}>
            <input type="hidden" name="id" value={eventId} />
            <input type="hidden" name="help" value="0" />
            <button className="text-sm font-semibold text-muted underline-offset-4 hover:underline" disabled={pending}>{t.undo}</button>
          </form>
        </div>
        <FormError message={state?.error} />
      </section>
    );
  }

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-lg font-bold">{t.title}</p>
        <span className="text-xs font-bold text-accent">{t.count}</span>
      </div>
      <form action={action} className="space-y-3" onSubmit={() => setEditing(false)}>
        <input type="hidden" name="id" value={eventId} />
        <input type="hidden" name="help" value="1" />
        <div>
          <label className="label" htmlFor="help-note">{t.note}</label>
          <input id="help-note" name="note" className="field" maxLength={200} dir="auto" placeholder={t.notePlaceholder} defaultValue={mine?.note ?? ""} />
        </div>
        <button className="btn w-full" disabled={pending}>{t.btn}</button>
        <label className="flex items-start gap-2 text-xs text-muted">
          <input type="checkbox" name="share_phone" value="yes" defaultChecked className="mt-0.5 size-4 shrink-0 accent-accent" />
          <span>{t.share}</span>
        </label>
      </form>
      {editing && (
        <button type="button" className="w-full text-sm text-muted underline" onClick={() => setEditing(false)}>✕</button>
      )}
      <FormError message={state?.error} />
    </section>
  );
}

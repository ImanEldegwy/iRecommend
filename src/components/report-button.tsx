"use client";

import { useActionState } from "react";
import { reportPost, type ReportState } from "@/app/report-actions";

export type ReportLabels = { report: string; hint: string; reason: string; send: string; done: string };

/** A quiet "Report" link that opens a short form. Three reports from different members hide the post. */
export function ReportButton({ kind, id, path, t }: { kind: string; id: string; path: string; t: ReportLabels }) {
  const [state, action, pending] = useActionState<ReportState, FormData>(reportPost, undefined);
  if (state?.ok) return <p className="text-xs font-semibold text-accent" role="status">✓ {t.done}</p>;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted">⚑ {t.report}</summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="path" value={path} />
        <p className="text-muted">{t.hint}</p>
        <input className="field" name="reason" maxLength={500} placeholder={t.reason} />
        <button className="btn-ghost w-full text-danger" disabled={pending}>{t.send}</button>
        {state?.error && <p className="font-semibold text-danger" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}

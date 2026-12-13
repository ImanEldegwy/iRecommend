"use client";

import { useActionState } from "react";
import { FormError } from "@/components/form-error";
import type { Dict } from "@/lib/i18n";
import { updateWorker } from "./actions";
import { LevelChips, type LevelLabels } from "@/components/level-chips";

type TradeGroup = { label: string; trades: { id: number; label: string }[] };

export function EditWorkerForm({ t, groups, worker, levels }: {
  t: Dict["addWorker"];
  groups: TradeGroup[];
  worker: { id: string; name: string; phone: string; tradeIds: number[]; levels: string[]; curricula: string[] };
  /** Shown for teachers and courses only. */
  levels?: LevelLabels;
}) {
  const [state, action, pending] = useActionState(updateWorker, undefined);
  return (
    <form action={action} className="card space-y-4">
      <input type="hidden" name="id" value={worker.id} />
      <div>
        <label className="label" htmlFor="name">{t.name}</label>
        <input className="field" id="name" name="name" required minLength={2} maxLength={100} defaultValue={worker.name} dir="auto" />
      </div>
      <div>
        <label className="label" htmlFor="phone">{t.phone}</label>
        <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" defaultValue={worker.phone} />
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
                    <input type="checkbox" name="trades" value={tr.id} defaultChecked={worker.tradeIds.includes(tr.id)} className="peer sr-only" />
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
      {levels && (
        <>
          <input type="hidden" name="has_levels" value="1" />
          <LevelChips t={levels} levels={worker.levels} curricula={worker.curricula} />
        </>
      )}
      <FormError message={state?.error} />
      {state?.saved && <p role="status" className="text-sm font-semibold text-accent">✓ {t.saved}</p>}
      <button className="btn w-full" disabled={pending}>{t.save}</button>
    </form>
  );
}

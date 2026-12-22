"use client";

import { useRef, useState, useTransition } from "react";
import { FormError } from "@/components/form-error";
import { approveOwners } from "./actions";

type Labels = { selectAll: string; clear: string; approve: string; failed: string };

/**
 * Wraps the people waiting to join: tick some (or everyone) and approve them together.
 * Each card has a checkbox named "pick"; the cards keep their own approve and reject buttons.
 */
export function PendingPicker({ total, t, children }: { total: number; t: Labels; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [result, setResult] = useState<{ done?: string; error?: string }>({});
  const [busy, start] = useTransition();

  const boxes = () => [...(box.current?.querySelectorAll<HTMLInputElement>('input[name="pick"]') ?? [])];
  const refresh = () => setPicked(boxes().filter((b) => b.checked).map((b) => b.value));
  const all = picked.length > 0 && picked.length >= total;

  function toggleAll() {
    const on = !all;
    boxes().forEach((b) => (b.checked = on));
    refresh();
  }

  function approve() {
    setResult({});
    start(async () => {
      const res = await approveOwners(picked).catch(() => ({ error: t.failed }));
      setResult(res);
      boxes().forEach((b) => (b.checked = false));
      setPicked([]);
    });
  }

  return (
    <div ref={box} className="space-y-4" onChange={refresh}>
      {result.done && <p role="status" className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-accent">{result.done}</p>}
      <FormError message={result.error} />
      {total > 1 && (
        <div className="card sticky top-16 z-10 grid grid-cols-2 gap-2 p-3">
          <button type="button" onClick={toggleAll} disabled={busy} className="btn-ghost">{all ? t.clear : t.selectAll}</button>
          <button type="button" onClick={approve} disabled={busy || picked.length === 0} className="btn">
            ✓ {t.approve}{picked.length > 0 && ` (${picked.length})`}
          </button>
        </div>
      )}
      {children}
    </div>
  );
}

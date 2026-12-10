"use client";

import { useOptimistic, useTransition } from "react";
import { toggleHelpful, toggleSaved } from "./extras-actions";

export function SaveButton({ workerId, initial, labels }: { workerId: string; initial: boolean; labels: { save: string; saved: string } }) {
  const [saved, setSaved] = useOptimistic(initial);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => start(async () => { setSaved(!saved); await toggleSaved(workerId, !saved); })}
      className={`btn-ghost text-sm ${saved ? "border-accent bg-accent-soft" : ""}`}
    >
      {saved ? `★ ${labels.saved}` : `☆ ${labels.save}`}
    </button>
  );
}

export function HelpfulButton({ reviewId, workerId, count, voted, label, disabled }: {
  reviewId: string; workerId: string; count: number; voted: boolean; label: string; disabled?: boolean;
}) {
  const [state, setState] = useOptimistic({ count, voted });
  const [, start] = useTransition();
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={state.voted}
      onClick={() => start(async () => {
        setState({ voted: !state.voted, count: state.count + (state.voted ? -1 : 1) });
        await toggleHelpful(reviewId, !state.voted, workerId);
      })}
      className={`rounded-full border px-2.5 py-1 text-xs font-semibold disabled:opacity-60 ${state.voted ? "border-accent bg-accent-soft text-accent" : "border-border"}`}
    >
      👍 {label}{state.count > 0 ? ` · ${state.count}` : ""}
    </button>
  );
}

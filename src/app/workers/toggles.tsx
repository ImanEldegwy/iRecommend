"use client";

import { useOptimistic, useTransition } from "react";
import { toggleHelpful, toggleSaved } from "./extras-actions";

export function SaveButton({ workerId, initial, labels, className = "btn-ghost text-sm" }: {
  workerId: string; initial: boolean; labels: { save: string; saved: string }; className?: string;
}) {
  const [saved, setSaved] = useOptimistic(initial);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => start(async () => { setSaved(!saved); await toggleSaved(workerId, !saved); })}
      className={`${className} ${saved ? "border-accent bg-accent-soft text-accent" : ""}`}
    >
      <span aria-hidden className="text-lg leading-none">{saved ? "★" : "☆"}</span>
      <span>{saved ? labels.saved : labels.save}</span>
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

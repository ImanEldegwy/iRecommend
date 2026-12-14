"use client";

import { useOptimistic, useTransition } from "react";
import { ThumbsUp } from "lucide-react";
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
      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition disabled:opacity-60 ${state.voted ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface text-muted hover:bg-background hover:text-foreground"}`}
    >
      <ThumbsUp aria-hidden className="h-3.5 w-3.5" />
      <span>{label}</span>
      {state.count > 0 && <span className="rounded-full bg-background px-1.5 tabular-nums">{state.count}</span>}
    </button>
  );
}

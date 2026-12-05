"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { FormError } from "@/components/form-error";
import { askQuestion, checkExistingAnswers, type ExistingAnswers } from "../actions";

type Labels = {
  questionTitle: string;
  questionTitlePlaceholder: string;
  details: string;
  topic: string;
  trade: string;
  noTrade: string;
  post: string;
  checking: string;
  foundTitle: string;
  aiNote: string;
  related: string;
  askAnyway: string;
  editAgain: string;
  answers: string[];
};

type Option = { id: number; label: string };

export function AskForm({ t, topics, homeTopicId, trades, defaultTopic, smart }: {
  t: Labels;
  topics: Option[];
  homeTopicId: number | undefined;
  trades: Option[];
  defaultTopic: number | undefined;
  /** Whether to look for existing answers before posting. */
  smart: boolean;
}) {
  const [state, action, posting] = useActionState(askQuestion, undefined);
  const [topic, setTopic] = useState(String(defaultTopic ?? ""));
  const [found, setFound] = useState<ExistingAnswers>(null);
  const [checked, setChecked] = useState(false);
  const [checking, startChecking] = useTransition();
  const [, startPosting] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!smart || checked) {
      startPosting(() => action(data));
      return;
    }
    startChecking(async () => {
      const result = await checkExistingAnswers(data);
      setChecked(true);
      if (result) setFound(result);
      else startPosting(() => action(data));
    });
  }

  // Changing the question means the earlier check no longer applies.
  const reset = () => {
    if (checked) {
      setChecked(false);
      setFound(null);
    }
  };

  // Bring the summary into view on phones, where it appears below the form.
  useEffect(() => {
    if (found) document.getElementById("existing-answers")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [found]);

  const busy = checking || posting;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="card space-y-4">
        <div>
          <label className="label" htmlFor="title">{t.questionTitle}</label>
          <input className="field" id="title" name="title" required minLength={5} maxLength={200} dir="auto" placeholder={t.questionTitlePlaceholder} onChange={reset} />
        </div>
        <div>
          <label className="label" htmlFor="body">{t.details}</label>
          <textarea className="field min-h-24" id="body" name="body" maxLength={4000} dir="auto" onChange={reset} />
        </div>
        <fieldset>
          <legend className="label">{t.topic}</legend>
          <div className="flex flex-wrap gap-2">
            {topics.map((tp) => (
              <label key={tp.id} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold ${topic === String(tp.id) ? "border-accent bg-accent-soft text-accent" : "border-border"}`}>
                <input type="radio" name="topic_id" value={tp.id} required checked={topic === String(tp.id)} onChange={() => setTopic(String(tp.id))} className="sr-only" />
                {tp.label}
              </label>
            ))}
          </div>
        </fieldset>
        {homeTopicId !== undefined && topic === String(homeTopicId) && (
          <div>
            <label className="label" htmlFor="trade_id">{t.trade}</label>
            <select className="field" id="trade_id" name="trade_id" defaultValue="">
              <option value="">{t.noTrade}</option>
              {trades.map((tr) => <option key={tr.id} value={tr.id}>{tr.label}</option>)}
            </select>
          </div>
        )}
        <FormError message={state?.error} />
        {!found && (
          <button className="btn w-full" disabled={busy}>
            {checking ? t.checking : t.post}
          </button>
        )}
      </div>

      {found && (
        <section id="existing-answers" aria-live="polite" className="card space-y-3 border-accent bg-accent-soft/40">
          <h2 className="font-extrabold">✨ {t.foundTitle}</h2>
          <p className="whitespace-pre-line" dir="auto">{found.summary}</p>
          <p className="text-xs text-muted">{t.aiNote}</p>
          <div className="space-y-1">
            <p className="text-sm font-bold">{t.related}</p>
            <ul className="space-y-1">
              {found.questions.map((q) => (
                <li key={q.id}>
                  <Link href={`/ask/${q.id}`} target="_blank" className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-sm font-semibold hover:text-accent">
                    <span className="truncate" dir="auto">{q.title}</span>
                    <span className="shrink-0 text-xs text-muted">{t.answers[Math.min(q.answers, t.answers.length - 1)]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button className="btn" disabled={busy}>{t.askAnyway}</button>
            <button type="button" className="btn-ghost" onClick={() => { setFound(null); setChecked(false); document.getElementById("title")?.focus(); }}>
              {t.editAgain}
            </button>
          </div>
        </section>
      )}
    </form>
  );
}

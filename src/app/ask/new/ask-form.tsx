"use client";

import { useActionState, useEffect, useState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { AskSuggestions, type SuggestionLabels } from "@/components/ask-suggestions";
import type { Suggestions } from "@/lib/suggest";
import { askQuestion, suggestForQuestion } from "../actions";

type Labels = {
  questionTitle: string;
  questionTitlePlaceholder: string;
  details: string;
  topic: string;
  category: string;
  allCategories: string;
  trade: string;
  noTrade: string;
  post: string;
};

type Option = { id: number; label: string };
type TradeOption = Option & { category: string };

export function AskForm({ t, suggestT, topics, categories, trades, defaultTopic, defaultTitle, defaultTrade }: {
  suggestT: SuggestionLabels;
  defaultTitle?: string;
  defaultTrade?: number;
  t: Labels;
  topics: Option[];
  categories: { value: string; label: string }[];
  trades: TradeOption[];
  defaultTopic: number | undefined;
}) {
  const [state, action, pending] = useActionState(askQuestion, undefined);
  const [topic, setTopic] = useState(String(defaultTopic ?? ""));
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [body, setBody] = useState("");
  const [trade, setTrade] = useState(String(defaultTrade ?? ""));
  const [category, setCategory] = useState(trades.find((tr) => tr.id === defaultTrade)?.category ?? "");
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const subOptions = trades.filter((tr) => tr.category === category);

  // Suggest providers and answered questions while the neighbor types, once they pause.
  useEffect(() => {
    if (title.trim().length < 4) return;
    let stale = false;
    const timer = setTimeout(() => {
      suggestForQuestion(title, body, Number(trade) || null, Number(topic) || null)
        .then((s) => { if (!stale) setSuggestions(s); })
        .catch(() => {});
    }, 700);
    return () => { stale = true; clearTimeout(timer); };
  }, [title, body, trade, topic]);
  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">{t.questionTitle}</label>
        <input className="field" id="title" name="title" required minLength={5} maxLength={200} dir="auto" placeholder={t.questionTitlePlaceholder} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="body">{t.details}</label>
        <textarea className="field min-h-24" id="body" name="body" maxLength={4000} dir="auto" value={body} onChange={(e) => setBody(e.target.value)} />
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
      {/* Optional: which kind of recommendation the question is about, so the right people are suggested */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="category">{t.category}</label>
          <select className="field" id="category" value={category} onChange={(e) => { setCategory(e.target.value); setTrade(""); }}>
            <option value="">{t.allCategories}</option>
            {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="trade_id">{t.trade}</label>
          <select className="field" id="trade_id" name="trade_id" value={trade} disabled={!category} onChange={(e) => setTrade(e.target.value)}>
            <option value="">{t.noTrade}</option>
            {subOptions.map((tr) => <option key={tr.id} value={tr.id}>{tr.label}</option>)}
          </select>
        </div>
      </div>
      {suggestions && title.trim().length >= 4 && <AskSuggestions s={suggestions} t={suggestT} newTab />}
      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{t.post}</button>
    </form>
  );
}

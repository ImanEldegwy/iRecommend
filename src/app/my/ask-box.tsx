"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/form-error";
import { askEverywhere } from "./actions";

type Labels = { title: string; placeholder: string; details: string; topic: string; askIn: string; button: string };
type Community = { id: string; name: string; color: string };

/** Ask from the home page: one question, posted in each ticked community. */
export function AskBox({ t, topics, communities }: { t: Labels; topics: { slug: string; label: string }[]; communities: Community[] }) {
  const [state, action, pending] = useActionState(askEverywhere, undefined);
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState(false);
  // All ticked to start: asking from home usually means "ask everyone I know".
  const [picked, setPicked] = useState<string[]>(communities.map((c) => c.id));
  const expanded = open || title.length > 0;

  return (
    <form action={action} className="card space-y-3" id="ask">
      <h2 className="font-bold">💬 {t.title}</h2>
      <input
        className="field" name="title" required minLength={5} maxLength={200} dir="auto"
        placeholder={t.placeholder} aria-label={t.title} value={title}
        onChange={(e) => setTitle(e.target.value)} onFocus={() => setOpen(true)}
      />
      {expanded && (
        <>
          <textarea className="field min-h-20" name="body" maxLength={4000} dir="auto" placeholder={t.details} aria-label={t.details} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ask-topic">{t.topic}</label>
              <select className="field" id="ask-topic" name="topic" defaultValue="other">
                {topics.map((tp) => <option key={tp.slug} value={tp.slug}>{tp.label}</option>)}
              </select>
            </div>
            {communities.length > 1 && (
              <fieldset>
                <legend className="label">{t.askIn}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {communities.map((c) => {
                    const on = picked.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${on ? "border-accent bg-accent-soft" : "border-border bg-surface text-muted"}`}
                      >
                        <input
                          type="checkbox" name="community" value={c.id} checked={on} className="sr-only"
                          onChange={() => setPicked((p) => (on ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                        />
                        <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                        <bdi>{c.name}</bdi>
                        {on && <span aria-hidden>✓</span>}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </div>
          {communities.length === 1 && <input type="hidden" name="community" value={communities[0].id} />}
          <FormError message={state?.error} />
          <button className="btn w-full" disabled={pending || picked.length === 0}>{t.button}</button>
        </>
      )}
    </form>
  );
}

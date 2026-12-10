"use client";

import { ShareChoice, type ShareProps } from "@/components/share-choice";
import { useActionState, useEffect, useRef, useState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { PhotoPicker } from "@/components/photo-picker";
import { StarInput } from "@/components/star-input";
import type { Dict } from "@/lib/i18n";
import type { Category } from "@/lib/data";
import { createReview } from "./actions";

type TradeOption = { id: number; label: string; category: Category };
type Props = {
  workerId: string;
  userId: string;
  trades: TradeOption[];
  defaultTrade?: number;
  thisMonth: string;
  maxPhotos: number;
  t: Labels;
  share?: ShareProps;
};

type StringKeys<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T];
export type Labels = {
  review: Pick<Dict["review"], StringKeys<Dict["review"]>>;
  worker: Pick<Dict["worker"], "quality" | "priceFair" | "punctuality" | "cleanliness">;
  price: Dict["price"];
  errors: Pick<Dict["errors"], "generic">;
};

export function ReviewForm({ workerId, userId, trades, defaultTrade, thisMonth, maxPhotos, t, share }: Props) {
  const [state, action, pending] = useActionState(createReview.bind(null, workerId), undefined);

  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-5">
      <ReviewFields userId={userId} trades={trades} defaultTrade={defaultTrade} thisMonth={thisMonth} maxPhotos={maxPhotos} t={t} />
      <FormError message={state?.error} />
      <ShareChoice share={share} />
      <button className="btn w-full py-3 text-base" disabled={pending}>{t.review.submit}</button>
    </form>
  );
}

/**
 * The review fields, shared by "Write a review" and "Recommend someone" (where the categories chosen above
 * take the place of the trade select, and the fields are split into steps).
 */
export function ReviewFields({ userId, trades, defaultTrade, thisMonth, maxPhotos, t }: {
  userId: string;
  trades?: TradeOption[];
  defaultTrade?: number;
  thisMonth: string;
  maxPhotos: number;
  t: Labels;
}) {
  const [tradeId, setTradeId] = useState(defaultTrade ?? trades?.[0]?.id);
  const category = trades?.find((tr) => tr.id === tradeId)?.category;
  return (
    <>
      {trades && (
        <div>
          <label className="label" htmlFor="trade_id">{t.review.trade}</label>
          <select className="field" id="trade_id" name="trade_id" defaultValue={defaultTrade} required onChange={(e) => setTradeId(Number(e.target.value))}>
            {trades.map((tr) => <option key={tr.id} value={tr.id}>{tr.label}</option>)}
          </select>
        </div>
      )}
      <RatingFields t={t} />
      <StoryFields userId={userId} thisMonth={thisMonth} maxPhotos={maxPhotos} t={t} category={category} />
    </>
  );
}

/** Stars, "would you use them again" and price. The detail stars are folded away: most people skip them. */
export function RatingFields({ t }: { t: Labels }) {
  const box = useRef<HTMLDivElement>(null);
  const hireTouched = useRef(false);
  // A good or bad overall rating already says whether they'd use them again: pre-select it until the member picks.
  function onChange(e: React.ChangeEvent<HTMLDivElement>) {
    const target = e.target as unknown as HTMLInputElement;
    if (target.name === "would_hire_again") hireTouched.current = true;
    if (target.name !== "rating_overall" || hireTouched.current) return;
    const stars = Number(target.value);
    const pick = stars >= 4 ? "yes" : stars <= 2 ? "no" : null;
    for (const r of box.current?.querySelectorAll<HTMLInputElement>('input[name="would_hire_again"]') ?? []) r.checked = r.value === pick;
  }
  return (
    <div ref={box} onChange={onChange} className="space-y-5">
      <div className="space-y-2">
        <p className="label">{t.review.ratings}</p>
        <StarInput name="rating_overall" label={t.review.overall} />
        <details className="group rounded-xl border border-border px-3 py-2">
          <summary className="cursor-pointer list-none text-sm font-semibold text-muted">
            <span className="inline-block transition group-open:rotate-90 rtl:group-open:-rotate-90">›</span> {t.review.detailsOptional}
          </summary>
          <div className="mt-2 space-y-2">
            <StarInput required={false} name="rating_quality" label={t.worker.quality} />
            <StarInput required={false} name="rating_price" label={t.worker.priceFair} />
            <StarInput required={false} name="rating_punctuality" label={t.worker.punctuality} />
            <StarInput required={false} name="rating_cleanliness" label={t.worker.cleanliness} />
          </div>
        </details>
      </div>

      <fieldset>
        <legend className="label">{t.review.hireAgain}</legend>
        <div className="grid grid-cols-2 gap-2">
          {[["yes", `👍 ${t.review.yes}`], ["no", `👎 ${t.review.no}`]].map(([v, label]) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="would_hire_again" value={v} required className="peer sr-only" />
              <span className="block rounded-xl border border-border py-2.5 text-center font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">{t.review.priceLevel}</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["budget", "mid", "premium"] as const).map((level) => (
            <label key={level} className="cursor-pointer">
              <input type="radio" name="price_level" value={level} required className="peer sr-only" />
              <span className="block rounded-xl border border-border py-2.5 text-center text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                {t.price[level]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="amount_egp">{t.review.amount}</label>
        <input className="field" id="amount_egp" name="amount_egp" inputMode="numeric" dir="ltr" />
      </div>
    </div>
  );
}

/** When, what happened, and photos. */
/**
 * Quick phrases that fit the category (no "good with children" for a supermarket), then ones that fit anyone.
 * When the reviewer would not use them again, the phrases are the negative ones.
 */
function phrasesFor(t: Labels, category?: Category, negative = false) {
  const base = negative ? "phrasesNeg" : "phrases";
  const key = category ? (`${base}${category[0].toUpperCase()}${category.slice(1)}` as keyof Labels["review"]) : null;
  const own = key && typeof t.review[key] === "string" ? (t.review[key] as string).split("|") : [];
  return [...own, ...(t.review[base as keyof Labels["review"]] as string).split("|")];
}

export function StoryFields({ userId, thisMonth, maxPhotos, t, counter, category }: {
  category?: Category;
  userId: string;
  thisMonth: string;
  maxPhotos: number;
  t: Labels;
  /** "{n} of 30 characters", shown live instead of the plain hint. */
  counter?: string;
}) {
  const [length, setLength] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const [used, setUsed] = useState<string[]>([]);
  // Follows "Would you use them again?", which may sit in an earlier step of the same form.
  const [negative, setNegative] = useState(false);
  useEffect(() => {
    const form = area.current?.form;
    if (!form) return;
    const read = () => setNegative((form.elements.namedItem("would_hire_again") as RadioNodeList | null)?.value === "no");
    // Later in the same tick, so a "would use again" pre-selected from the stars is seen too.
    const later = () => setTimeout(read, 0);
    read();
    form.addEventListener("change", later);
    return () => form.removeEventListener("change", later);
  }, []);
  const phrases = phrasesFor(t, category, negative);
  function addPhrase(p: string) {
    const el = area.current!;
    const now = el.value.trim();
    const comma = /[\u0600-\u06FF]/.test(p) ? "، " : ", ";
    const next = now && comma === ", " ? p.charAt(0).toLowerCase() + p.slice(1) : p;
    el.value = now ? `${now.replace(/[.،,]?$/, "")}${comma}${next}` : p;
    setUsed((u) => [...u, p]);
    setLength(el.value.trim().length);
    el.focus();
  }
  return (
    <>
      <div>
        <label className="label" htmlFor="description">{t.review.description}</label>
        <p className="hint mb-1.5">{t.review.phrasesHint}</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {phrases.map((p) => (
            <button
              key={p} type="button" onClick={() => addPhrase(p)} disabled={used.includes(p)}
              className={`rounded-full border px-3 py-1 text-sm font-semibold disabled:opacity-40 ${negative ? "border-red-200 bg-red-50 text-red-900" : "border-border bg-background"}`}
            >
              + {p}
            </button>
          ))}
        </div>
        <textarea
          ref={area}
          className="field min-h-32" id="description" name="description" required minLength={30} maxLength={4000} dir="auto"
          onInput={(e) => setLength(e.currentTarget.value.trim().length)}
        />
        <p className={`hint ${counter && length >= 30 ? "text-accent" : ""}`}>
          {counter ? `${length >= 30 ? "✓ " : ""}${counter.replace("{n}", String(Math.min(length, 30)))}` : t.review.descriptionHint}
        </p>
        <p className="hint">⚖️ {t.review.fairNote}</p>
      </div>

      <div>
        <p className="label">{t.review.photos}</p>
        <PhotoPicker userId={userId} max={maxPhotos} labels={{ add: t.review.addPhotos, uploading: t.review.uploading, error: t.errors.generic }} />
        <p className="hint">{t.review.photosHint}</p>
      </div>

      <div>
        <label className="label" htmlFor="job_month">{t.review.jobDate}</label>
        <input className="field" id="job_month" name="job_month" type="month" max={thisMonth} defaultValue={thisMonth} required />
      </div>
    </>
  );
}

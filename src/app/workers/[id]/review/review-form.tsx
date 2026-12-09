"use client";

import { useActionState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { PhotoPicker } from "@/components/photo-picker";
import { StarInput } from "@/components/star-input";
import type { Dict } from "@/lib/i18n";
import { createReview } from "./actions";

type Props = {
  workerId: string;
  userId: string;
  trades: { id: number; label: string }[];
  defaultTrade?: number;
  thisMonth: string;
  maxPhotos: number;
  t: Labels;
};

type StringKeys<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T];
export type Labels = {
  review: Pick<Dict["review"], StringKeys<Dict["review"]>>;
  worker: Pick<Dict["worker"], "quality" | "priceFair" | "punctuality" | "cleanliness">;
  price: Dict["price"];
  errors: Pick<Dict["errors"], "generic">;
};

export function ReviewForm({ workerId, userId, trades, defaultTrade, thisMonth, maxPhotos, t }: Props) {
  const [state, action, pending] = useActionState(createReview.bind(null, workerId), undefined);

  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-5">
      <ReviewFields userId={userId} trades={trades} defaultTrade={defaultTrade} thisMonth={thisMonth} maxPhotos={maxPhotos} t={t} />
      <FormError message={state?.error} />
      <button className="btn w-full py-3 text-base" disabled={pending}>{t.review.submit}</button>
    </form>
  );
}

/**
 * The review fields, shared by "Write a review" and "Recommend someone" (where the categories chosen above
 * take the place of the trade select).
 */
export function ReviewFields({ userId, trades, defaultTrade, thisMonth, maxPhotos, t }: {
  userId: string;
  trades?: { id: number; label: string }[];
  defaultTrade?: number;
  thisMonth: string;
  maxPhotos: number;
  t: Labels;
}) {
  return (
    <>
      <div className={trades ? "grid grid-cols-2 gap-3" : ""}>
        {trades && (
          <div>
            <label className="label" htmlFor="trade_id">{t.review.trade}</label>
            <select className="field" id="trade_id" name="trade_id" defaultValue={defaultTrade} required>
              {trades.map((tr) => <option key={tr.id} value={tr.id}>{tr.label}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="job_month">{t.review.jobDate}</label>
          <input className="field" id="job_month" name="job_month" type="month" max={thisMonth} defaultValue={thisMonth} required />
        </div>
      </div>

      <div className="space-y-2">
        <p className="label">{t.review.ratings}</p>
        <StarInput name="rating_overall" label={t.review.overall} />
        <div className="space-y-2 border-t border-border pt-2">
          <p className="hint">{t.review.detailsOptional}</p>
          <StarInput required={false} name="rating_quality" label={t.worker.quality} />
          <StarInput required={false} name="rating_price" label={t.worker.priceFair} />
          <StarInput required={false} name="rating_punctuality" label={t.worker.punctuality} />
          <StarInput required={false} name="rating_cleanliness" label={t.worker.cleanliness} />
        </div>
      </div>

      <fieldset>
        <legend className="label">{t.review.priceLevel}</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["budget", "mid", "premium"] as const).map((level) => (
            <label key={level} className="cursor-pointer">
              <input type="radio" name="price_level" value={level} required className="peer sr-only" />
              <span className="block rounded-xl border border-border py-2 text-center text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft">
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

      <div>
        <label className="label" htmlFor="description">{t.review.description}</label>
        <textarea className="field min-h-32" id="description" name="description" required minLength={30} maxLength={4000} />
        <p className="hint">{t.review.descriptionHint}</p>
      </div>

      <div>
        <p className="label">{t.review.photos}</p>
        <PhotoPicker userId={userId} max={maxPhotos} labels={{ add: t.review.addPhotos, uploading: t.review.uploading, error: t.errors.generic }} />
        <p className="hint">{t.review.photosHint}</p>
      </div>

      <fieldset>
        <legend className="label">{t.review.hireAgain}</legend>
        <div className="grid grid-cols-2 gap-2">
          {[["yes", `👍 ${t.review.yes}`], ["no", `👎 ${t.review.no}`]].map(([v, label]) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="would_hire_again" value={v} required className="peer sr-only" />
              <span className="block rounded-xl border border-border py-2 text-center font-semibold peer-checked:border-accent peer-checked:bg-accent-soft">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

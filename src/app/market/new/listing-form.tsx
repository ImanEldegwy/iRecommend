"use client";

import { ShareChoice, type ShareProps } from "@/components/share-choice";
import { useActionState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { PhotoPicker } from "@/components/photo-picker";
import { createListing } from "../actions";

type Labels = {
  itemTitle: string;
  itemTitlePlaceholder: string;
  description: string;
  price: string;
  priceHint: string;
  condition: string;
  anyCondition: string;
  conditions: Record<string, string>;
  phone: string;
  phoneHint: string;
  photos: string;
  photoAdd: string;
  photoUploading: string;
  photoError: string;
  post: string;
};

export function ListingForm({ t, userId, phone, share }: { t: Labels; userId: string; phone: string; share?: ShareProps }) {
  const [state, action, pending] = useActionState(createListing, undefined);
  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">{t.itemTitle}</label>
        <input className="field" id="title" name="title" required minLength={3} maxLength={120} dir="auto" placeholder={t.itemTitlePlaceholder} />
      </div>
      <div>
        <p className="label">{t.photos}</p>
        <PhotoPicker userId={userId} max={5} bucket="listing-photos" labels={{ add: t.photoAdd, uploading: t.photoUploading, error: t.photoError }} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="price">{t.price}</label>
          <input className="field" id="price" name="price" inputMode="numeric" maxLength={10} dir="ltr" />
        </div>
        <div>
          <label className="label" htmlFor="condition">{t.condition}</label>
          <select className="field" id="condition" name="condition" defaultValue="">
            <option value="">{t.anyCondition}</option>
            {Object.entries(t.conditions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      <p className="hint -mt-2">{t.priceHint}</p>
      <div>
        <label className="label" htmlFor="description">{t.description}</label>
        <textarea className="field min-h-24" id="description" name="description" maxLength={2000} dir="auto" />
      </div>
      <div>
        <label className="label" htmlFor="phone">{t.phone}</label>
        <input className="field" id="phone" name="phone" type="tel" required defaultValue={phone} dir="ltr" />
        <p className="hint">{t.phoneHint}</p>
      </div>
      <FormError message={state?.error} />
      <ShareChoice share={share} />
      <button className="btn w-full" disabled={pending}>{t.post}</button>
    </form>
  );
}

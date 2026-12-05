"use client";

import { useActionState, useState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { PhotoPicker } from "@/components/photo-picker";
import { createEvent } from "../actions";

export type EventFormLabels = {
  kind: string; kindEvent: string; kindCampaign: string; itemTitle: string; eventPlaceholder: string;
  campaignPlaceholder: string; photo: string; starts: string; ends: string; campaignEnds: string;
  location: string; locationPlaceholder: string; description: string; howToHelp: string;
  howToHelpPlaceholder: string; phone: string; link: string; post: string;
  photoAdd: string; photoUploading: string; photoError: string;
};

export function EventForm({ t, userId, phone, defaultKind }: { t: EventFormLabels; userId: string; phone: string; defaultKind: "event" | "campaign" }) {
  const [state, action, pending] = useActionState(createEvent, undefined);
  const [kind, setKind] = useState(defaultKind);
  const chip = (active: boolean) =>
    `flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-bold ${active ? "border-accent bg-accent-soft text-accent" : "border-border"}`;
  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <fieldset>
        <legend className="label">{t.kind}</legend>
        <div className="flex gap-2">
          {(["event", "campaign"] as const).map((k) => (
            <label key={k} className={chip(kind === k)}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {k === "event" ? t.kindEvent : t.kindCampaign}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="title">{t.itemTitle}</label>
        <input className="field" id="title" name="title" required minLength={3} maxLength={120} dir="auto"
          placeholder={kind === "event" ? t.eventPlaceholder : t.campaignPlaceholder} />
      </div>
      <div>
        <p className="label">{t.photo}</p>
        <PhotoPicker userId={userId} max={1} bucket="event-photos" labels={{ add: t.photoAdd, uploading: t.photoUploading, error: t.photoError }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {kind === "event" && (
          <div>
            <label className="label" htmlFor="starts_at">{t.starts}</label>
            <input className="field" id="starts_at" name="starts_at" type="datetime-local" required />
          </div>
        )}
        <div>
          <label className="label" htmlFor="ends_at">{kind === "event" ? t.ends : t.campaignEnds}</label>
          <input className="field" id="ends_at" name="ends_at" type="datetime-local" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="location">{t.location}</label>
        <input className="field" id="location" name="location" maxLength={200} dir="auto" placeholder={t.locationPlaceholder} />
      </div>
      <div>
        <label className="label" htmlFor="description">{t.description}</label>
        <textarea className="field min-h-24" id="description" name="description" maxLength={3000} dir="auto" />
      </div>
      {kind === "campaign" && (
        <div>
          <label className="label" htmlFor="how_to_help">{t.howToHelp}</label>
          <textarea className="field min-h-20" id="how_to_help" name="how_to_help" maxLength={1000} dir="auto" placeholder={t.howToHelpPlaceholder} />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="phone">{t.phone}</label>
          <input className="field" id="phone" name="phone" type="tel" defaultValue={phone} dir="ltr" />
        </div>
        <div>
          <label className="label" htmlFor="link">{t.link}</label>
          <input className="field" id="link" name="link" type="url" maxLength={500} dir="ltr" placeholder="https://" />
        </div>
      </div>
      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{t.post}</button>
    </form>
  );
}

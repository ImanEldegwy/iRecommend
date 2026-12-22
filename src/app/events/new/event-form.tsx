"use client";

import { FEATURES } from "@/lib/features";
import { ShareChoice, type ShareProps } from "@/components/share-choice";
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
  whoTitle: string; kidsQ: string; kidsYes: string; kidsNo: string; capacity: string; capacityHint: string;
  needsTickets: string; ticketPrice: string; ticketInfo: string; ticketInfoPlaceholder: string;
  stepWhat: string; stepWhen: string; stepWho: string; stepHelp: string; stepContact: string;
  kindEventHint: string; kindCampaignHint: string; contactHint: string;
};

export function EventForm({ t, userId, phone, defaultKind, share }: { t: EventFormLabels; userId: string; phone: string; defaultKind: "event" | "campaign"; share?: ShareProps }) {
  const [state, action, pending] = useActionState(createEvent, undefined);
  const [kind, setKind] = useState(defaultKind);
  const [kids, setKids] = useState(true);
  const [tickets, setTickets] = useState(false);
  const chip = (active: boolean) =>
    `flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-bold ${active ? "border-accent bg-accent-soft text-accent" : "border-border"}`;
  const section = (n: number, title: string) => (
    <legend className="mb-3 flex items-center gap-2 text-lg font-extrabold">
      <span className="flex size-7 items-center justify-center rounded-full bg-accent text-sm text-white dark:text-black">{n}</span>
      {title}
    </legend>
  );
  const kinds = [
    { k: "event" as const, icon: "🎪", label: t.kindEvent.replace(/^\S+\s/, "").replace(/\s*\(.*\)$/, ""), hint: t.kindEventHint },
    { k: "campaign" as const, icon: "🤝", label: t.kindCampaign.replace(/^\S+\s/, ""), hint: t.kindCampaignHint },
  ];
  let n = 0;
  return (
    <form onSubmit={keepFormOnSubmit(action)} className="space-y-4">
      <fieldset className="card">
        {section(++n, t.stepWhat)}
        <div className="space-y-4">
          {!FEATURES.campaigns && <input type="hidden" name="kind" value="event" />}
          {FEATURES.campaigns && <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t.kind}>
            {kinds.map(({ k, icon, label, hint }) => (
              <label key={k} className={`cursor-pointer rounded-2xl border-2 p-3 text-center transition ${kind === k ? "border-accent bg-accent-soft" : "border-border hover:border-accent/50"}`}>
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                <span aria-hidden className="block text-3xl">{icon}</span>
                <span className={`mt-1 block font-extrabold ${kind === k ? "text-accent" : ""}`}>{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </label>
            ))}
          </div>}
          <div>
            <label className="label" htmlFor="title">{t.itemTitle}</label>
            <input className="field" id="title" name="title" required minLength={3} maxLength={120} dir="auto"
              placeholder={kind === "event" ? t.eventPlaceholder : t.campaignPlaceholder} />
          </div>
          <div>
            <label className="label" htmlFor="description">{t.description}</label>
            <textarea className="field min-h-24" id="description" name="description" maxLength={3000} dir="auto" />
          </div>
          <div>
            <p className="label">{t.photo}</p>
            <PhotoPicker userId={userId} max={1} bucket="event-photos" labels={{ add: t.photoAdd, uploading: t.photoUploading, error: t.photoError }} />
          </div>
        </div>
      </fieldset>

      <fieldset className="card">
        {section(++n, t.stepWhen)}
        <div className="space-y-4">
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
        </div>
      </fieldset>

      {kind === "event" ? (
        <fieldset className="card">
          {section(++n, t.stepWho)}
          <div className="space-y-4">
            <div>
              <p className="label">{t.kidsQ}</p>
              <div className="flex gap-2">
                {[true, false].map((v) => (
                  <label key={String(v)} className={chip(kids === v)}>
                    <input type="radio" name="children_allowed" value={v ? "1" : "0"} checked={kids === v} onChange={() => setKids(v)} className="sr-only" />
                    {v ? t.kidsYes : t.kidsNo}
                  </label>
                ))}
              </div>
            </div>
            {FEATURES.eventBooking && <>
            <div>
              <label className="label" htmlFor="capacity">{t.capacity}</label>
              <input className="field" id="capacity" name="capacity" type="number" min={1} max={100000} inputMode="numeric" />
              <p className="hint">{t.capacityHint}</p>
            </div>
            <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 font-bold transition ${tickets ? "border-accent bg-accent-soft" : "border-border"}`}>
              <input type="checkbox" name="requires_ticket" value="1" checked={tickets} onChange={(ev) => setTickets(ev.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
              {t.needsTickets}
            </label>
            {tickets && (
              <div className="space-y-3">
                <div>
                  <label className="label" htmlFor="ticket_price">{t.ticketPrice}</label>
                  <input className="field" id="ticket_price" name="ticket_price" type="number" min={0} max={1000000} inputMode="numeric" defaultValue={0} />
                </div>
                <div>
                  <label className="label" htmlFor="ticket_info">{t.ticketInfo}</label>
                  <textarea className="field min-h-16" id="ticket_info" name="ticket_info" maxLength={500} dir="auto" placeholder={t.ticketInfoPlaceholder} />
                </div>
              </div>
            )}
            </>}
          </div>
        </fieldset>
      ) : (
        <fieldset className="card">
          {section(++n, t.stepHelp)}
          <label className="label" htmlFor="how_to_help">{t.howToHelp}</label>
          <textarea className="field min-h-20" id="how_to_help" name="how_to_help" maxLength={1000} dir="auto" placeholder={t.howToHelpPlaceholder} />
        </fieldset>
      )}

      <fieldset className="card">
        {section(++n, t.stepContact)}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="phone">💬 {t.phone}</label>
            <input className="field" id="phone" name="phone" type="tel" defaultValue={phone} dir="ltr" />
            <p className="hint">{t.contactHint}</p>
          </div>
          <div>
            <label className="label" htmlFor="link">🔗 {t.link}</label>
            <input className="field" id="link" name="link" type="url" maxLength={500} dir="ltr" placeholder="https://" />
          </div>
        </div>
      </fieldset>

      <FormError message={state?.error} />
      <ShareChoice share={share} />
      <button className="btn w-full py-3 text-base" disabled={pending}>{t.post}</button>
    </form>
  );
}

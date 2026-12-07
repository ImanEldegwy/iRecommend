"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/form-error";
import { rsvpEvent } from "../actions";

export type RsvpLabels = {
  areYouGoing: string; going: string; notGoing: string; adults: string; kids: string; bookTickets: string;
  updateBooking: string; youreGoing: string; youreNotGoing: string; changeAnswer: string; takeBack: string;
  yourTicket: string; ticketCode: string; total: string; payInfo: string; paid: string; unpaid: string;
  sharedWithOrganizer: string; full: string; over: string; party: string;
};

export type MyAnswer = { status: "going" | "not_going"; adults: number; children: number; ticket_code: string | null; paid: boolean } | null;

/** The "are you going?" card on an event: answer, say how many are coming, or book tickets. */
export function RsvpPanel({
  eventId, mine, kidsAllowed, requiresTicket, price, placesLeft, over, payInfo, locale, t,
}: {
  eventId: string;
  mine: MyAnswer;
  kidsAllowed: boolean;
  requiresTicket: boolean;
  price: number;
  placesLeft: number | null;
  over: boolean;
  payInfo: string | null;
  locale: string;
  t: RsvpLabels;
}) {
  const [state, action, pending] = useActionState(rsvpEvent, undefined);
  const [editing, setEditing] = useState(false);
  const [adults, setAdults] = useState(mine?.status === "going" ? mine.adults : 1);
  const [kids, setKids] = useState(mine?.status === "going" ? mine.children : 0);

  if (over) return <p className="card text-center text-muted">{t.over}</p>;

  const myPlaces = mine?.status === "going" ? mine.adults + mine.children : 0;
  const maxParty = Math.min(10, placesLeft === null ? 10 : placesLeft + myPlaces);
  const full = maxParty <= 0;
  const total = (n: number) => t.total.replace("{n}", (n * price).toLocaleString(locale));

  const hidden = (status: string) => (
    <>
      <input type="hidden" name="id" value={eventId} />
      <input type="hidden" name="status" value={status} />
    </>
  );

  // Already answered and not changing it.
  if (mine && !editing) {
    return (
      <section className="card space-y-3">
        {mine.status === "going" && requiresTicket && mine.ticket_code ? (
          <div className="overflow-hidden rounded-2xl border-2 border-dashed border-accent">
            <div className="flex items-center justify-between gap-3 bg-accent-soft/60 p-4">
              <div>
                <p className="text-xs font-bold uppercase text-accent">🎟️ {t.yourTicket}</p>
                <p className="text-sm">{t.party}</p>
                {price > 0 && <p className="font-extrabold">{total(mine.adults + mine.children)}</p>}
              </div>
              <div className="text-end">
                <p className="text-[11px] font-semibold text-muted">{t.ticketCode}</p>
                <p className="font-mono text-2xl font-extrabold tracking-widest" dir="ltr">{mine.ticket_code}</p>
                {price > 0 && (
                  <p className={`text-xs font-bold ${mine.paid ? "text-accent" : "text-danger"}`}>{mine.paid ? t.paid : t.unpaid}</p>
                )}
              </div>
            </div>
            {payInfo && (
              <div className="p-4 text-sm">
                <p className="font-bold">{t.payInfo}</p>
                <p className="whitespace-pre-line" dir="auto">{payInfo}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-lg font-bold">{mine.status === "going" ? t.youreGoing : t.youreNotGoing}</p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost flex-1" onClick={() => setEditing(true)}>
            {mine.status === "going" && requiresTicket ? t.updateBooking : t.changeAnswer}
          </button>
          <form action={action} className="flex-1">
            {hidden("none")}
            <button className="btn-ghost w-full text-danger" disabled={pending}>{t.takeBack}</button>
          </form>
        </div>
        <FormError message={state?.error} />
      </section>
    );
  }

  const options = (max: number, min = 0) => Array.from({ length: max - min + 1 }, (_, i) => i + min);

  return (
    <section className="card space-y-3">
      <p className="text-lg font-bold">{t.areYouGoing}</p>
      {full ? (
        <p className="font-semibold text-danger">{t.full}</p>
      ) : (
        <form action={action} className="space-y-3">
          {hidden("going")}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="adults">{t.adults}</label>
              <select className="field" id="adults" name="adults" value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
                {options(maxParty, kidsAllowed ? 0 : 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            {kidsAllowed && (
              <div>
                <label className="label" htmlFor="children">{t.kids}</label>
                <select className="field" id="children" name="children" value={kids} onChange={(e) => setKids(Number(e.target.value))}>
                  {options(Math.max(0, maxParty - adults)).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            )}
          </div>
          {requiresTicket && price > 0 && adults + kids > 0 && <p className="font-extrabold">{total(adults + kids)}</p>}
          <button className="btn w-full" disabled={pending || adults + kids < 1}>{requiresTicket ? t.bookTickets : t.going}</button>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="share_phone" value="yes" defaultChecked={requiresTicket} className="mt-1 size-4 shrink-0 accent-accent" />
            <span>{t.sharedWithOrganizer}</span>
          </label>
        </form>
      )}
      <form action={action}>
        {hidden("not_going")}
        <button className="btn-ghost w-full" disabled={pending}>{t.notGoing}</button>
      </form>
      {editing && (
        <button type="button" className="w-full text-sm text-muted underline" onClick={() => setEditing(false)}>✕</button>
      )}
      <FormError message={state?.error} />
    </section>
  );
}

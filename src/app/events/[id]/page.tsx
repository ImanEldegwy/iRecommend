import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { notFound } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { EVENT_FIELDS, getEventCounts, signPhotos, type CommunityEvent } from "@/lib/data";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { decideEvent, deleteEvent, setEventCancelled, setEventHidden, setTicketPaid } from "../actions";
import { RsvpPanel, type MyAnswer } from "./rsvp-panel";
import { formatNumber } from "@/lib/i18n";
import { whenLabel } from "../event-card";
import { ReportButton } from "@/components/report-button";
import { reportLabels } from "@/app/report-labels";

type Guest = {
  user_id: string; full_name: string; phone: string | null; building: string | null; member_type: string | null;
  status: "going" | "not_going"; adults: number; children: number; ticket_code: string | null; paid: boolean;
};

/** Now, read outside render so the page stays pure. */
function nowMs() {
  return Date.now();
}

export default async function EventPage({ params, searchParams }: PageProps<"/events/[id]">) {
  const [{ supabase, userId, isLeader, community }, { t, lang }, { id }, sp] = await Promise.all([requireVerified(), getDict(), params, searchParams]);
  const shared = Math.min(Number(sp.shared) || 0, 20);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: ev } = await supabase.from("events").select(EVENT_FIELDS).eq("id", id).maybeSingle<CommunityEvent>();
  if (!ev) notFound();
  const mine = ev.author_id === userId;
  const e = t.events;
  const isEvent = ev.kind === "event";
  const canSeeGuests = isEvent && (mine || isLeader);
  const [photos, counts, { data: myAnswer }, { data: guestData }] = await Promise.all([
    signPhotos(supabase, ev.photo_path ? [ev.photo_path] : [], "event-photos"),
    getEventCounts(supabase, isEvent ? [ev.id] : []),
    isEvent
      ? supabase.from("event_rsvps").select("status, adults, children, ticket_code, paid").eq("event_id", ev.id).eq("user_id", userId).maybeSingle<NonNullable<MyAnswer>>()
      : Promise.resolve({ data: null }),
    canSeeGuests ? supabase.rpc("event_guests", { p_event_id: ev.id }) : Promise.resolve({ data: [] }),
  ]);
  const photo = ev.photo_path ? photos.get(ev.photo_path) : undefined;
  const count = counts.get(ev.id) ?? { people: 0, households: 0, not_going: 0 };
  const placesLeft = ev.capacity === null ? null : Math.max(0, ev.capacity - count.people);
  const over = !!(ev.ends_at ?? ev.starts_at) && new Date((ev.ends_at ?? ev.starts_at)!).getTime() < nowMs();
  const price = ev.ticket_price_egp ?? 0;
  const guests = (guestData ?? []) as Guest[];
  const party = (a: number, c: number) => e.guestParty(a, c);

  return (
    <div className="space-y-4">
      <Link href={isEvent ? "/events" : "/events?tab=campaigns"} className="text-sm font-semibold text-accent">← {e.title}</Link>
      {shared > 0 && (
        <p role="status" className="card border-accent bg-accent-soft font-semibold">🔁 {t.share.done(shared)}</p>
      )}

      <article className="card overflow-hidden p-0">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="max-h-80 w-full object-cover" />
        ) : (
          <div className={`flex h-28 items-center justify-center text-5xl ${isEvent ? "bg-amber-100 dark:bg-amber-950" : "bg-rose-100 dark:bg-rose-950"}`}>
            {isEvent ? "🎪" : "🤝"}
          </div>
        )}
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-background px-2 py-0.5 text-xs font-bold">{isEvent ? e.badgeEvent : e.badgeCampaign}</span>
            {ev.status === "pending" ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{e.pending}</span>
            ) : ev.status !== "visible" && (
              <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">
                {ev.status === "hidden" ? e.hidden : ev.status === "rejected" ? e.rejected : e.cancelled}
              </span>
            )}
          </div>
          {ev.status === "pending" && mine && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{e.pendingNote}</p>}
          {ev.status === "rejected" && mine && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-semibold text-danger" dir="auto">{e.rejectedNote(ev.decision_note)}</p>}
          {ev.status === "pending" && isLeader && (
            <form action={decideEvent} className="space-y-2 rounded-xl border border-border p-3">
              <input type="hidden" name="event_id" value={ev.id} />
              <input className="field" name="note" maxLength={500} placeholder={t.admin.notePlaceholder} />
              <div className="grid grid-cols-2 gap-2">
                <button name="decision" value="approve" className="btn">✓ {t.admin.approve}</button>
                <button name="decision" value="reject" className="btn-ghost text-danger">✕ {t.admin.reject}</button>
              </div>
            </form>
          )}
          <h1 className="text-2xl font-extrabold" dir="auto">{ev.title}</h1>
          <p className="font-semibold">🗓️ {whenLabel(ev, t, lang)}</p>
          {ev.location && <p className="font-semibold" dir="auto">📍 {ev.location}</p>}
          {isEvent && (
            <div className="flex flex-wrap gap-2 text-sm font-semibold">
              <span className="rounded-full bg-accent-soft px-3 py-1 text-accent">{e.goingCount(count.people)}</span>
              <span className="rounded-full bg-background px-3 py-1">{ev.children_allowed ? e.kidsYes : e.kidsNo}</span>
              {ev.requires_ticket ? (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                  {price > 0 ? e.ticketBadge(formatNumber(price, lang)) : e.freeTickets}
                </span>
              ) : (
                <span className="rounded-full bg-background px-3 py-1">{e.free}</span>
              )}
              {placesLeft !== null && (
                <span className={`rounded-full px-3 py-1 ${placesLeft === 0 ? "bg-danger text-white" : "bg-background"}`}>
                  {placesLeft === 0 ? e.full : e.placesLeft(placesLeft)}
                </span>
              )}
            </div>
          )}
          {ev.description && <p className="whitespace-pre-line" dir="auto">{ev.description}</p>}
          {ev.how_to_help && (
            <div className="rounded-xl bg-accent-soft/60 p-3">
              <p className="text-sm font-bold">{e.howToHelp.replace(/ \(.*\)$/, "")}</p>
              <p className="whitespace-pre-line" dir="auto">{ev.how_to_help}</p>
            </div>
          )}
          <p className="text-xs text-muted">✓ {e.by(ev.author?.full_name.split(" ")[0] ?? "", placeLabel(t, community.kind, ev.member))}</p>
        </div>
      </article>

      {isEvent && ev.status === "visible" && (
        <RsvpPanel
          eventId={ev.id}
          mine={myAnswer ?? null}
          kidsAllowed={ev.children_allowed}
          requiresTicket={ev.requires_ticket}
          price={price}
          placesLeft={placesLeft}
          over={over}
          payInfo={ev.ticket_info}
          locale={lang === "ar" ? "ar-EG" : "en-GB"}
          t={{
            areYouGoing: e.areYouGoing, going: e.going, notGoing: e.notGoing, adults: e.adults, kids: e.kids,
            bookTickets: e.bookTickets, updateBooking: e.updateBooking,
            youreGoing: e.youreGoing((myAnswer?.adults ?? 0) + (myAnswer?.children ?? 0)),
            youreNotGoing: e.youreNotGoing, changeAnswer: e.changeAnswer, takeBack: e.takeBack, yourTicket: e.yourTicket,
            ticketCode: e.ticketCode, total: e.total("{n}"), payInfo: e.payInfo, paid: e.paid, unpaid: e.unpaid,
            sharedWithOrganizer: e.sharedWithOrganizer, full: e.full, over: e.over,
            party: myAnswer ? party(myAnswer.adults, myAnswer.children) : "",
          }}
        />
      )}

      {canSeeGuests && (
        <section className="card space-y-3">
          <div>
            <h2 className="text-lg font-extrabold">📋 {e.guestsTitle}</h2>
            <p className="text-sm text-muted">{e.guestsSummary(count.people, count.households, count.not_going)}</p>
          </div>
          {guests.length === 0 ? (
            <p className="text-sm text-muted">{e.noGuests}</p>
          ) : (
            <ul className="divide-y divide-border">
              {guests.map((g) => (
                <li key={g.user_id} className={`flex flex-wrap items-center gap-2 py-2.5 ${g.status === "not_going" ? "opacity-60" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{g.full_name}</span>
                    <span className="block text-xs text-muted">
                      {placeLabel(t, community.kind, g)}
                      {" · "}
                      {g.status === "going" ? party(g.adults, g.children) : e.notGoingLabel}
                      {g.ticket_code && <> · <span className="font-mono font-bold" dir="ltr">{g.ticket_code}</span></>}
                    </span>
                  </span>
                  {g.status === "going" && g.phone && (
                    <a href={whatsappLink(g.phone)} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent underline" dir="ltr">
                      {displayPhone(g.phone)}
                    </a>
                  )}
                  {g.status === "going" && ev.requires_ticket && price > 0 && (
                    <form action={setTicketPaid}>
                      <input type="hidden" name="id" value={ev.id} />
                      <input type="hidden" name="user_id" value={g.user_id} />
                      <input type="hidden" name="paid" value={g.paid ? "0" : "1"} />
                      <button className={`rounded-full px-2.5 py-1 text-xs font-bold ${g.paid ? "bg-accent text-white dark:text-black" : "border border-border"}`}>
                        {g.paid ? e.paid : e.markPaid}
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {(ev.contact_phone || ev.link_url) && ev.status === "visible" && (
        <div className="flex flex-wrap gap-2">
          {ev.contact_phone && !mine && (
            <a href={`${whatsappLink(ev.contact_phone)}?text=${encodeURIComponent(ev.title)}`} target="_blank" rel="noopener noreferrer" className="btn flex-1">
              💬 {e.contact} · <span dir="ltr">{displayPhone(ev.contact_phone)}</span>
            </a>
          )}
          {ev.link_url && (
            <a href={ev.link_url} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost flex-1">🔗 {e.openLink}</a>
          )}
        </div>
      )}

      {mine && ev.status !== "hidden" && (
        <section className="card flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold">{e.yours}</p>
          <div className="flex flex-wrap gap-2">
            {(ev.status === "visible" || ev.status === "cancelled") && <form action={setEventCancelled}>
              <input type="hidden" name="id" value={ev.id} />
              <input type="hidden" name="cancelled" value={ev.status === "cancelled" ? "0" : "1"} />
              <button className="btn-ghost">{ev.status === "cancelled" ? e.restore : e.cancel}</button>
            </form>}
            <form action={deleteEvent}>
              <input type="hidden" name="id" value={ev.id} />
              <button className="btn-ghost text-danger">{e.delete}</button>
            </form>
          </div>
        </section>
      )}

      {!mine && ev.status === "visible" && <ReportButton kind="event" id={ev.id} path={`/events/${ev.id}`} t={reportLabels(t)} />}

      {isLeader && (ev.status === "visible" || ev.status === "hidden") && (
        <form action={setEventHidden}>
          <input type="hidden" name="id" value={ev.id} />
          <input type="hidden" name="hidden" value={ev.status === "hidden" ? "0" : "1"} />
          <button className="text-xs font-semibold text-danger underline">{ev.status === "hidden" ? e.unhide : e.hide}</button>
        </form>
      )}
    </div>
  );
}

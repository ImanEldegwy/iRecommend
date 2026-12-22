import Link from "next/link";
import { headers } from "next/headers";
import { placeLabel } from "@/lib/places";
import { notFound } from "next/navigation";
import { FEATURES } from "@/lib/features";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { EVENT_FIELDS, getEventCounts, signPhotos, type CommunityEvent } from "@/lib/data";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { decideEvent, deleteEvent, setEventCancelled, setEventHidden } from "../actions";
import { RsvpPanel, type MyAnswer } from "./rsvp-panel";
import { HelpPanel } from "./help-panel";
import { dateParts, formatDate, formatDateTime, formatLongDate, formatNumber, formatTime } from "@/lib/i18n";
import { coverEmoji, coverGradient } from "@/lib/covers";
import { ReportButton } from "@/components/report-button";
import { reportLabels } from "@/app/report-labels";


/** Google Calendar "add event" link (times in UTC). */
function calendarLink(title: string, start: string, end: string | null, location: string | null) {
  const iso = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const s = new Date(start);
  const e = end ? new Date(end) : new Date(s.getTime() + 2 * 3600_000);
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${iso(s)}/${iso(e)}` });
  if (location) q.set("location", location);
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Now, read outside render so the page stays pure. */
function nowMs() {
  return Date.now();
}

export default async function EventPage({ params, searchParams }: PageProps<"/events/[id]">) {
  const [{ supabase, userId, isLeader, community }, { t, lang }, { id }, sp] = await Promise.all([requireVerified(), getDict(), params, searchParams]);
  const shared = Math.min(Number(sp.shared) || 0, 20);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: ev } = await supabase.from("events").select(EVENT_FIELDS).eq("id", id).maybeSingle<CommunityEvent>();
  if (!ev || (!FEATURES.campaigns && ev.kind === "campaign")) notFound();
  const mine = ev.author_id === userId;
  const e = t.events;
  const isEvent = ev.kind === "event";
  const [photos, counts, { data: myAnswer }, { data: teamRow }, { data: invite }, hdrs] = await Promise.all([
    signPhotos(supabase, ev.photo_path ? [ev.photo_path] : [], "event-photos"),
    getEventCounts(supabase, [ev.id]),
    supabase.from("event_rsvps").select("status, adults, children, ticket_code, paid, note").eq("event_id", ev.id).eq("user_id", userId)
      .maybeSingle<NonNullable<MyAnswer> & { note: string | null }>(),
    !mine
      ? supabase.from("event_team").select("event_id").eq("event_id", ev.id).eq("user_id", userId).maybeSingle()
      : Promise.resolve({ data: null }),
    !mine
      ? supabase.from("event_invites").select("inviter:profiles!event_invites_invited_by_fkey(full_name)").eq("event_id", ev.id).eq("user_id", userId)
          .maybeSingle<{ inviter: { full_name: string } | null }>()
      : Promise.resolve({ data: null }),
    headers(),
  ]);
  const onTeam = !!teamRow;
  const link = `https://${hdrs.get("host")}/events/${ev.id}`;
  const shareText = e.shareEventText(ev.title, isEvent && ev.starts_at ? formatDateTime(ev.starts_at, lang) : "", link);
  const booking = isEvent && FEATURES.eventBooking;
  // The guest list and invitations: always for campaigns (helpers), for events only while booking is on.
  const canSeeGuests = (!isEvent || booking) && (mine || isLeader || onTeam);
  const photo = ev.photo_path ? photos.get(ev.photo_path) : undefined;
  const count = counts.get(ev.id) ?? { people: 0, households: 0, not_going: 0 };
  const placesLeft = ev.capacity === null ? null : Math.max(0, ev.capacity - count.people);
  const over = !!(ev.ends_at ?? ev.starts_at) && new Date((ev.ends_at ?? ev.starts_at)!).getTime() < nowMs();
  const price = ev.ticket_price_egp ?? 0;
  const party = (a: number, c: number) => e.guestParty(a, c);

  return (
    <div className="space-y-4">
      <Link href={isEvent ? "/events" : "/events?tab=campaigns"} className="text-sm font-semibold text-accent">← {FEATURES.campaigns ? e.title : e.titleOnly}</Link>
      {invite && !myAnswer && ev.status === "visible" && (
        <p role="status" className="card border-accent bg-accent-soft font-bold">{e.invitedYou(invite.inviter?.full_name.split(" ")[0] ?? "")}</p>
      )}
      {shared > 0 && (
        <p role="status" className="card border-accent bg-accent-soft font-semibold">🔁 {t.share.done(shared)}</p>
      )}

      <article className="card overflow-hidden p-0">
        <div className="relative">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="max-h-80 w-full object-cover" />
          ) : (
            <div aria-hidden className={`flex h-44 items-center justify-center bg-gradient-to-br ${coverGradient(ev.id)}`}>
              <span className="flex size-24 items-center justify-center rounded-full bg-white/25 text-6xl shadow-inner backdrop-blur-sm">
                {coverEmoji(ev.title, isEvent ? "🎪" : "🤝")}
              </span>
            </div>
          )}
          <div className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-gray-900 shadow-sm">{isEvent ? e.badgeEvent : e.badgeCampaign}</span>
            {ev.status === "pending" ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 shadow-sm">{e.pending}</span>
            ) : ev.status !== "visible" && (
              <span className="rounded-full bg-danger px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                {ev.status === "hidden" ? e.hidden : ev.status === "rejected" ? e.rejected : e.cancelled}
              </span>
            )}
          </div>
        </div>
        <div className="space-y-4 p-4 sm:p-5">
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
          <h1 className="text-2xl font-extrabold leading-snug sm:text-3xl" dir="auto">{ev.title}</h1>

          <div className="space-y-3">
            {isEvent && ev.starts_at ? (
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-accent-soft text-accent">
                  <span className="text-lg font-extrabold leading-none">{dateParts(ev.starts_at, lang).day}</span>
                  <span className="text-[11px] font-bold">{dateParts(ev.starts_at, lang).month}</span>
                </span>
                <span className="min-w-0">
                  <span className="block font-bold">{formatLongDate(ev.starts_at, lang)}</span>
                  <span className="block text-sm text-muted" dir="auto">
                    {!ev.ends_at
                      ? e.from(formatTime(ev.starts_at, lang))
                      : formatLongDate(ev.ends_at, lang) === formatLongDate(ev.starts_at, lang)
                        ? `${formatTime(ev.starts_at, lang)} – ${formatTime(ev.ends_at, lang)}`
                        : `${formatTime(ev.starts_at, lang)} – ${formatDateTime(ev.ends_at, lang)}`}
                  </span>
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-xl">🗓️</span>
                <span className="font-bold">{ev.ends_at ? e.until(formatDate(ev.ends_at, lang, true)) : e.ongoing}</span>
              </div>
            )}
            {ev.location && (
              <div className="flex items-center gap-3">
                <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-xl">📍</span>
                <span className="font-bold" dir="auto">{ev.location}</span>
              </div>
            )}
          </div>

          {!isEvent && (
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="rounded-full bg-accent-soft px-3 py-1.5 text-accent">{e.helpersCount(count.households)}</span>
            </div>
          )}
          {isEvent && (
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              {booking && <span className="rounded-full bg-accent-soft px-3 py-1.5 text-accent">{e.goingCount(count.people)}</span>}
              <span className="rounded-full bg-background px-3 py-1.5">{ev.children_allowed ? e.kidsYes : e.kidsNo}</span>
              {booking && (ev.requires_ticket ? (
                <span className="rounded-full bg-amber-100 px-3 py-1.5 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                  {price > 0 ? e.ticketBadge(formatNumber(price, lang)) : e.freeTickets}
                </span>
              ) : (
                <span className="rounded-full bg-background px-3 py-1.5">{e.free}</span>
              ))}
              {booking && placesLeft !== null && (
                <span className={`rounded-full px-3 py-1.5 ${placesLeft === 0 ? "bg-danger text-white" : "bg-background"}`}>
                  {placesLeft === 0 ? e.full : e.placesLeft(placesLeft)}
                </span>
              )}
            </div>
          )}

          {isEvent && ev.starts_at && !over && ev.status === "visible" && (
            <a
              href={calendarLink(ev.title, ev.starts_at, ev.ends_at, ev.location)} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
            >📅 {e.addToCalendar}</a>
          )}

          {(ev.description || ev.how_to_help) && (
            <div className="space-y-3 border-t border-border pt-4">
              {ev.description && (
                <div>
                  <p className="mb-1 text-sm font-bold text-muted">{e.about}</p>
                  <p className="whitespace-pre-line leading-relaxed" dir="auto">{ev.description}</p>
                </div>
              )}
              {ev.how_to_help && (
                <div className="rounded-xl bg-accent-soft/60 p-3">
                  <p className="text-sm font-bold">{e.howToHelp.replace(/ \(.*\)$/, "")}</p>
                  <p className="whitespace-pre-line" dir="auto">{ev.how_to_help}</p>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-base font-extrabold text-white dark:text-black">
              {(ev.author?.full_name ?? "?").trim().charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted">{e.organizer}</span>
              <span className="block truncate text-sm font-bold">
                {ev.author?.full_name.split(" ")[0] ?? ""}<span className="font-normal text-muted"> · {placeLabel(t, community.kind, ev.member)}</span>
              </span>
            </span>
            {ev.status === "visible" && ev.contact_phone && !mine && (
              <a
                href={`${whatsappLink(ev.contact_phone)}?text=${encodeURIComponent(ev.title)}`} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3.5 py-2 text-sm font-bold text-white shadow-sm transition hover:brightness-95"
              >💬 {e.whatsapp}</a>
            )}
            {ev.status === "visible" && ev.link_url && (
              <a href={ev.link_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-bold transition hover:border-accent">
                🔗 {e.openLink}
              </a>
            )}
            {mine && ev.status === "visible" && (
              <p className="w-full rounded-xl bg-background px-3 py-2 text-xs text-muted">
                💡 {isEvent
                  ? ev.contact_phone ? e.eventRepliesTo(displayPhone(ev.contact_phone)) : e.eventNoContactNote
                  : ev.contact_phone ? e.repliesTo(displayPhone(ev.contact_phone)) : e.noContactNote}
              </p>
            )}
          </div>
        </div>
      </article>

      {!isEvent && ev.status === "visible" && !mine && (
        <HelpPanel
          eventId={ev.id}
          mine={myAnswer ? { note: myAnswer.note } : null}
          over={!!ev.ends_at && new Date(ev.ends_at).getTime() < nowMs()}
          t={{
            title: e.helpTitle, btn: e.helpBtn, note: e.helpNote, notePlaceholder: e.helpNotePlaceholder, share: e.helpShare,
            youHelp: e.youHelp, edit: e.helpEdit, undo: e.helpUndo, over: e.helpOver, count: e.helpersCount(count.households),
          }}
        />
      )}

      {booking && ev.status === "visible" && (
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
        <Link href={`/events/${ev.id}/tickets`} className="card flex items-center gap-3 transition hover:border-accent">
          <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-2xl dark:bg-amber-950">{isEvent ? "🎟️" : "🙋"}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-extrabold">{isEvent ? e.ticketsTitle : e.helpersTitle}</span>
            <span className="block text-sm text-muted">
              {onTeam && !mine && !isLeader ? e.teamYou : isEvent ? e.guestsSummary(count.people, count.households, count.not_going) : e.helpersSummary(count.households)}
            </span>
          </span>
          <span aria-hidden className="text-xl text-muted">›</span>
        </Link>
      )}

      {ev.status === "visible" && (
        <div className="grid grid-cols-2 gap-2">
          {canSeeGuests && (
            <Link href={`/events/${ev.id}/tickets#invite`} className="btn">{e.inviteBtn}</Link>
          )}
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className={`btn-ghost ${canSeeGuests ? "" : "col-span-2"}`}>
            {e.shareWhatsapp}
          </a>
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

import Link from "next/link";
import type { CommunityEvent } from "@/lib/data";
import { FEATURES } from "@/lib/features";
import { dateParts, formatDate, formatDateTime, formatNumber, formatTime, type Dict, type Lang } from "@/lib/i18n";
import { coverEmoji, coverGradient } from "@/lib/covers";

/** When an event or campaign happens, in one short line. */
export function whenLabel(e: CommunityEvent, t: Dict, lang: Lang) {
  if (e.kind === "event" && e.starts_at) {
    return e.ends_at ? `${formatDateTime(e.starts_at, lang)} – ${formatDateTime(e.ends_at, lang)}` : formatDateTime(e.starts_at, lang);
  }
  return e.ends_at ? t.events.until(formatDate(e.ends_at, lang, true)) : t.events.ongoing;
}

/** Short badges for an event: how many are going and tickets (while booking is on), adults only. */
export function eventBadges(e: CommunityEvent, going: number | undefined, t: Dict, lang: Lang) {
  if (e.kind !== "event") return [];
  const out: string[] = [];
  if (FEATURES.eventBooking && going) out.push(t.events.goingCount(going));
  if (FEATURES.eventBooking && e.requires_ticket) out.push(e.ticket_price_egp ? t.events.ticketBadge(formatNumber(e.ticket_price_egp, lang)) : t.events.freeTickets);
  if (!e.children_allowed) out.push(t.events.kidsNo);
  return out;
}

/** A compact row for events and campaigns: date tile (or 🤝), title, when and where, optional cover. */
export function EventCard({ event, photo, going, t, lang }: { event: CommunityEvent; photo?: string; going?: number; t: Dict; lang: Lang }) {
  const badges = eventBadges(event, going, t, lang);
  const parts = event.kind === "event" && event.starts_at ? dateParts(event.starts_at, lang) : null;
  const off = event.status !== "visible";
  return (
    <Link href={`/events/${event.id}`} className={`card flex h-full items-center gap-3 p-3 transition hover:border-accent ${off ? "opacity-60" : ""}`}>
      {parts ? (
        <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <span className="text-xl font-extrabold leading-none">{parts.day}</span>
          <span className="text-xs font-bold">{parts.month}</span>
        </span>
      ) : (
        <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-2xl dark:bg-rose-950">🤝</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold" dir="auto">{event.title}</span>
        <span className="block truncate text-xs text-muted">{whenLabel(event, t, lang)}</span>
        {event.location && <span className="block truncate text-xs text-muted" dir="auto">📍 {event.location}</span>}
        {badges.length > 0 && <span className="block truncate text-xs font-semibold text-accent">{badges.join(" · ")}</span>}
        {off && (
          <span className="mt-0.5 inline-block rounded-full bg-danger px-2 text-[11px] font-bold text-white">
            {event.status === "hidden" ? t.events.hidden : t.events.cancelled}
          </span>
        )}
      </span>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      )}
    </Link>
  );
}

function Cover({ event, photo, fallback }: { event: CommunityEvent; photo?: string; fallback: string }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
  ) : (
    <div aria-hidden className={`flex h-full items-center justify-center bg-gradient-to-br ${coverGradient(event.id)}`}>
      <span className="flex size-16 items-center justify-center rounded-full bg-white/25 text-4xl shadow-inner backdrop-blur-sm transition duration-300 group-hover:scale-110">
        {coverEmoji(event.title, fallback)}
      </span>
    </div>
  );
}

function OffBadge({ event, t }: { event: CommunityEvent; t: Dict }) {
  if (event.status === "visible") return null;
  return (
    <span className="absolute end-2 top-2 rounded-full bg-danger px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
      {event.status === "hidden" ? t.events.hidden : t.events.cancelled}
    </span>
  );
}

/** A picture card for an event: cover with a date tile, title, time and place, and who's going. */
export function EventTile({ event, photo, going, t, lang }: { event: CommunityEvent; photo?: string; going?: number; t: Dict; lang: Lang }) {
  const parts = event.starts_at ? dateParts(event.starts_at, lang) : null;
  const price = event.ticket_price_egp ?? 0;
  return (
    <Link href={`/events/${event.id}`} className={`group card flex h-full flex-col overflow-hidden p-0 transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md ${event.status !== "visible" ? "opacity-60" : ""}`}>
      <div className="relative aspect-[5/2] overflow-hidden sm:aspect-[16/9]">
        <Cover event={event} photo={photo} fallback="🎪" />
        {parts && (
          <span className="absolute start-2 top-2 flex size-14 flex-col items-center justify-center rounded-2xl bg-white/95 text-gray-900 shadow-md">
            <span className="text-xl font-extrabold leading-none">{parts.day}</span>
            <span className="text-[11px] font-bold text-accent">{parts.month}</span>
          </span>
        )}
        <OffBadge event={event} t={t} />
        {FEATURES.eventBooking && event.requires_ticket && (
          <span className="absolute bottom-2 end-2 rounded-full bg-white/95 px-2.5 py-1 text-xs font-extrabold text-gray-900 shadow-sm">
            {price > 0 ? t.events.ticketBadge(formatNumber(price, lang)) : t.events.freeTickets}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="line-clamp-2 font-extrabold leading-snug" dir="auto">{event.title}</span>
        {parts && event.starts_at && (
          <span className="text-xs font-semibold text-muted">🕒 {parts.weekday} · {formatTime(event.starts_at, lang)}</span>
        )}
        {event.location && <span className="truncate text-xs text-muted" dir="auto">📍 {event.location}</span>}
        <span className="mt-auto flex flex-wrap gap-1.5 pt-1.5 text-[11px] font-bold">
          {FEATURES.eventBooking && !!going && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-accent">{t.events.goingCount(going)}</span>}
          {!event.children_allowed && <span className="rounded-full bg-background px-2 py-0.5">{t.events.kidsNo}</span>}
        </span>
      </div>
    </Link>
  );
}

/** A picture card for a campaign: cover, title, how to help, how many neighbors are helping. */
export function CampaignTile({ event, photo, helpers, t, lang }: { event: CommunityEvent; photo?: string; helpers?: number; t: Dict; lang: Lang }) {
  return (
    <Link href={`/events/${event.id}`} className={`group card flex h-full flex-col overflow-hidden p-0 transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md ${event.status !== "visible" ? "opacity-60" : ""}`}>
      <div className="relative aspect-[5/2] overflow-hidden sm:aspect-[16/9]">
        <Cover event={event} photo={photo} fallback="🤝" />
        <span className="absolute start-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-gray-900 shadow-sm">
          {event.ends_at ? t.events.until(formatDate(event.ends_at, lang, true)) : t.events.ongoing}
        </span>
        <OffBadge event={event} t={t} />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="line-clamp-2 font-extrabold leading-snug" dir="auto">{event.title}</span>
        {(event.how_to_help || event.description) && (
          <span className="line-clamp-2 text-xs text-muted" dir="auto">{event.how_to_help || event.description}</span>
        )}
        <span className="mt-auto pt-1.5 text-[11px] font-bold">
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-accent">{t.events.helpersCount(helpers ?? 0)}</span>
        </span>
      </div>
    </Link>
  );
}

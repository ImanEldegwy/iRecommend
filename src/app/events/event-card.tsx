import Link from "next/link";
import type { CommunityEvent } from "@/lib/data";
import { dateParts, formatDate, formatDateTime, formatNumber, formatTime, type Dict, type Lang } from "@/lib/i18n";
import { Clock, HandHeart, MapPin } from "lucide-react";
import { PlainCover } from "@/components/cover";

/** When an event or campaign happens, in one short line. */
export function whenLabel(e: CommunityEvent, t: Dict, lang: Lang) {
  if (e.kind === "event" && e.starts_at) {
    return e.ends_at ? `${formatDateTime(e.starts_at, lang)} – ${formatDateTime(e.ends_at, lang)}` : formatDateTime(e.starts_at, lang);
  }
  return e.ends_at ? t.events.until(formatDate(e.ends_at, lang, true)) : t.events.ongoing;
}

/** Short badges for an event: how many are going, tickets, adults only. */
export function eventBadges(e: CommunityEvent, going: number | undefined, t: Dict, lang: Lang) {
  if (e.kind !== "event") return [];
  const out: string[] = [];
  if (going) out.push(t.events.goingCount(going));
  if (e.requires_ticket) out.push(e.ticket_price_egp ? t.events.ticketBadge(formatNumber(e.ticket_price_egp, lang)) : t.events.freeTickets);
  if (!e.children_allowed) out.push(t.events.kidsNo);
  return out;
}

/** A compact row for events and campaigns: date tile (or a campaign icon), title, when and where, optional cover. */
export function EventCard({ event, photo, going, t, lang }: { event: CommunityEvent; photo?: string; going?: number; t: Dict; lang: Lang }) {
  const badges = eventBadges(event, going, t, lang);
  const parts = event.kind === "event" && event.starts_at ? dateParts(event.starts_at, lang) : null;
  const off = event.status !== "visible";
  return (
    <Link href={`/events/${event.id}`} className={`card flex h-full items-center gap-3 p-3 transition hover:border-accent ${off ? "opacity-60" : ""}`}>
      {parts ? (
        <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-border bg-background">
          <span className="text-xl font-bold leading-none">{parts.day}</span>
          <span className="text-xs font-medium text-accent">{parts.month}</span>
        </span>
      ) : (
        <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-accent"><HandHeart className="h-6 w-6" strokeWidth={1.6} /></span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold" dir="auto">{event.title}</span>
        <span className="block truncate text-xs text-muted">{whenLabel(event, t, lang)}</span>
        {event.location && <span className="flex items-center gap-1 truncate text-xs text-muted" dir="auto"><MapPin aria-hidden className="h-3 w-3 shrink-0" /> {event.location}</span>}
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

function Cover({ event, photo }: { event: CommunityEvent; photo?: string }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" className="h-full w-full object-cover" />
  ) : (
    <PlainCover kind={event.kind === "campaign" ? "campaign" : "event"} />
  );
}

function OffBadge({ event, t }: { event: CommunityEvent; t: Dict }) {
  if (event.status === "visible") return null;
  return (
    <span className="absolute end-2 top-2 rounded-md bg-danger px-2 py-0.5 text-[11px] font-semibold text-white">
      {event.status === "hidden" ? t.events.hidden : t.events.cancelled}
    </span>
  );
}

/** A picture card for an event: cover with a date tile, title, time and place, and who's going. */
export function EventTile({ event, photo, going, t, lang }: { event: CommunityEvent; photo?: string; going?: number; t: Dict; lang: Lang }) {
  const parts = event.starts_at ? dateParts(event.starts_at, lang) : null;
  const price = event.ticket_price_egp ?? 0;
  return (
    <Link href={`/events/${event.id}`} className={`group card flex h-full flex-col overflow-hidden p-0 transition hover:border-accent ${event.status !== "visible" ? "opacity-60" : ""}`}>
      <div className={`relative overflow-hidden border-b border-border ${photo ? "aspect-[5/2] sm:aspect-[16/9]" : "h-20 sm:h-28"}`}>
        <Cover event={event} photo={photo} />
        {parts && (
          <span className="absolute start-2 top-2 flex size-14 flex-col items-center justify-center rounded-md bg-surface text-foreground">
            <span className="text-xl font-bold leading-none">{parts.day}</span>
            <span className="text-[11px] font-medium text-accent">{parts.month}</span>
          </span>
        )}
        <OffBadge event={event} t={t} />
        {event.requires_ticket && (
          <span className="absolute bottom-2 end-2 rounded-md bg-surface px-2 py-1 text-xs font-semibold text-foreground">
            {price > 0 ? t.events.ticketBadge(formatNumber(price, lang)) : t.events.freeTickets}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="line-clamp-2 font-semibold leading-snug" dir="auto">{event.title}</span>
        {parts && event.starts_at && (
          <span className="flex items-center gap-1 text-xs text-muted"><Clock aria-hidden className="h-3 w-3 shrink-0" /> {parts.weekday} · {formatTime(event.starts_at, lang)}</span>
        )}
        {event.location && <span className="flex items-center gap-1 truncate text-xs text-muted" dir="auto"><MapPin aria-hidden className="h-3 w-3 shrink-0" /> {event.location}</span>}
        <span className="mt-auto pt-1.5 text-xs font-medium text-accent">
          {[going ? t.events.goingCount(going) : "", event.children_allowed ? "" : t.events.kidsNo].filter(Boolean).join(" · ")}
        </span>
      </div>
    </Link>
  );
}

/** A picture card for a campaign: cover, title, how to help, how many neighbors are helping. */
export function CampaignTile({ event, photo, helpers, t, lang }: { event: CommunityEvent; photo?: string; helpers?: number; t: Dict; lang: Lang }) {
  return (
    <Link href={`/events/${event.id}`} className={`group card flex h-full flex-col overflow-hidden p-0 transition hover:border-accent ${event.status !== "visible" ? "opacity-60" : ""}`}>
      <div className={`relative overflow-hidden border-b border-border ${photo ? "aspect-[5/2] sm:aspect-[16/9]" : "h-20 sm:h-28"}`}>
        <Cover event={event} photo={photo} />
        <span className="absolute start-2 top-2 rounded-md bg-surface px-2 py-1 text-[11px] font-semibold text-foreground">
          {event.ends_at ? t.events.until(formatDate(event.ends_at, lang, true)) : t.events.ongoing}
        </span>
        <OffBadge event={event} t={t} />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="line-clamp-2 font-semibold leading-snug" dir="auto">{event.title}</span>
        {(event.how_to_help || event.description) && (
          <span className="line-clamp-2 text-xs text-muted" dir="auto">{event.how_to_help || event.description}</span>
        )}
        <span className="mt-auto pt-1.5 text-xs font-medium text-accent">{t.events.helpersCount(helpers ?? 0)}</span>
      </div>
    </Link>
  );
}

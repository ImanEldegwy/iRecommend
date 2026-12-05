import Link from "next/link";
import type { CommunityEvent } from "@/lib/data";
import { dateParts, formatDate, formatDateTime, formatNumber, type Dict, type Lang } from "@/lib/i18n";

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

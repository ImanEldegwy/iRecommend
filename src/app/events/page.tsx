import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getActiveEvents, getEventCounts, getPendingEvents, signPhotos } from "@/lib/data";
import { FEATURES } from "@/lib/features";
import { CampaignTile, EventTile } from "./event-card";

/** Now, read outside render so the page stays pure. */
function nowMs() {
  return Date.now();
}

export default async function EventsPage({ searchParams }: PageProps<"/events">) {
  const [{ supabase, isLeader, userId }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const tab = FEATURES.campaigns && sp.tab === "campaigns" ? "campaigns" : "events";
  const [{ events, campaigns }, waiting] = await Promise.all([
    getActiveEvents(supabase, isLeader),
    getPendingEvents(supabase, userId, isLeader),
  ]);
  const items = tab === "events" ? events : campaigns;
  const [photos, counts] = await Promise.all([
    signPhotos(supabase, items.flatMap((e) => (e.photo_path ? [e.photo_path] : [])), "event-photos"),
    getEventCounts(supabase, items.map((e) => e.id)),
  ]);
  const weekEnd = nowMs() + 7 * 24 * 3600 * 1000;
  const soon = tab === "events" ? items.filter((e) => e.starts_at && new Date(e.starts_at).getTime() < weekEnd) : [];
  const later = tab === "events" ? items.filter((e) => !soon.includes(e)) : items;
  const isCampaigns = tab === "campaigns";
  const tile = (e: (typeof items)[number]) => (
    <li key={e.id}>
      {e.kind === "event" ? (
        <EventTile event={e} photo={e.photo_path ? photos.get(e.photo_path) : undefined} going={counts.get(e.id)?.people} t={t} lang={lang} />
      ) : (
        <CampaignTile event={e} photo={e.photo_path ? photos.get(e.photo_path) : undefined} helpers={counts.get(e.id)?.households} t={t} lang={lang} />
      )}
    </li>
  );
  const grid = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

  const tabClass = (active: boolean) =>
    `flex-1 rounded-xl px-3 py-2 text-center text-sm font-bold transition ${active ? "bg-surface text-accent shadow-sm" : "text-muted"}`;

  return (
    <div className="space-y-4">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent to-accent/70 p-5 text-white shadow-sm dark:text-black sm:p-6">
        <span aria-hidden className="pointer-events-none absolute -end-4 -top-6 text-8xl opacity-20">{isCampaigns ? "🤝" : "🎪"}</span>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{FEATURES.campaigns ? t.events.title : t.events.titleOnly}</h1>
        <p className="mt-1 max-w-xl text-sm opacity-90">{FEATURES.campaigns ? t.events.intro : t.events.introOnly}</p>
        <Link
          href={`/events/new?kind=${isCampaigns ? "campaign" : "event"}`}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-extrabold text-gray-900 shadow-sm transition hover:brightness-95"
        >＋ {isCampaigns ? t.events.addCampaign : t.events.addEvent}</Link>
      </header>

      {isLeader && waiting.length > 0 && (
        <Link href="/admin#events" className="card flex items-center justify-between gap-2 border-amber-300 bg-amber-50 font-bold text-amber-900">
          <span>⏳ {t.events.leaderPending(waiting.length)}</span>
          <span aria-hidden>←</span>
        </Link>
      )}
      {!isLeader && waiting.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">⏳ {t.events.myPending}</h2>
          <ul className="space-y-1">
            {waiting.map((w) => (
              <li key={w.id}>
                <Link href={`/events/${w.id}`} className="card flex items-center justify-between gap-2 py-2.5">
                  <span className="truncate font-semibold" dir="auto">{w.title}</span>
                  <span className={`shrink-0 text-xs font-bold ${w.status === "rejected" ? "text-danger" : "text-amber-700"}`}>
                    {w.status === "rejected" ? t.events.rejected : t.events.pending}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {FEATURES.campaigns && <nav className="flex gap-1 rounded-2xl bg-border/50 p-1">
        <Link href="/events" className={tabClass(tab === "events")}>🎪 {t.events.tabEvents} ({events.length})</Link>
        <Link href="/events?tab=campaigns" className={tabClass(tab === "campaigns")}>🤝 {t.events.tabCampaigns} ({campaigns.length})</Link>
      </nav>}

      {items.length === 0 && (
        <div className="card space-y-3 py-8 text-center">
          <p className="text-4xl" aria-hidden>{isCampaigns ? "🌱" : "📅"}</p>
          <p className="text-muted">{isCampaigns ? t.events.noCampaigns : t.events.noEvents}</p>
          <Link href={`/events/new?kind=${isCampaigns ? "campaign" : "event"}`} className="btn">＋ {isCampaigns ? t.events.addCampaign : t.events.addEvent}</Link>
        </div>
      )}
      {soon.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-extrabold">⚡ {t.events.thisWeek}</h2>
          <ul className={grid}>{soon.map(tile)}</ul>
        </section>
      )}
      {later.length > 0 && (
        <section className="space-y-2">
          {soon.length > 0 && <h2 className="text-lg font-extrabold">🗓️ {t.events.later}</h2>}
          <ul className={grid}>{later.map(tile)}</ul>
        </section>
      )}
    </div>
  );
}

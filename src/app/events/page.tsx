import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getActiveEvents, getEventCounts, getPendingEvents, signPhotos } from "@/lib/data";
import { EventCard } from "./event-card";

export default async function EventsPage({ searchParams }: PageProps<"/events">) {
  const [{ supabase, isLeader, userId }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const tab = sp.tab === "campaigns" ? "campaigns" : "events";
  const [{ events, campaigns }, waiting] = await Promise.all([
    getActiveEvents(supabase, isLeader),
    getPendingEvents(supabase, userId, isLeader),
  ]);
  const items = tab === "events" ? events : campaigns;
  const [photos, counts] = await Promise.all([
    signPhotos(supabase, items.flatMap((e) => (e.photo_path ? [e.photo_path] : [])), "event-photos"),
    getEventCounts(supabase, items.filter((e) => e.kind === "event").map((e) => e.id)),
  ]);

  const tabClass = (active: boolean) =>
    `flex-1 rounded-xl px-3 py-2 text-center text-sm font-bold transition ${active ? "bg-surface text-accent shadow-sm" : "text-muted"}`;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{t.events.title}</h1>
          <p className="text-sm text-muted">{t.events.intro}</p>
        </div>
        <Link href={`/events/new?kind=${tab === "campaigns" ? "campaign" : "event"}`} className="btn shrink-0">＋ {t.events.addButton}</Link>
      </div>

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

      <nav className="flex gap-1 rounded-2xl bg-border/50 p-1">
        <Link href="/events" className={tabClass(tab === "events")}>🎪 {t.events.tabEvents} ({events.length})</Link>
        <Link href="/events?tab=campaigns" className={tabClass(tab === "campaigns")}>🤝 {t.events.tabCampaigns} ({campaigns.length})</Link>
      </nav>

      {items.length === 0 && <p className="card text-muted">{tab === "events" ? t.events.noEvents : t.events.noCampaigns}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((e) => (
          <li key={e.id}>
            <EventCard event={e} photo={e.photo_path ? photos.get(e.photo_path) : undefined} going={counts.get(e.id)?.people} t={t} lang={lang} />
          </li>
        ))}
      </ul>
    </div>
  );
}

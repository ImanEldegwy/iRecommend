import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { getActiveEvents, getTrades, LISTING_FIELDS, MIN_REVIEWERS_FOR_STARS, signPhotos, tradeName, type Listing, type WorkerStats } from "@/lib/data";
import { ListingCard } from "./market/listing-card";
import { EventCard } from "./events/event-card";
import { Stars } from "@/components/stars";

type QuestionRow = {
  id: string;
  title: string;
  last_activity_at: string;
  topic: { icon: string } | null;
  author: { full_name: string } | null;
  answers: { count: number }[];
};

/** The community's home: what's happening and the main things people come to do. */
export default async function HomePage() {
  const [{ supabase, community, isLeader, profile }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);

  const [{ data: details }, { data: questionData }, { data: workerData }, { data: listingData }, active, trades, pending] = await Promise.all([
    supabase.from("communities").select("name, city, description").eq("id", community.id).maybeSingle(),
    supabase
      .from("questions")
      .select("id, title, last_activity_at, topic:topics(icon), author:profiles(full_name), answers(count)")
      .eq("status", "visible")
      .eq("answers.status", "visible")
      .order("last_activity_at", { ascending: false })
      .limit(4)
      .returns<QuestionRow[]>(),
    supabase
      .from("worker_trade_stats")
      .select("*")
      .order("overall", { ascending: false, nullsFirst: false })
      .order("reviewer_count", { ascending: false })
      .order("worker_created_at", { ascending: false })
      .limit(4),
    supabase
      .from("listings")
      .select(LISTING_FIELDS)
      .in("status", ["available", "reserved"])
      .order("created_at", { ascending: false })
      .limit(8)
      .returns<Listing[]>(),
    getActiveEvents(supabase, false),
    getTrades(supabase),
    isLeader
      ? Promise.all([supabase.rpc("list_pending_owners"), supabase.rpc("list_pending_reviews")]).then(
          ([o, r]) => (o.data?.length ?? 0) + (r.data?.length ?? 0),
        )
      : Promise.resolve(0),
  ]);
  const questions = questionData ?? [];
  const workers = (workerData ?? []) as WorkerStats[];
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));
  const listings = listingData ?? [];
  const happening = [...active.events.filter((e) => e.status === "visible").slice(0, 3), ...active.campaigns.filter((e) => e.status === "visible").slice(0, 2)];
  const [listingPhotos, eventPhotos] = await Promise.all([
    signPhotos(supabase, listings.flatMap((l) => l.photo_paths.slice(0, 1)), "listing-photos"),
    signPhotos(supabase, happening.flatMap((e) => (e.photo_path ? [e.photo_path] : [])), "event-photos"),
  ]);

  const actions = [
    { href: "/ask/new", icon: "💬", label: t.home.short.ask, tint: "bg-sky-100 dark:bg-sky-950" },
    { href: "/market/new", icon: "🛍️", label: t.home.short.sell, tint: "bg-amber-100 dark:bg-amber-950" },
    { href: "/events/new", icon: "🎪", label: t.home.short.event, tint: "bg-rose-100 dark:bg-rose-950" },
    { href: "/workers", icon: "🛠️", label: t.home.short.find, tint: "bg-emerald-100 dark:bg-emerald-950" },
  ];
  const firstName = profile.full_name.split(" ")[0];

  return (
    <div className="space-y-8">
      {/* Welcome banner */}
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white shadow-sm sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -end-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-16 end-16 h-32 w-32 rounded-full bg-white/10" />
        <p className="text-sm font-semibold text-white/85">{t.home.hello(firstName)}</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl" dir="auto">{details?.name ?? community.name}</h1>
        {details?.city && <p className="mt-0.5 text-sm text-white/85" dir="auto">📍 {details.city}</p>}
        <p className="mt-3 line-clamp-3 max-w-xl whitespace-pre-line text-sm text-white/90" dir="auto">
          {details?.description || t.home.welcome}
        </p>
        {pending > 0 && (
          <Link href="/admin" className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-bold text-accent shadow-sm">
            🛡️ {t.home.waiting(pending)}
          </Link>
        )}
      </section>

      {/* Shortcuts */}
      <nav aria-label={t.home.actions} className="grid grid-cols-4 gap-2 sm:gap-4">
        {actions.map((a) => (
          <Link key={a.href} href={a.href} className="group flex flex-col items-center gap-1.5 text-center">
            <span aria-hidden className={`flex h-14 w-14 items-center justify-center rounded-2xl text-2xl transition group-hover:scale-105 sm:h-16 sm:w-16 ${a.tint}`}>
              {a.icon}
            </span>
            <span className="text-xs font-semibold sm:text-sm">{a.label}</span>
          </Link>
        ))}
      </nav>

      {/* Events and campaigns */}
      {happening.length > 0 && (
        <section className="space-y-3">
          <SectionHeader title={`🎪 ${t.home.happening}`} href="/events" more={t.home.seeAll} />
          <ul className="grid gap-2 sm:grid-cols-2">
            {happening.map((e) => (
              <li key={e.id}>
                <EventCard event={e} photo={e.photo_path ? eventPhotos.get(e.photo_path) : undefined} t={t} lang={lang} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Marketplace */}
      <section className="space-y-3">
        <SectionHeader title={`🛍️ ${t.home.latestListings}`} href="/market" more={t.home.seeAll} />
        {listings.length === 0 ? (
          <EmptyCard text={t.home.noListings} href="/market/new" action={t.home.sell} />
        ) : (
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
            {listings.map((l) => (
              <li key={l.id} className="w-40 shrink-0 snap-start sm:w-auto">
                <ListingCard listing={l} photo={listingPhotos.get(l.photo_paths[0] ?? "")} t={t} lang={lang} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 [&>*]:min-w-0">
        {/* Questions */}
        <section className="space-y-3">
          <SectionHeader title={`💬 ${t.home.latestQuestions}`} href="/ask" more={t.home.seeAll} />
          {questions.length === 0 ? (
            <EmptyCard text={t.home.noQuestions} href="/ask/new" action={t.home.ask} />
          ) : (
            <ul className="card divide-y divide-border p-0">
              {questions.map((q) => {
                const count = q.answers[0]?.count ?? 0;
                return (
                  <li key={q.id}>
                    <Link href={`/ask/${q.id}`} className="flex items-center gap-3 p-4 transition hover:bg-background">
                      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background text-lg">
                        {q.topic?.icon ?? "💬"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold" dir="auto">{q.title}</span>
                        <span className="block text-xs text-muted">
                          {q.author?.full_name.split(" ")[0]} · {formatDate(q.last_activity_at, lang, true)}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${count ? "bg-accent-soft text-accent" : "bg-background text-muted"}`}>
                        {count}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Workers */}
        <section className="space-y-3">
          <SectionHeader title={`🛠️ ${t.home.topWorkers}`} href="/workers" more={t.home.seeAll} />
          {workers.length === 0 ? (
            <EmptyCard text={t.home.noWorkers} href="/workers/new" action={t.home.add} />
          ) : (
            <ul className="card divide-y divide-border p-0">
              {workers.map((w) => {
                const tr = tradeById.get(w.trade_id);
                const rated = w.reviewer_count >= MIN_REVIEWERS_FOR_STARS && w.overall != null;
                return (
                  <li key={`${w.worker_id}-${w.trade_id}`}>
                    <Link href={`/workers/${w.worker_id}?trade=${w.trade_id}`} className="flex items-center gap-3 p-4 transition hover:bg-background">
                      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background text-lg">
                        {tr?.icon ?? "🛠️"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{w.worker_name}</span>
                        <span className="block text-xs text-muted">{tradeName(tr, lang)}</span>
                      </span>
                      {rated ? (
                        <span className="flex shrink-0 items-center gap-1 text-sm">
                          <Stars value={Number(w.overall)} />
                          <span className="font-bold">{Number(w.overall).toFixed(1)}</span>
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs text-muted">{t.worker.newWorker(w.review_count)}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function SectionHeader({ title, href, more }: { title: string; href: string; more: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <Link href={href} className="shrink-0 rounded-full px-3 py-1 text-sm font-semibold text-accent hover:bg-accent-soft">
        {more}
      </Link>
    </div>
  );
}

function EmptyCard({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 border-dashed">
      <p className="text-sm text-muted">{text}</p>
      <Link href={href} className="btn-ghost px-3 py-1.5 text-sm">＋ {action}</Link>
    </div>
  );
}

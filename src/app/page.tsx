import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { getTrades, LISTING_FIELDS, MIN_REVIEWERS_FOR_STARS, signPhotos, tradeName, type Listing, type WorkerStats } from "@/lib/data";
import { ListingCard } from "./market/listing-card";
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
  const [{ supabase, community, isLeader }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);

  const [{ data: details }, { data: questionData }, { data: workerData }, { data: listingData }, trades, pending] = await Promise.all([
    supabase.from("communities").select("name, city, description").eq("id", community.id).maybeSingle(),
    supabase
      .from("questions")
      .select("id, title, last_activity_at, topic:topics(icon), author:profiles(full_name), answers(count)")
      .eq("status", "visible")
      .eq("answers.status", "visible")
      .order("last_activity_at", { ascending: false })
      .limit(3)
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
      .limit(4)
      .returns<Listing[]>(),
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
  const listingPhotos = await signPhotos(supabase, listings.flatMap((l) => l.photo_paths.slice(0, 1)), "listing-photos");

  const actions = [
    { href: "/ask/new", icon: "💬", label: t.home.ask, hint: t.home.askHint },
    { href: "/market/new", icon: "🛍️", label: t.home.sell, hint: t.home.sellHint },
    { href: "/workers", icon: "🛠️", label: t.home.find, hint: t.home.findHint },
    { href: "/workers/new", icon: "➕", label: t.home.add, hint: t.home.addHint },
  ];

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h1 className="text-2xl font-extrabold" dir="auto">{details?.name ?? community.name}</h1>
        {details?.city && <p className="text-sm text-muted" dir="auto">📍 {details.city}</p>}
        {details?.description && <p className="whitespace-pre-line text-sm" dir="auto">{details.description}</p>}
      </section>

      {pending > 0 && (
        <Link href="/admin" className="card flex items-center justify-between border-accent bg-accent-soft font-semibold">
          <span>🛡️ {t.home.waiting(pending)}</span>
          <span aria-hidden>←</span>
        </Link>
      )}

      <section className="space-y-2">
        <h2 className="font-bold">{t.home.actions}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {actions.map((a) => (
            <Link key={a.href} href={a.href} className="card flex flex-col items-start gap-2 transition hover:border-accent">
              <span aria-hidden className="text-2xl">{a.icon}</span>
              <span>
                <span className="block font-bold">{a.label}</span>
                <span className="block text-xs text-muted">{a.hint}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">💬 {t.home.latestQuestions}</h2>
          <Link href="/ask" className="text-sm font-semibold text-accent">{t.home.seeAll}</Link>
        </div>
        {questions.length === 0 && <p className="card text-sm text-muted">{t.home.noQuestions}</p>}
        <ul className="space-y-2">
          {questions.map((q) => {
            const count = q.answers[0]?.count ?? 0;
            return (
              <li key={q.id}>
                <Link href={`/ask/${q.id}`} className="card block space-y-1 hover:border-accent">
                  <p className="font-bold" dir="auto">{q.title}</p>
                  <p className="text-xs text-muted">
                    {q.topic && `${q.topic.icon} `}{q.author?.full_name.split(" ")[0]} · {formatDate(q.last_activity_at, lang, true)} ·{" "}
                    <span className={count ? "font-semibold text-accent" : ""}>{t.ask.answers(count)}</span>
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">🛍️ {t.home.latestListings}</h2>
          <Link href="/market" className="text-sm font-semibold text-accent">{t.home.seeAll}</Link>
        </div>
        {listings.length === 0 && <p className="card text-sm text-muted">{t.home.noListings}</p>}
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {listings.map((l) => (
            <li key={l.id}>
              <ListingCard listing={l} photo={listingPhotos.get(l.photo_paths[0] ?? "")} t={t} lang={lang} />
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">🛠️ {t.home.topWorkers}</h2>
          <Link href="/workers" className="text-sm font-semibold text-accent">{t.home.seeAll}</Link>
        </div>
        {workers.length === 0 && <p className="card text-sm text-muted">{t.home.noWorkers}</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {workers.map((w) => {
            const tr = tradeById.get(w.trade_id);
            const rated = w.reviewer_count >= MIN_REVIEWERS_FOR_STARS && w.overall != null;
            return (
              <li key={`${w.worker_id}-${w.trade_id}`}>
                <Link href={`/workers/${w.worker_id}?trade=${w.trade_id}`} className="card block h-full hover:border-accent">
                  <p className="truncate font-bold">{w.worker_name}</p>
                  <p className="text-sm text-muted">{tr?.icon} {tradeName(tr, lang)}</p>
                  <div className="mt-1 flex items-center gap-2 text-sm">
                    {rated ? (
                      <>
                        <Stars value={Number(w.overall)} />
                        <span className="font-bold">{Number(w.overall).toFixed(1)}</span>
                      </>
                    ) : (
                      <span className="text-muted">{t.worker.newWorker(w.review_count)}</span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

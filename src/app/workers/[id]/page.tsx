import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { notFound, redirect } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate, formatNumber } from "@/lib/i18n";
import { CURRICULA, getTopByTrade, getTrades, GRADE_LEVELS, MIN_REVIEWERS_FOR_STARS, signPhotos, tradeName, TRUSTED_BADGE_REVIEWERS, type WorkerStats } from "@/lib/data";
import { headers } from "next/headers";
import { HelpfulButton, SaveButton } from "../toggles";
import { displayPhone, isMobile, whatsappLink } from "@/lib/validation";
import { RatingBar, Stars } from "@/components/stars";
import { PhotoGallery } from "@/components/photo-gallery";
import { ReportButton } from "@/components/report-button";
import { reportLabels } from "@/app/report-labels";

type ReviewRow = {
  id: string;
  trade_id: number;
  job_date: string;
  rating_overall: number;
  rating_quality: number | null;
  rating_price: number;
  rating_punctuality: number;
  rating_cleanliness: number;
  price_level: "budget" | "mid" | "premium" | null;
  description: string;
  would_hire_again: boolean;
  status: string;
  helpful_count: number;
  created_at: string;
  edited_at: string | null;
  author_id: string;
  author: { full_name: string } | null;
  member: { building: string; status: string; member_type: string | null } | null;
  photos: { path: string }[];
};

export default async function WorkerPage({ params, searchParams }: PageProps<"/workers/[id]">) {
  const [{ supabase, community, userId, isLeader }, { t, lang }, { id }, sp] = await Promise.all([requireVerified(), getDict(), params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const { data: worker } = await supabase
    .from("workers")
    .select("id, name, phone, created_at, created_by, merged_into, grade_levels, curricula, worker_trades(trade_id)")
    .eq("id", id)
    .maybeSingle();
  if (!worker) notFound();
  if (worker.merged_into) redirect(`/workers/${worker.merged_into}`);

  const [trades, { data: statsData }, { data: elsewhere }, topByTrade, { data: savedRow }, { data: prices }, hdrs, { data: groupNote }] = await Promise.all([
    getTrades(supabase),
    supabase.from("worker_trade_stats").select("*").eq("worker_id", id),
    // The same provider in other communities that share: a count, and stars once enough people rated them.
    supabase
      .rpc("provider_summary", { p_worker_id: id })
      .maybeSingle<{ community_count: number; reviewer_count: number | null; overall: number | null }>(),
    getTopByTrade(supabase),
    supabase.from("saved_workers").select("worker_id").eq("worker_id", id).maybeSingle(),
    supabase.rpc("trade_price_ranges"),
    headers(),
    // What neighbors said about them in a WhatsApp group, when the recommendation was imported from one.
    // Read on its own so a database without these columns yet only loses the note, not the page.
    supabase
      .from("workers")
      .select("group_note, group_source, creator:profiles!workers_created_by_fkey(full_name)")
      .eq("id", id)
      .maybeSingle<{ group_note: string | null; group_source: string | null; creator: { full_name: string | null } | null }>(),
  ]);
  const stats = (statsData ?? []) as WorkerStats[];
  const workerTradeIds = worker.worker_trades.map((wt: { trade_id: number }) => wt.trade_id);
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));

  // Selected trade: from the link, else the one with the most reviews.
  const requested = Number(Array.isArray(sp.trade) ? sp.trade[0] : sp.trade);
  const selected = workerTradeIds.includes(requested)
    ? requested
    : [...stats].sort((a, b) => b.review_count - a.review_count)[0]?.trade_id ?? workerTradeIds[0];
  const s = stats.find((x) => x.trade_id === selected);
  const rated = s && s.reviewer_count >= MIN_REVIEWERS_FOR_STARS && s.overall != null;

  const { data: reviewData } = await supabase
    .from("reviews")
    .select(
      "id, author_id, trade_id, job_date, rating_overall, rating_quality, rating_price, rating_punctuality, rating_cleanliness, price_level, description, would_hire_again, status, helpful_count, created_at, edited_at, author:profiles!reviews_author_id_fkey(full_name), member:memberships(building, status, member_type), photos:review_photos(path)",
    )
    .eq("worker_id", id)
    .eq("trade_id", selected)
    .eq("status", "visible")
    // Most helpful first, then the newest.
    .order("helpful_count", { ascending: false })
    .order("job_date", { ascending: false })
    .order("created_at", { ascending: false })
    .returns<ReviewRow[]>();
  const reviews = reviewData ?? [];
  const { data: myVotes } = reviews.length
    ? await supabase.from("review_votes").select("review_id").in("review_id", reviews.map((r) => r.id))
    : { data: [] };
  const voted = new Set((myVotes ?? []).map((v: { review_id: string }) => v.review_id));
  const priceRange = ((prices ?? []) as { trade_id: number; low: number; high: number }[]).find((p) => p.trade_id === selected);
  const selectedTrade = tradeById.get(selected);
  const isTop = topByTrade.get(selected) === id;
  const trusted = s && s.reviewer_count >= TRUSTED_BADGE_REVIEWERS;
  const link = `https://${hdrs.get("host")}/workers/${id}?trade=${selected}`;
  const shareText = t.worker.shareText(
    worker.name,
    tradeName(selectedTrade, lang),
    displayPhone(worker.phone),
    rated ? `★ ${Number(s.overall).toFixed(1)} (${t.worker.reviewers(s.reviewer_count)})` : "",
    link,
  );
  const photoUrls = await signPhotos(supabase, reviews.flatMap((r) => r.photos.map((p) => p.path)));
  const gallery = reviews.flatMap((r) => r.photos.map((p) => photoUrls.get(p.path)).filter(Boolean)) as string[];

  // A short quote for the summary: the newest review with something to say.
  const highlight = [...reviews]
    .filter((r) => r.description.trim().length >= 20)
    .sort((a, b) => b.job_date.localeCompare(a.job_date) || b.created_at.localeCompare(a.created_at))[0];
  const galleryLabels = {
    open: t.worker.openPhoto,
    close: t.worker.closePhoto,
    next: t.worker.nextPhoto,
    prev: t.worker.prevPhoto,
    photoOf: t.worker.photoOf,
  };

  const posted = sp.posted === "1";
  const shared = Math.min(Number(sp.shared) || 0, 20);
  const contactBase = "flex flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-xs font-bold transition";
  const contactBtn = `${contactBase} border-border bg-surface hover:bg-background`;

  return (
    <div className="space-y-4">
      {posted && (
        <p role="status" className="card border-accent bg-accent-soft font-semibold">
          ✓ {t.review.posted}
          {shared > 0 && <span className="block text-sm">🔁 {t.share.done(shared)}</span>}
        </p>
      )}
      <section className="card space-y-3">
        <div>
          <h1 className="text-2xl font-extrabold">{worker.name}</h1>
          <p className="text-sm text-muted">
            {workerTradeIds.map((tid: number) => `${tradeById.get(tid)?.icon ?? ""} ${tradeName(tradeById.get(tid), lang)}`).join(" · ")}
          </p>
          <p className="text-xs text-muted">
            {t.worker.addedOn(formatDate(worker.created_at, lang, true))}
            {(isLeader || worker.created_by === userId) && (
              <>
                {" · "}
                <Link href={`/workers/${id}/edit`} className="font-semibold text-accent underline">✎ {t.addWorker.edit}</Link>
              </>
            )}
          </p>
          {(isTop || trusted || s?.last_job_date) && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
              {isTop && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">🏆 {t.worker.topIn(tradeName(selectedTrade, lang))}</span>}
              {trusted && <span className="rounded-full bg-accent-soft px-2.5 py-1 text-accent">🛡️ {t.worker.trustedBy} {t.worker.reviewers(s.reviewer_count)}</span>}
              {s?.last_job_date && <span className="rounded-full bg-background px-2.5 py-1 text-muted">🕒 {t.worker.lastUsed(formatDate(s.last_job_date, lang))}</span>}
            </div>
          )}
          {(worker.grade_levels.length > 0 || worker.curricula.length > 0) && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
              {GRADE_LEVELS.filter((g) => worker.grade_levels.includes(g)).map((g) => (
                <span key={g} className="rounded-full bg-sky-100 px-2.5 py-1 text-sky-900 dark:bg-sky-950 dark:text-sky-100">🎓 {t.levels.grade[g]}</span>
              ))}
              {CURRICULA.filter((c) => worker.curricula.includes(c)).map((c) => (
                <span key={c} className="rounded-full bg-violet-100 px-2.5 py-1 text-violet-900 dark:bg-violet-950 dark:text-violet-100">🏫 {t.levels.system[c]}</span>
              ))}
            </div>
          )}
          {groupNote?.group_note && (
            <figure className="mt-3 rounded-2xl border border-border bg-background p-3">
              <figcaption className="text-xs font-bold text-muted">
                💬 {t.worker.groupSaid(groupNote.group_source ?? "")}
              </figcaption>
              <blockquote className="mt-1 whitespace-pre-line text-sm leading-relaxed">{groupNote.group_note}</blockquote>
              {groupNote.creator?.full_name && (
                <p className="mt-1 text-xs text-muted">{t.worker.groupNoteBy(groupNote.creator.full_name)}</p>
              )}
            </figure>
          )}
          {elsewhere && elsewhere.community_count > 0 && (
            <p className="mt-1 text-sm font-semibold text-muted">
              🤝{" "}
              {elsewhere.overall != null && elsewhere.reviewer_count != null
                ? t.worker.elsewhereStars(Number(elsewhere.overall).toFixed(1), elsewhere.reviewer_count)
                : t.worker.elsewhereCount(elsewhere.community_count)}
            </p>
          )}
        </div>
        <div className="grid grid-cols-4 gap-2">
          <a href={`tel:${worker.phone}`} className={`${contactBase} border-accent bg-accent text-white hover:opacity-90 dark:text-black`}>
            <span aria-hidden className="text-lg leading-none">📞</span>
            <span>{t.worker.call}</span>
          </a>
          {isMobile(worker.phone) ? (
            <a href={whatsappLink(worker.phone)} target="_blank" rel="noopener noreferrer" className={contactBtn}>
              <span aria-hidden className="text-lg leading-none">💬</span>
              <span>{t.worker.whatsapp}</span>
            </a>
          ) : (
            <span aria-hidden />
          )}
          <SaveButton workerId={id} initial={!!savedRow} labels={{ save: t.worker.saveShort, saved: t.worker.savedShort }} className={contactBtn} />
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className={contactBtn}>
            <span aria-hidden className="text-lg leading-none">↗</span>
            <span>{t.worker.share}</span>
          </a>
        </div>
      </section>

      {workerTradeIds.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {workerTradeIds.map((tid: number) => (
            <Link
              key={tid}
              href={`/workers/${id}?trade=${tid}`}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${tid === selected ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
            >
              {tradeById.get(tid)?.icon} {tradeName(tradeById.get(tid), lang)}
            </Link>
          ))}
        </div>
      )}

      <section className="card overflow-hidden p-0">
        <div className="relative bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white">
          <div className="relative flex items-center gap-4">
            {rated ? (
              <>
                <div className="text-center">
                  <div className="text-5xl font-extrabold leading-none">{Number(s.overall).toFixed(1)}</div>
                  <div className="mt-1 text-lg tracking-tight" aria-label={`${Number(s.overall).toFixed(1)} / 5`}>
                    <span className="text-amber-300">{"★".repeat(Math.round(Number(s.overall)))}</span>
                    <span className="text-white/30">{"★".repeat(5 - Math.round(Number(s.overall)))}</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-2xl font-extrabold">{t.worker.verdict(Number(s.overall))}</p>
                  <p className="text-sm opacity-90">{t.worker.reviewers(s.reviewer_count)} · {t.worker.reviews(s.review_count)}</p>
                </div>
              </>
            ) : (
              <div className="min-w-0 flex-1">
                <p className="text-2xl font-extrabold">{t.worker.newWorker(s?.review_count ?? 0)}</p>
                <p className="text-sm opacity-90">
                  {s && s.reviewer_count > 0 && `${t.worker.from} ${t.worker.reviewers(s.reviewer_count)} · `}
                  {t.worker.starsAfter}
                </p>
              </div>
            )}
            {rated && s.hire_again_pct != null && (
              <div className="shrink-0 text-center">
                <div
                  className="grid h-16 w-16 place-items-center rounded-full"
                  style={{ background: `conic-gradient(#fff ${s.hire_again_pct * 3.6}deg, rgb(255 255 255 / 0.25) 0)` }}
                >
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] text-sm font-extrabold">
                    {s.hire_again_pct}%
                  </div>
                </div>
                <p className="mt-1 max-w-20 text-[11px] leading-tight opacity-90">{t.worker.useAgain}</p>
              </div>
            )}
          </div>
        </div>
        <div className="space-y-3 p-4">
          {rated && (
            <div className="space-y-1.5">
              <RatingBar label={t.worker.quality} value={s.quality == null ? null : Number(s.quality)} />
              <RatingBar label={t.worker.priceFair} value={s.price == null ? null : Number(s.price)} />
              <RatingBar label={t.worker.punctuality} value={s.punctuality == null ? null : Number(s.punctuality)} />
              <RatingBar label={t.worker.cleanliness} value={s.cleanliness == null ? null : Number(s.cleanliness)} />
            </div>
          )}
          {(s?.price_level || priceRange || s?.typical_amount_egp != null) && (
            <div className="flex flex-wrap gap-2 text-sm">
              {s?.price_level && (
                <span className="rounded-full bg-background px-2.5 py-1">
                  💵 {t.worker.priceLevel(t.price[s.price_level])}
                </span>
              )}
              {priceRange && (
                <span className="rounded-full bg-background px-2.5 py-1">
                  💰 {t.worker.priceRange(tradeName(selectedTrade, lang), formatNumber(priceRange.low, lang), formatNumber(priceRange.high, lang))}
                </span>
              )}
              {s?.typical_amount_egp != null && (
                <span className="rounded-full bg-background px-2.5 py-1">🧾 {t.worker.typicalAmount(formatNumber(Number(s.typical_amount_egp), lang))}</span>
              )}
            </div>
          )}
          {highlight && (
            <figure className="relative rounded-2xl bg-background p-4 ps-10">
              <span aria-hidden className="absolute start-3 top-1 font-serif text-5xl leading-none text-accent opacity-60">“</span>
              <figcaption className="mb-1 text-xs font-bold uppercase tracking-wide text-accent">{t.worker.neighborsSay}</figcaption>
              <blockquote className="text-[15px] font-semibold leading-relaxed" dir="auto">
                {highlight.description.length > 180 ? `${highlight.description.slice(0, 180).trimEnd()}…` : highlight.description}
              </blockquote>
              <p className="mt-1 text-xs text-muted">
                — {highlight.author?.full_name.split(" ")[0]} · {formatDate(highlight.job_date, lang)} ·{" "}
                {highlight.would_hire_again ? `👍 ${t.worker.wouldHireAgain}` : `👎 ${t.worker.wouldNotHireAgain}`}
              </p>
            </figure>
          )}
          <Link href={`/workers/${id}/review?trade=${selected}`} className="btn w-full">✍️ {t.worker.writeReview}</Link>
        </div>
      </section>


      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">{t.worker.reviewsTitle}</h2>
          {/* All photos of this trade, one small button: opens the full-screen viewer. */}
          {gallery.length > 0 && (
            <PhotoGallery urls={gallery} labels={galleryLabels} variant="chip" text={`📸 ${t.worker.photos} (${gallery.length})`} />
          )}
        </div>
        {reviews.length === 0 && <p className="card text-muted">{t.worker.noReviews}</p>}
        {reviews.map((r) => {
          const first = r.author?.full_name.split(" ")[0] ?? "";
          const urls = r.photos.map((p) => photoUrls.get(p.path)).filter(Boolean) as string[];
          return (
            <article key={r.id} className="card space-y-3">
              <header className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] font-extrabold text-white"
                >
                  {first.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">
                    {first} <span className="text-accent">✓</span>
                  </p>
                  <p className="truncate text-xs text-muted">
                    {r.member?.status === "former" ? t.worker.formerOwner : t.worker.verifiedOwner(placeLabel(t, community.kind, r.member))}
                    {" · "}
                    {formatDate(r.job_date, lang)}
                    {r.edited_at && ` · ${t.worker.edited}`}
                  </p>
                </div>
              </header>
              <div className="flex flex-wrap items-center gap-2">
                <Stars value={r.rating_overall} size="text-lg" />
                {r.price_level && (
                  <span className="rounded-full bg-background px-2 py-0.5 text-xs font-semibold">💵 {t.worker.priceLevel(t.price[r.price_level])}</span>
                )}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    r.would_hire_again ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                  }`}
                >
                  {r.would_hire_again ? `👍 ${t.worker.wouldHireAgain}` : `👎 ${t.worker.wouldNotHireAgain}`}
                </span>
              </div>
              <p className="whitespace-pre-line border-s-4 border-accent-soft ps-3 leading-relaxed" dir="auto">{r.description}</p>
              <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {/* Photos are already in the strip at the top; here just a small button to view this review's. */}
                {urls.length > 0 && <PhotoGallery urls={urls} labels={galleryLabels} variant="chip" />}
                {r.author_id === userId ? (
                  r.helpful_count > 0 && <span className="text-xs font-semibold text-muted">👍 {t.worker.foundHelpful(r.helpful_count)}</span>
                ) : (
                  <HelpfulButton reviewId={r.id} workerId={id} count={r.helpful_count} voted={voted.has(r.id)} label={t.worker.helpful} />
                )}
                {r.author_id !== userId && <ReportButton kind="review" id={r.id} path={`/workers/${id}`} t={reportLabels(t)} className="ms-auto" />}
              </footer>
            </article>
          );
        })}
      </section>
    </div>
  );
}

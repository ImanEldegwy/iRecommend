import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { notFound, redirect } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate, formatNumber } from "@/lib/i18n";
import { getTopByTrade, getTrades, MIN_REVIEWERS_FOR_STARS, signPhotos, tradeName, TRUSTED_BADGE_REVIEWERS, type WorkerStats } from "@/lib/data";
import { headers } from "next/headers";
import { HelpfulButton, SaveButton } from "../toggles";
import { displayPhone, isMobile, whatsappLink } from "@/lib/validation";
import { RatingBar, Stars } from "@/components/stars";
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
  price_level: "budget" | "mid" | "premium";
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
    .select("id, name, phone, created_at, created_by, merged_into, worker_trades(trade_id)")
    .eq("id", id)
    .maybeSingle();
  if (!worker) notFound();
  if (worker.merged_into) redirect(`/workers/${worker.merged_into}`);

  const [trades, { data: statsData }, { data: elsewhere }, topByTrade, { data: savedRow }, { data: prices }, hdrs] = await Promise.all([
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

  const posted = sp.posted === "1";

  return (
    <div className="space-y-4">
      {posted && (
        <p role="status" className="card border-accent bg-accent-soft font-semibold">
          ✓ {t.review.posted}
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
          {elsewhere && elsewhere.community_count > 0 && (
            <p className="mt-1 text-sm font-semibold text-muted">
              🤝{" "}
              {elsewhere.overall != null && elsewhere.reviewer_count != null
                ? t.worker.elsewhereStars(Number(elsewhere.overall).toFixed(1), elsewhere.reviewer_count)
                : t.worker.elsewhereCount(elsewhere.community_count)}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <a href={`tel:${worker.phone}`} className="btn flex-1" dir="ltr">📞 {displayPhone(worker.phone)}</a>
          {isMobile(worker.phone) && (
            <a href={whatsappLink(worker.phone)} target="_blank" rel="noopener noreferrer" className="btn-ghost">💬 {t.worker.whatsapp}</a>
          )}
        </div>
        <div className="flex gap-2">
          <SaveButton workerId={id} initial={!!savedRow} labels={{ save: t.worker.save, saved: t.worker.saved }} />
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="btn-ghost text-sm">
            ↗ {t.worker.share}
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

      <section className="card space-y-3">
        {rated ? (
          <>
            <div className="flex items-center gap-3">
              <span className="text-4xl font-extrabold">{Number(s.overall).toFixed(1)}</span>
              <div>
                <Stars value={Number(s.overall)} size="text-xl" />
                <p className="text-sm text-muted">{t.worker.reviewers(s.reviewer_count)} · {t.worker.reviews(s.review_count)}</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <RatingBar label={t.worker.quality} value={s.quality == null ? null : Number(s.quality)} />
              <RatingBar label={t.worker.priceFair} value={s.price == null ? null : Number(s.price)} />
              <RatingBar label={t.worker.punctuality} value={s.punctuality == null ? null : Number(s.punctuality)} />
              <RatingBar label={t.worker.cleanliness} value={s.cleanliness == null ? null : Number(s.cleanliness)} />
            </div>
          </>
        ) : (
          <p className="text-muted">
            {t.worker.newWorker(s?.review_count ?? 0)}
            {s && s.reviewer_count > 0 && ` ${t.worker.from} ${t.worker.reviewers(s.reviewer_count)}`} · {t.worker.starsAfter}
          </p>
        )}
        <div className="flex flex-wrap gap-2 text-sm">
          {s?.price_level && <span className="rounded-full bg-accent-soft px-2.5 py-1 font-bold">{t.price[s.price_level]}</span>}
          {priceRange && (
            <span className="rounded-full bg-background px-2.5 py-1">
              💰 {t.worker.priceRange(tradeName(selectedTrade, lang), formatNumber(priceRange.low, lang), formatNumber(priceRange.high, lang))}
            </span>
          )}
          {s?.typical_amount_egp != null && (
            <span className="rounded-full bg-background px-2.5 py-1">{t.worker.typicalAmount(formatNumber(Number(s.typical_amount_egp), lang))}</span>
          )}
          {s?.hire_again_pct != null && s.reviewer_count > 0 && (
            <span className="rounded-full bg-background px-2.5 py-1">{t.worker.hireAgain(s.hire_again_pct)}</span>
          )}
        </div>
        <Link href={`/workers/${id}/review?trade=${selected}`} className="btn w-full">✍️ {t.worker.writeReview}</Link>
      </section>

      {gallery.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">{t.worker.photos}</h2>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {gallery.map((url) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                {/* Signed, private URLs: next/image can't cache these, so a plain img is used. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-28 w-28 rounded-xl object-cover" loading="lazy" />
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-bold">{t.worker.reviewsTitle}</h2>
        {reviews.length === 0 && <p className="card text-muted">{t.worker.noReviews}</p>}
        {reviews.map((r) => (
          <article key={r.id} className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Stars value={r.rating_overall} />
                <span className="rounded-full bg-background px-2 py-0.5 text-xs font-bold">{t.price[r.price_level]}</span>
              </div>
              <span className="text-xs text-muted">
                {t.worker.jobDate}: {formatDate(r.job_date, lang)}
                {r.edited_at && ` · ${t.worker.edited}`}
              </span>
            </div>
            <p className="whitespace-pre-line" dir="auto">{r.description}</p>
            {r.photos.length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {r.photos.map((p) => {
                  const url = photoUrls.get(p.path);
                  return url ? (
                    <a key={p.path} href={url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-20 w-20 rounded-lg object-cover" loading="lazy" />
                    </a>
                  ) : null;
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span className="font-semibold text-accent">
                ✓ {r.author?.full_name.split(" ")[0]} ·{" "}
                {r.member?.status === "former" ? t.worker.formerOwner : t.worker.verifiedOwner(placeLabel(t, community.kind, r.member))}
              </span>
              <span>{r.would_hire_again ? `👍 ${t.worker.wouldHireAgain}` : `👎 ${t.worker.wouldNotHireAgain}`}</span>
            </div>
            <HelpfulButton
              reviewId={r.id} workerId={id} count={r.helpful_count} voted={voted.has(r.id)}
              label={t.worker.helpful} disabled={r.author_id === userId}
            />
            {r.author_id !== userId && <ReportButton kind="review" id={r.id} path={`/workers/${id}`} t={reportLabels(t)} />}
          </article>
        ))}
      </section>
    </div>
  );
}

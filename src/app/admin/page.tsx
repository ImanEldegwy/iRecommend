import { requireAdmin } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { displayPhone, whatsappLink } from "@/lib/validation";
import Link from "next/link";
import { getTrades, signPhotos, tradeName } from "@/lib/data";
import { formatNumber } from "@/lib/i18n";
import { RatingBar, Stars } from "@/components/stars";
import { headers } from "next/headers";
import { decideOwner, decideReview, newInviteLink, updateCommunity } from "./actions";

type PendingReview = {
  id: string;
  worker_id: string;
  worker_name: string;
  worker_phone: string;
  trade_id: number;
  author_name: string;
  author_building: string;
  job_date: string;
  rating_overall: number;
  rating_quality: number | null;
  rating_price: number | null;
  rating_punctuality: number | null;
  rating_cleanliness: number | null;
  price_level: "budget" | "mid" | "premium";
  amount_egp: number | null;
  description: string;
  would_hire_again: boolean;
  created_at: string;
  edited_at: string | null;
  photo_paths: string[];
  author_review_count: number;
};

type Pending = {
  id: string;
  full_name: string;
  phone: string;
  building: string;
  unit_number: string;
  email: string;
  proof_path: string | null;
  requested_at: string | null;
  unit_verified_count: number;
};

export default async function AdminPage() {
  const [{ supabase, community }, { t, lang }, h] = await Promise.all([requireAdmin(), getDict(), headers()]);
  const [{ data }, { data: reviewData }, trades, { data: code }, { data: details }] = await Promise.all([
    supabase.rpc("list_pending_owners"),
    supabase.rpc("list_pending_reviews"),
    getTrades(supabase),
    supabase.rpc("my_invite_code"),
    supabase.from("communities").select("name, city, description").eq("id", community.id).maybeSingle(),
  ]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const inviteLink = `${proto}://${host}/join/${code ?? ""}`;
  const pending = (data ?? []) as Pending[];
  const reviews = (reviewData ?? []) as PendingReview[];
  const photoUrls = await signPhotos(supabase, reviews.flatMap((r) => r.photo_paths));
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));

  const proofPaths = pending.map((p) => p.proof_path).filter(Boolean) as string[];
  const { data: signed } = proofPaths.length
    ? await supabase.storage.from("proofs").createSignedUrls(proofPaths, 600)
    : { data: [] };
  const proofUrl = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2 className="text-lg font-extrabold">🔗 {t.admin.inviteTitle}</h2>
        <p className="text-sm text-muted">{t.admin.inviteIntro}</p>
        <input className="field" readOnly value={inviteLink} dir="ltr" aria-label={t.admin.inviteTitle} />
        <a
          className="btn w-full"
          target="_blank"
          rel="noopener noreferrer"
          href={`https://wa.me/?text=${encodeURIComponent(t.admin.inviteMessage(community.name, inviteLink))}`}
        >
          {t.admin.shareWhatsapp}
        </a>
        <form action={newInviteLink}>
          <button className="text-sm text-muted underline">{t.admin.newLink}</button>
        </form>
      </section>

      <details className="card">
        <summary className="cursor-pointer font-bold">✎ {t.admin.detailsTitle}</summary>
        <form action={updateCommunity} className="mt-3 space-y-3">
          <div>
            <label className="label" htmlFor="c_name">{t.communities.name}</label>
            <input className="field" id="c_name" name="name" required minLength={2} maxLength={80} defaultValue={details?.name ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="c_city">{t.communities.city}</label>
            <input className="field" id="c_city" name="city" maxLength={80} defaultValue={details?.city ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="c_description">{t.communities.description}</label>
            <textarea className="field" id="c_description" name="description" rows={3} maxLength={1000} defaultValue={details?.description ?? ""} />
          </div>
          <button className="btn">{t.admin.save}</button>
        </form>
      </details>

      <h1 className="pt-2 text-2xl font-extrabold">{t.admin.reviewsTitle}</h1>
      {reviews.length === 0 && <p className="card text-muted">{t.admin.noReviews}</p>}
      {reviews.map((r) => (
        <article key={r.id} className="card space-y-3">
          <div className="space-y-1">
            <p className="text-sm text-muted">{t.admin.forWorker}</p>
            <Link href={`/workers/${r.worker_id}`} className="text-lg font-bold underline">{r.worker_name}</Link>
            <p className="text-sm text-muted">
              {tradeById.get(r.trade_id)?.icon} {tradeName(tradeById.get(r.trade_id), lang)} · {formatDate(r.job_date, lang)}
            </p>
            <p className="text-sm font-semibold">{t.admin.reviewBy(r.author_name, r.author_building)}</p>
            {r.author_review_count > 1 && <p className="text-xs text-muted">{t.admin.earlierReviews(r.author_review_count)}</p>}
            {r.edited_at && <p className="text-xs font-semibold text-danger">✎ {t.admin.edited}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Stars value={r.rating_overall} size="text-xl" />
            <span className="text-sm text-muted">{t.price[r.price_level]}</span>
          </div>
          <div className="space-y-1">
            <RatingBar label={t.worker.quality} value={r.rating_quality} />
            <RatingBar label={t.worker.priceFair} value={r.rating_price} />
            <RatingBar label={t.worker.punctuality} value={r.rating_punctuality} />
            <RatingBar label={t.worker.cleanliness} value={r.rating_cleanliness} />
          </div>
          <p className="whitespace-pre-line" dir="auto">{r.description}</p>
          {r.photo_paths.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {r.photo_paths.map((path) => {
                const url = photoUrls.get(path);
                return url ? (
                  <a key={path} href={url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="h-24 w-24 rounded-lg object-cover" loading="lazy" />
                  </a>
                ) : null;
              })}
            </div>
          )}
          <p className="text-sm">{r.would_hire_again ? `👍 ${t.worker.wouldHireAgain}` : `👎 ${t.worker.wouldNotHireAgain}`}</p>
          {r.amount_egp != null && <p className="text-xs text-muted">{t.admin.amountPaid(formatNumber(r.amount_egp, lang))}</p>}
          <p className="text-xs text-muted">{t.admin.requested(formatDate(r.edited_at ?? r.created_at, lang, true))}</p>
          <form action={decideReview} className="space-y-2">
            <input type="hidden" name="review_id" value={r.id} />
            <input className="field" name="note" maxLength={500} placeholder={t.admin.rejectNotePlaceholder} />
            <div className="grid grid-cols-2 gap-2">
              <button name="decision" value="approve" className="btn">✓ {t.admin.publish}</button>
              <button name="decision" value="reject" className="btn-ghost text-danger">✕ {t.admin.reject}</button>
            </div>
          </form>
        </article>
      ))}

      <h2 className="pt-4 text-2xl font-extrabold">{t.admin.approvalsTitle}</h2>
      {pending.length === 0 && <p className="card text-muted">{t.admin.none}</p>}
      {pending.map((p) => (
        <article key={p.id} className="card space-y-3">
          <div>
            <p className="text-lg font-bold">{p.full_name}</p>
            <p className="text-sm">{t.admin.unit(p.building, p.unit_number)}</p>
            {p.unit_verified_count > 0 && (
              <p className="text-sm font-semibold text-danger">
                ⚠️ {p.unit_verified_count} {lang === "ar" ? "حساب موثق بالفعل لهذه الوحدة" : "verified account(s) already on this unit"}
              </p>
            )}
            <p className="text-sm text-muted">{p.email}</p>
            <p className="text-sm text-muted" dir="ltr">
              <a href={whatsappLink(p.phone)} target="_blank" rel="noopener noreferrer" className="underline">{displayPhone(p.phone)}</a>
            </p>
            {p.requested_at && <p className="text-xs text-muted">{t.admin.requested(formatDate(p.requested_at, lang, true))}</p>}
          </div>
          {p.proof_path && proofUrl.get(p.proof_path) ? (
            <a href={proofUrl.get(p.proof_path)!} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full">📄 {t.admin.viewProof}</a>
          ) : (
            <p className="text-sm text-muted">{t.admin.noProof}</p>
          )}
          <form action={decideOwner} className="space-y-2">
            <input type="hidden" name="profile_id" value={p.id} />
            <input className="field" name="note" placeholder={t.admin.notePlaceholder} />
            <div className="grid grid-cols-2 gap-2">
              <button name="decision" value="approve" className="btn">✓ {t.admin.approve}</button>
              <button name="decision" value="reject" className="btn-ghost text-danger">✕ {t.admin.reject}</button>
            </div>
          </form>
        </article>
      ))}
    </div>
  );
}

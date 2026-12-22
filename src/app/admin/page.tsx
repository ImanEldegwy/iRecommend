import { requireAdmin, THEMES, type Theme } from "@/lib/auth";
import { COMMUNITY_KINDS, placeLabel } from "@/lib/places";
import { getDict, formatDate } from "@/lib/i18n";
import { displayPhone, whatsappLink } from "@/lib/validation";
import Link from "next/link";
import { FEATURES } from "@/lib/features";
import { getPendingEvents, getTrades, signPhotos, tradeName } from "@/lib/data";
import { decideEvent } from "@/app/events/actions";
import { whenLabel } from "@/app/events/event-card";
import { formatNumber } from "@/lib/i18n";
import { RatingBar, Stars } from "@/components/stars";
import { headers } from "next/headers";
import { changeMember, decideOwner, decideReview, newInviteLink, resolveReport, updateCommunity } from "./actions";
import { PendingPicker } from "./pending-picker";

/** Preview colors for each theme: hero, accent, soft accent, background. */
const THEME_SWATCHES: Record<Theme, string[]> = {
  classic: ["#0f766e", "#10b981", "#ccfbf1", "#f7f5f2"],
  crimson: ["#2c2a26", "#d31148", "#fbe3ea", "#fafafa"],
  sage: ["#565a5c", "#629976", "#e99002", "#f4f6f5"],
};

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
  price_level: "budget" | "mid" | "premium" | null;
  amount_egp: number | null;
  description: string;
  would_hire_again: boolean;
  created_at: string;
  edited_at: string | null;
  photo_paths: string[];
  author_review_count: number;
};

type Reported = {
  kind: "question" | "answer" | "listing" | "event" | "review";
  target_id: string;
  title: string | null;
  author_name: string | null;
  reports: number;
  reasons: string[];
  hidden: boolean;
  last_reported_at: string;
  link_id: string;
};

const REPORT_PATH: Record<Reported["kind"], string> = {
  question: "/ask/",
  answer: "/ask/",
  listing: "/market/",
  event: "/events/",
  review: "/workers/",
};

/**
 * Ownership proofs are kept 30 days after a leader decides (privacy policy). Whenever a leader opens
 * this page, older ones of their community are deleted from storage and forgotten.
 */
async function clearExpiredProofs(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) {
  const { data } = await supabase.rpc("expired_proofs");
  const paths = ((data ?? []) as { proof_path: string }[]).map((p) => p.proof_path);
  if (paths.length === 0) return;
  await supabase.storage.from("proofs").remove(paths);
  await supabase.rpc("forget_proofs", { p_paths: paths });
}

type Member = {
  user_id: string;
  full_name: string;
  building: string;
  unit_number: string | null;
  member_type: string | null;
  role: "member" | "leader";
  status: "verified" | "suspended";
  joined_at: string;
  is_founder: boolean;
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
  member_type: string | null;
  child_name: string | null;
};

export default async function AdminPage() {
  const [{ supabase, community, userId }, { t, lang }, h] = await Promise.all([requireAdmin(), getDict(), headers()]);
  await clearExpiredProofs(supabase);
  const [{ data }, { data: reviewData }, trades, { data: code }, { data: details }, { data: memberData }, { data: reportData }, pendingEvents] = await Promise.all([
    supabase.rpc("list_pending_owners"),
    supabase.rpc("list_pending_reviews"),
    getTrades(supabase),
    supabase.rpc("my_invite_code"),
    supabase.from("communities").select("name, city, description, theme, kind, share_ratings").eq("id", community.id).maybeSingle(),
    supabase.rpc("list_members"),
    supabase.rpc("list_reports"),
    getPendingEvents(supabase, userId, true),
  ]);
  const reported = (reportData ?? []) as Reported[];
  const members = (memberData ?? []) as Member[];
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
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="share_ratings" value="1" defaultChecked={details?.share_ratings ?? true} className="mt-1 size-4 shrink-0 accent-accent" />
            <span>
              <span className="font-semibold">{t.admin.shareTitle}</span>
              <span className="block text-muted">{t.admin.shareHint}</span>
            </span>
          </label>
          <fieldset>
            <legend className="label">{t.kinds.title}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {COMMUNITY_KINDS.map((k) => (
                <label
                  key={k}
                  className="flex cursor-pointer items-start gap-2 rounded-xl border border-border p-3 has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-accent/30"
                >
                  <input type="radio" name="kind" value={k} defaultChecked={(details?.kind ?? "compound") === k} className="mt-1" />
                  <span>
                    <span className="block text-sm font-bold">{t.kinds[k].icon} {t.kinds[k].name}</span>
                    <span className="block text-xs text-muted">{t.kinds[k].hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">{t.admin.themeTitle}</legend>
            <p className="hint mb-2 mt-0">{t.admin.themeHint}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {THEMES.map((theme) => (
                <label
                  key={theme}
                  className="flex cursor-pointer flex-col gap-2 rounded-xl border border-border p-3 has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-accent/30"
                >
                  <span aria-hidden className="flex h-8 overflow-hidden rounded-lg">
                    {THEME_SWATCHES[theme].map((c) => (
                      <span key={c} className="flex-1" style={{ background: c }} />
                    ))}
                  </span>
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <input type="radio" name="theme" value={theme} defaultChecked={(details?.theme ?? "classic") === theme} />
                    {t.admin.themes[theme].name}
                  </span>
                  <span className="text-xs text-muted">{t.admin.themes[theme].note}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn">{t.admin.save}</button>
        </form>
      </details>

      <h1 className="pt-2 text-2xl font-extrabold">⚑ {t.privacy.reportsTitle}</h1>
      {reported.length === 0 && <p className="card text-muted">{t.privacy.noReports}</p>}
      {reported.map((r) => (
        <article key={`${r.kind}-${r.target_id}`} className="card space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted">{t.privacy.kinds[r.kind]} · {r.author_name}</p>
              <p className="font-bold" dir="auto">{r.title}</p>
            </div>
            <span className="shrink-0 rounded-full bg-danger/10 px-2 py-0.5 text-xs font-bold text-danger">{t.privacy.reportCount(r.reports)}</span>
          </div>
          {r.hidden && <p className="text-xs font-semibold text-danger">{t.privacy.hiddenNow}</p>}
          {r.reasons.length > 0 && (
            <ul className="list-disc space-y-0.5 ps-5 text-sm text-muted">
              {r.reasons.slice(0, 5).map((reason, i) => <li key={i} dir="auto">{reason}</li>)}
            </ul>
          )}
          <form action={resolveReport} className="grid grid-cols-3 gap-2">
            <input type="hidden" name="kind" value={r.kind} />
            <input type="hidden" name="id" value={r.target_id} />
            <Link href={`${REPORT_PATH[r.kind]}${r.link_id}`} className="btn-ghost text-center">{t.privacy.view}</Link>
            <button name="decision" value="keep" className="btn-ghost">{t.privacy.keep}</button>
            <button name="decision" value="hide" className="btn-ghost text-danger">{t.privacy.hideIt}</button>
          </form>
        </article>
      ))}

      {FEATURES.events && <>
      <h2 id="events" className="pt-4 text-2xl font-extrabold">🎪 {t.admin.eventsTitle}</h2>
      {pendingEvents.length === 0 && <p className="card text-muted">{t.admin.noEvents}</p>}
      {pendingEvents.map((ev) => (
        <article key={ev.id} className="card space-y-3">
          <div className="space-y-1">
            <span className="rounded-full bg-background px-2 py-0.5 text-xs font-bold">{ev.kind === "event" ? t.events.badgeEvent : t.events.badgeCampaign}</span>
            <p className="text-lg font-bold" dir="auto">{ev.title}</p>
            <p className="text-sm font-semibold">🗓️ {whenLabel(ev, t, lang)}</p>
            {ev.location && <p className="text-sm" dir="auto">📍 {ev.location}</p>}
            <p className="text-sm text-muted">{ev.author?.full_name}</p>
            {ev.description && <p className="line-clamp-4 whitespace-pre-line text-sm" dir="auto">{ev.description}</p>}
            <Link href={`/events/${ev.id}`} className="text-sm font-semibold text-accent underline">{t.admin.view}</Link>
          </div>
          <form action={decideEvent} className="space-y-2">
            <input type="hidden" name="event_id" value={ev.id} />
            <input className="field" name="note" maxLength={500} placeholder={t.admin.rejectNotePlaceholder} />
            <div className="grid grid-cols-2 gap-2">
              <button name="decision" value="approve" className="btn">✓ {t.admin.publish}</button>
              <button name="decision" value="reject" className="btn-ghost text-danger">✕ {t.admin.reject}</button>
            </div>
          </form>
        </article>
      ))}
      </>}

      <h1 className="pt-4 text-2xl font-extrabold">{t.admin.reviewsTitle}</h1>
      {reviews.length === 0 && <p className="card text-muted">{t.admin.noReviews}</p>}
      {reviews.length > 0 && (
        <details className="card border-accent/40 bg-accent-soft/40 text-sm" open>
          <summary className="cursor-pointer font-bold">🧭 {t.admin.guideTitle}</summary>
          <ul className="mt-2 list-disc space-y-1 ps-5">{t.admin.guide.map((g) => <li key={g}>{g}</li>)}</ul>
        </details>
      )}
      {reviews.map((r) => (
        <article key={r.id} className="card space-y-3">
          <div className="space-y-1">
            <p className="text-sm text-muted">{t.admin.forWorker}</p>
            <Link href={`/workers/${r.worker_id}`} className="text-lg font-bold underline">{r.worker_name}</Link>
            <p className="text-sm text-muted">
              {tradeById.get(r.trade_id)?.icon} {tradeName(tradeById.get(r.trade_id), lang)} · {formatDate(r.job_date, lang)}
            </p>
            <p className="text-sm font-semibold">{t.admin.reviewBy(r.author_name, placeLabel(t, community.kind, { building: r.author_building }))}</p>
            {r.author_review_count > 1 && <p className="text-xs text-muted">{t.admin.earlierReviews(r.author_review_count)}</p>}
            {r.edited_at && <p className="text-xs font-semibold text-danger">✎ {t.admin.edited}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Stars value={r.rating_overall} size="text-xl" />
            {r.price_level && <span className="text-sm text-muted">{t.price[r.price_level]}</span>}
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
            <select className="field" name="reason" defaultValue="" aria-label={t.admin.rejectReason}>
              <option value="">{t.admin.rejectReason}…</option>
              {Object.entries(t.admin.rejectReasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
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
      <PendingPicker
        total={pending.length}
        t={{ selectAll: t.admin.selectAll, clear: t.admin.clearAll, approve: t.admin.approveSelected, failed: t.errors.generic }}
      >
        {pending.map((p) => (
          <article key={p.id} className="card space-y-3">
            <div>
              <label className="flex cursor-pointer items-center justify-between gap-3 text-lg font-bold">
                {p.full_name}
                {pending.length > 1 && <input type="checkbox" name="pick" value={p.id} className="size-6 shrink-0 accent-accent" />}
              </label>
              <p className="text-sm">{placeLabel(t, community.kind, p, true)}</p>
              {community.kind === "compound" && p.unit_verified_count > 0 && (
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
      </PendingPicker>

      <h2 className="pt-4 text-2xl font-extrabold">👥 {t.privacy.membersTitle}</h2>
      <p className="text-sm text-muted">{t.privacy.membersIntro}</p>
      {members.length === 0 && <p className="card text-muted">{t.privacy.noMembers}</p>}
      <div className="space-y-2">
        {members.map((m) => (
          <details key={m.user_id} className="card">
            <summary className="flex cursor-pointer items-center justify-between gap-2">
              <span>
                <span className="font-bold">{m.full_name}</span>
                <span className="block text-xs text-muted">
                  {placeLabel(t, community.kind, m, true)}
                </span>
              </span>
              <span className="flex shrink-0 gap-1 text-xs font-semibold">
                {m.is_founder && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-accent">{t.privacy.founder}</span>}
                {m.role === "leader" && !m.is_founder && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-accent">{t.communities.leader}</span>}
                {m.status === "suspended" && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-danger">{t.privacy.suspended}</span>}
              </span>
            </summary>
            {m.user_id !== userId && !m.is_founder && (
              <form action={changeMember} className="mt-3 space-y-2">
                <input type="hidden" name="user_id" value={m.user_id} />
                <input className="field" name="note" maxLength={500} placeholder={t.privacy.reasonPlaceholder} />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {m.status === "suspended" ? (
                    <button name="action" value="reinstate" className="btn">{t.privacy.reinstate}</button>
                  ) : (
                    <>
                      <button name="action" value={m.role === "leader" ? "step_down" : "make_leader"} className="btn-ghost">
                        {m.role === "leader" ? t.privacy.stepDown : t.privacy.makeLeader}
                      </button>
                      <button name="action" value="suspend" className="btn-ghost text-danger">{t.privacy.suspend}</button>
                    </>
                  )}
                  <button name="action" value="remove" className="btn-ghost text-danger">{t.privacy.remove}</button>
                </div>
              </form>
            )}
          </details>
        ))}
      </div>
    </div>
  );
}

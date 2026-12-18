import { FEATURES } from "@/lib/features";
import Link from "next/link";
import { requireLogin } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { signOut } from "@/app/actions";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { decideCommunity, decideProviderRequest, goToInvite, leaveCommunity, setProviderHidden, switchCommunity } from "./actions";
import { DeleteAccount } from "@/components/delete-account";
import { placeLabel, type CommunityKind } from "@/lib/places";

type MyCommunity = {
  id: string;
  name: string;
  city: string | null;
  community_status: "pending" | "active" | "rejected" | "suspended";
  role: "member" | "leader";
  status: "pending" | "verified" | "rejected" | "former" | "suspended";
  building: string;
  unit_number: string;
  note: string | null;
  is_current: boolean | null;
  kind: CommunityKind;
  member_type: string | null;
  child_name: string | null;
};

type PendingCommunity = {
  id: string;
  name: string;
  city: string | null;
  description: string | null;
  created_at: string;
  requester_name: string | null;
  requester_phone: string | null;
  requester_email: string | null;
  building: string | null;
  unit_number: string | null;
  kind: CommunityKind;
  member_type: string | null;
  child_name: string | null;
};

type ProviderRequest = {
  id: string;
  phone: string;
  kind: string;
  name: string;
  message: string;
  status: "open" | "done" | "rejected";
  admin_note: string | null;
  created_at: string;
  hidden: boolean;
  listings: { worker_id: string; worker_name: string; community: string; hidden: boolean; reviews: number }[];
};

export default async function CommunitiesPage({ searchParams }: PageProps<"/communities">) {
  const [{ supabase, profile }, { t, lang }, params] = await Promise.all([requireLogin(), getDict(), searchParams]);
  const errorMessage =
    params.error === "last_leader" ? t.privacy.lastLeader
    : params.error === "needs_leader" ? t.privacy.deleteNeedsLeader
    : params.error ? t.errors.generic
    : null;
  const isPlatformAdmin = profile?.role === "admin";
  const [{ data }, { data: pendingData }, { data: requestData }] = await Promise.all([
    profile ? supabase.rpc("my_communities") : Promise.resolve({ data: [] }),
    isPlatformAdmin ? supabase.rpc("list_pending_communities") : Promise.resolve({ data: [] }),
    isPlatformAdmin ? supabase.rpc("list_provider_requests") : Promise.resolve({ data: [] }),
  ]);
  const requests = (requestData ?? []) as ProviderRequest[];
  const openRequests = requests.filter((r) => r.status === "open").length;
  const mine = (data ?? []) as MyCommunity[];
  const pending = (pendingData ?? []) as PendingCommunity[];

  function statusLine(c: MyCommunity) {
    if (c.community_status === "pending") return t.communities.communityPending;
    if (c.community_status !== "active") return t.communities.communityRejected;
    if (c.status === "pending") return t.communities.memberPending;
    if (c.status === "rejected") return t.communities.memberRejected;
    if (c.status === "former") return t.communities.memberFormer;
    if (c.status === "suspended") return t.communities.memberSuspended;
    return null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">{t.communities.title}</h1>
        <p className="text-sm text-muted">{t.communities.intro}</p>
      </div>

      {errorMessage && <p className="card border-danger/40 text-sm font-semibold text-danger" role="alert">{errorMessage}</p>}

      {isPlatformAdmin && FEATURES.offers && (
        <Link href="/offers/dashboard" className="card flex items-center justify-between font-semibold text-accent hover:border-accent">
          📊 {t.offers.dashboardLink} <span aria-hidden>→</span>
        </Link>
      )}

      {isPlatformAdmin && pending.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">🛡️ {t.communities.platformTitle}</h2>
          {pending.map((c) => (
            <article key={c.id} className="card space-y-2">
              <p className="text-lg font-bold" dir="auto">{t.kinds[c.kind].icon} {c.name}</p>
              <p className="text-xs font-semibold text-muted">{t.kinds[c.kind].name}</p>
              {c.city && <p className="text-sm text-muted" dir="auto">📍 {c.city}</p>}
              {c.description && <p className="whitespace-pre-line text-sm" dir="auto">{c.description}</p>}
              <p className="text-sm">{t.communities.requestedBy(c.requester_name ?? "", placeLabel(t, c.kind, c, true))}</p>
              <p className="text-sm text-muted">{c.requester_email}</p>
              {c.requester_phone && (
                <p className="text-sm text-muted" dir="ltr">
                  <a href={whatsappLink(c.requester_phone)} target="_blank" rel="noopener noreferrer" className="underline">
                    {displayPhone(c.requester_phone)}
                  </a>
                </p>
              )}
              <p className="text-xs text-muted">{t.admin.requested(formatDate(c.created_at, lang, true))}</p>
              <form action={decideCommunity} className="space-y-2">
                <input type="hidden" name="community_id" value={c.id} />
                <input className="field" name="note" maxLength={500} placeholder={t.admin.notePlaceholder} />
                <div className="grid grid-cols-2 gap-2">
                  <button name="decision" value="approve" className="btn">✓ {t.admin.approve}</button>
                  <button name="decision" value="reject" className="btn-ghost text-danger">✕ {t.admin.reject}</button>
                </div>
              </form>
            </article>
          ))}
        </section>
      )}

      {isPlatformAdmin && requests.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">🧰 {t.communities.providerRequests(openRequests)}</h2>
          <p className="text-xs text-muted">{t.communities.requestHow}</p>
          {requests.map((r) => (
            <article key={r.id} className={`card space-y-2 ${r.status === "open" ? "" : "opacity-70"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">{t.communities.providerKinds[r.kind] ?? r.kind}</span>
                {r.status !== "open" && (
                  <span className="rounded-full bg-background px-2.5 py-0.5 text-xs font-bold">
                    {r.status === "done" ? `✓ ${t.communities.requestDone}` : `✕ ${t.communities.requestRejected}`}
                  </span>
                )}
                {r.hidden && <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-bold text-danger">🙈 {t.communities.hiddenNow}</span>}
                <span className="ms-auto text-xs text-muted">{formatDate(r.created_at, lang, true)}</span>
              </div>
              <p className="font-bold" dir="auto">{r.name}</p>
              <p className="flex flex-wrap gap-3 text-sm" dir="ltr">
                <a href={`tel:${r.phone}`} className="font-semibold underline">📞 {displayPhone(r.phone)}</a>
                <a href={whatsappLink(r.phone)} target="_blank" rel="noopener noreferrer" className="font-semibold underline">💬 WhatsApp</a>
              </p>
              {r.message && <p className="whitespace-pre-line rounded-xl bg-background p-3 text-sm" dir="auto">{r.message}</p>}
              {r.listings.length === 0 ? (
                <p className="text-sm text-muted">{t.communities.notListed}</p>
              ) : (
                <div className="text-sm">
                  <p className="font-semibold">{t.communities.listedIn}:</p>
                  <ul className="list-disc ps-5">
                    {r.listings.map((l) => (
                      <li key={l.worker_id}>
                        <bdi>{l.worker_name}</bdi> · <bdi>{l.community}</bdi> · {t.communities.reviewsCount(l.reviews)}
                        {l.hidden && ` · 🙈 ${t.communities.hiddenNow}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {r.admin_note && <p className="text-xs text-muted" dir="auto">📝 {r.admin_note}</p>}
              {r.listings.length > 0 && (
                <form action={setProviderHidden}>
                  <input type="hidden" name="request_id" value={r.id} />
                  <input type="hidden" name="hidden" value={r.hidden ? "0" : "1"} />
                  <button className={`btn-ghost w-full text-sm ${r.hidden ? "" : "text-danger"}`}>
                    {r.hidden ? `👁 ${t.communities.showAgain}` : `🙈 ${t.communities.hideEverywhere}`}
                  </button>
                </form>
              )}
              {r.status === "open" && (
                <form action={decideProviderRequest} className="space-y-2">
                  <input type="hidden" name="request_id" value={r.id} />
                  <input className="field" name="note" maxLength={500} placeholder={t.admin.notePlaceholder} />
                  <div className="grid grid-cols-2 gap-2">
                    <button name="status" value="done" className="btn">✓ {t.communities.markDone}</button>
                    <button name="status" value="rejected" className="btn-ghost text-danger">✕ {t.admin.reject}</button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </section>
      )}

      <section className="space-y-2">
        {mine.length === 0 && <p className="card text-muted">{t.communities.none}</p>}
        {mine.map((c) => {
          const usable = c.community_status === "active" && c.status === "verified";
          const line = statusLine(c);
          const canLeave = c.status === "verified" || c.status === "pending";
          return (
            <article key={c.id} className={`card space-y-2 ${c.is_current ? "border-accent" : ""}`}>
             <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-bold" dir="auto">
                  {t.kinds[c.kind].icon} {c.name}
                  {c.role === "leader" && <span className="ms-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">{t.communities.leader}</span>}
                </p>
                <p className="text-xs text-muted">
                  {c.city && <span dir="auto">{c.city} · </span>}
                  {placeLabel(t, c.kind, c, true)}
                </p>
                {line && <p className="text-xs font-semibold text-muted">{line}</p>}
                {c.note && !usable && <p className="text-xs text-muted" dir="auto">{t.communities.note}: {c.note}</p>}
              </div>
              {usable &&
                (c.is_current ? (
                  <Link href="/community" className="btn shrink-0">{t.communities.open}</Link>
                ) : (
                  <form action={switchCommunity}>
                    <input type="hidden" name="community_id" value={c.id} />
                    <button className="btn-ghost shrink-0">{t.communities.open}</button>
                  </form>
                ))}
             </div>
              {canLeave && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted">{t.privacy.leaveButton}</summary>
                  <form action={leaveCommunity} className="mt-2 space-y-2">
                    <input type="hidden" name="community_id" value={c.id} />
                    <p className="text-muted">{t.privacy.leaveHint}</p>
                    <button className="btn-ghost w-full text-danger">{t.privacy.leaveConfirm}</button>
                  </form>
                </details>
              )}
            </article>
          );
        })}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">{t.communities.joinTitle}</h2>
        <p className="text-sm text-muted">{t.communities.joinIntro}</p>
        <form action={goToInvite} className="flex gap-2">
          <input className="field" name="code" required dir="ltr" aria-label={t.communities.codeLabel} placeholder={t.communities.codeLabel} />
          <button className="btn shrink-0">{t.communities.continue}</button>
        </form>
      </section>

      <Link href="/communities/new" className="btn-ghost block w-full text-center">{t.communities.createLink}</Link>

      {profile && <DeleteAccount t={t} />}

      <form action={signOut} className="text-center">
        <button className="text-sm text-muted underline">{t.signOut}</button>
      </form>
    </div>
  );
}

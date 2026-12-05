import Link from "next/link";
import { requireLogin } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { signOut } from "@/app/actions";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { decideCommunity, goToInvite, leaveCommunity, switchCommunity } from "./actions";
import { DeleteAccount } from "@/components/delete-account";
import { LegalLinks } from "@/components/legal-links";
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

export default async function CommunitiesPage({ searchParams }: PageProps<"/communities">) {
  const [{ supabase, profile }, { t, lang }, params] = await Promise.all([requireLogin(), getDict(), searchParams]);
  const errorMessage =
    params.error === "last_leader" ? t.privacy.lastLeader
    : params.error === "needs_leader" ? t.privacy.deleteNeedsLeader
    : params.error ? t.errors.generic
    : null;
  const isPlatformAdmin = profile?.role === "admin";
  const [{ data }, { data: pendingData }] = await Promise.all([
    profile ? supabase.rpc("my_communities") : Promise.resolve({ data: [] }),
    isPlatformAdmin ? supabase.rpc("list_pending_communities") : Promise.resolve({ data: [] }),
  ]);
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
                  <Link href="/" className="btn shrink-0">{t.communities.open}</Link>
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
      <LegalLinks t={t} />
    </div>
  );
}

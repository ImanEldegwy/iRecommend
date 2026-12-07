import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer, needsConsent } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { MemberForm } from "@/app/communities/member-form";
import { memberFormLabels } from "@/app/communities/labels";
import type { CommunityKind } from "@/lib/places";

type Invite = { id: string; name: string; city: string | null; status: string; kind: CommunityKind };

export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const [{ supabase, userId, profile }, { t }, { code }] = await Promise.all([getViewer(), getDict(), params]);
  if (!userId) redirect(`/login?next=/join/${encodeURIComponent(code.toLowerCase())}`);
  if (needsConsent(profile)) redirect("/consent");
  const { data: invite } = await supabase.rpc("community_by_invite", { p_code: code }).maybeSingle<Invite>();
  const { data: mine } = invite && profile ? await supabase.rpc("my_communities") : { data: [] };
  const already = invite && ((mine ?? []) as { id: string; status: string }[]).find((c) => c.id === invite.id && c.status !== "rejected" && c.status !== "former");

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link href="/communities" className="text-sm font-semibold text-accent">← {t.communities.title}</Link>
      {!invite ? (
        <p className="card text-muted">{t.communities.codeNotFound}</p>
      ) : already ? (
        <>
          <h1 className="text-2xl font-extrabold" dir="auto">{invite.name}</h1>
          <p className="card text-muted">{t.communities.alreadyMember}</p>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-accent">{t.kinds[invite.kind].icon} {t.kinds[invite.kind].name}</p>
          <h1 className="text-2xl font-extrabold" dir="auto">{t.communities.joinWhere(invite.name)}</h1>
          {invite.city && <p className="text-muted" dir="auto">📍 {invite.city}</p>}
          <p className="text-muted">{t.communities.joinNote}</p>
          <MemberForm mode="join" code={code} kind={invite.kind} needsProfile={!profile} t={memberFormLabels(t, t.communities.askToJoin)} />
        </>
      )}
    </div>
  );
}

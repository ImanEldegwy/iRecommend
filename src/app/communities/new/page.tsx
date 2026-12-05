import Link from "next/link";
import { requireLogin } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { MemberForm } from "../member-form";
import { memberFormLabels } from "../labels";

export default async function NewCommunityPage() {
  const [{ profile }, { t }] = await Promise.all([requireLogin(), getDict()]);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link href="/communities" className="text-sm font-semibold text-accent">← {t.communities.title}</Link>
      <h1 className="text-2xl font-extrabold">{t.communities.createTitle}</h1>
      <p className="text-muted">{t.communities.createIntro}</p>
      <MemberForm mode="create" needsProfile={!profile} t={memberFormLabels(t, t.communities.sendForApproval)} />
    </div>
  );
}

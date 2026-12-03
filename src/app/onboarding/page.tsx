import { redirect } from "next/navigation";
import { canUseApp, getViewer } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { signOut } from "@/app/actions";
import { displayPhone } from "@/lib/validation";
import { OnboardingForm } from "./onboarding-form";

export default async function OnboardingPage() {
  const [{ t }, { userId, profile }] = await Promise.all([getDict(), getViewer()]);
  if (!userId) redirect("/login");
  if (canUseApp(profile)) redirect("/");

  const signOutButton = (
    <form action={signOut} className="text-center">
      <button className="text-sm text-muted underline">{t.signOut}</button>
    </form>
  );

  if (profile?.status === "pending" || profile?.status === "suspended" || profile?.status === "former") {
    const pending = profile.status === "pending";
    return (
      <div className="mx-auto mt-10 max-w-md space-y-6 text-center">
        <div className="text-5xl">{pending ? "⏳" : "🔒"}</div>
        <h1 className="text-2xl font-extrabold">{pending ? t.onboarding.pendingTitle : t.onboarding.suspendedTitle}</h1>
        <p className="text-muted">{pending ? t.onboarding.pendingBody : t.onboarding.suspendedBody}</p>
        {signOutButton}
      </div>
    );
  }

  const rejected = profile?.status === "rejected";
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{rejected ? t.onboarding.rejectedTitle : t.onboarding.title}</h1>
      <p className="text-muted">{rejected ? t.onboarding.rejectedBody : t.onboarding.intro}</p>
      <OnboardingForm
        t={t.onboarding}
        submitLabel={rejected ? t.onboarding.resubmit : t.onboarding.submit}
        defaults={
          profile
            ? { full_name: profile.full_name, phone: displayPhone(profile.phone), building: profile.building, unit_number: profile.unit_number }
            : {}
        }
      />
      {signOutButton}
    </div>
  );
}

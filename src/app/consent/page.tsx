import { redirect } from "next/navigation";
import { needsConsent, requireLogin } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { BETA } from "@/lib/legal";
import { signOut } from "@/app/actions";
import { ConsentCheckboxes } from "@/components/consent-checkboxes";
import { FormError } from "@/components/form-error";
import { acceptTerms } from "./actions";

/** People who signed up before the current privacy policy, terms or beta agreement agree here once. */
export default async function ConsentPage({ searchParams }: PageProps<"/consent">) {
  const [{ profile }, { t }, params] = await Promise.all([requireLogin({ skipConsent: true }), getDict(), searchParams]);
  if (!needsConsent(profile)) redirect("/");

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.privacy.consentTitle}</h1>
      <form action={acceptTerms} className="card space-y-4">
        <p>{BETA ? t.privacy.consentIntroBeta : t.privacy.consentIntro}</p>
        <ConsentCheckboxes t={t.privacy} />
        {params.missing && <FormError message={BETA ? t.privacy.betaRequired : t.privacy.consentRequired} />}
        <button className="btn w-full">{t.privacy.consentButton}</button>
      </form>
      <form action={signOut} className="text-center">
        <button className="text-sm text-muted underline">{t.signOut}</button>
      </form>
    </div>
  );
}

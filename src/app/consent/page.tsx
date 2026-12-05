import Link from "next/link";
import { redirect } from "next/navigation";
import { needsConsent, requireLogin } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { signOut } from "@/app/actions";
import { acceptTerms } from "./actions";

/** People who signed up before the privacy policy and terms (or before a change to them) agree here once. */
export default async function ConsentPage() {
  const [{ profile }, { t }] = await Promise.all([requireLogin({ skipConsent: true }), getDict()]);
  if (!needsConsent(profile)) redirect("/");

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.privacy.consentTitle}</h1>
      <section className="card space-y-4">
        <p>{t.privacy.consentIntro}</p>
        <ul className="space-y-2">
          <li><Link href="/privacy" target="_blank" className="font-semibold text-accent underline">📄 {t.privacy.policy}</Link></li>
          <li><Link href="/terms" target="_blank" className="font-semibold text-accent underline">📄 {t.privacy.terms}</Link></li>
        </ul>
        <form action={acceptTerms}>
          <button className="btn w-full">{t.privacy.consentButton}</button>
        </form>
      </section>
      <form action={signOut} className="text-center">
        <button className="text-sm text-muted underline">{t.signOut}</button>
      </form>
    </div>
  );
}

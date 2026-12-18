import type { Metadata } from "next";
import Link from "next/link";
import { getViewer, needsConsent } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getDict } from "@/lib/i18n";
import { LogoMark } from "@/components/logo";
import { ConsentCheckboxes } from "@/components/consent-checkboxes";
import { GoogleButton } from "@/app/login/google-button";
import { JoinForm, ProfileForm, RegisterForm } from "../forms";

export const metadata: Metadata = { title: "El Lamma · Merchants" };

/**
 * Public page for businesses: what El Lamma offers are, sign in, then add a business
 * (waits for platform-admin approval) or join an existing one with its join code.
 */
export default async function MerchantRegisterPage() {
  const [viewer, { t }] = await Promise.all([getViewer(), getDict()]);
  const tm = t.offers.merchant;
  if (viewer.userId && needsConsent(viewer.profile)) redirect("/consent");

  const { data } = viewer.profile ? await viewer.supabase.rpc("my_merchants") : { data: [] };
  const hasMerchants = ((data ?? []) as unknown[]).length > 0;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="card space-y-3">
        <div className="flex items-center gap-3">
          <LogoMark size={48} id="merchant" />
          <h1 className="text-2xl font-extrabold">{tm.landingTitle}</h1>
        </div>
        <p>{tm.landingIntro}</p>
        <ol className="list-decimal space-y-1 ps-5 text-sm text-muted">
          {tm.landingSteps.map((s) => <li key={s}>{s}</li>)}
        </ol>
        {!viewer.userId && <GoogleButton label={tm.signIn} next="/merchant/register" />}
        {hasMerchants && <Link href="/merchant" className="btn w-full">{tm.open}</Link>}
      </section>

      {viewer.userId && !viewer.profile && (
        <section className="card">
          <ProfileForm>
            <div>
              <label className="label" htmlFor="full_name">{tm.yourName}</label>
              <input className="field" id="full_name" name="full_name" required minLength={2} maxLength={100} autoComplete="name" />
            </div>
            <div>
              <label className="label" htmlFor="phone">{tm.yourPhone}</label>
              <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" autoComplete="tel" />
            </div>
            <ConsentCheckboxes t={t.privacy} />
            <button className="btn w-full">{t.communities.continue}</button>
          </ProfileForm>
        </section>
      )}

      {viewer.profile && (
        <>
          <section className="card space-y-3">
            <h2 className="text-lg font-extrabold">{hasMerchants ? tm.addAnother : tm.registerTitle}</h2>
            <RegisterForm>
              <div>
                <label className="label" htmlFor="name">{tm.businessName}</label>
                <input className="field" id="name" name="name" required minLength={2} maxLength={100} />
              </div>
              <div>
                <label className="label" htmlFor="category">{tm.category}</label>
                <input className="field" id="category" name="category" maxLength={60} placeholder={tm.categoryPlaceholder} />
              </div>
              <div>
                <label className="label" htmlFor="bphone">{tm.businessPhone}</label>
                <input className="field" id="bphone" name="phone" inputMode="tel" dir="ltr" />
              </div>
              <div>
                <label className="label" htmlFor="address">{tm.address}</label>
                <input className="field" id="address" name="address" maxLength={200} />
              </div>
              <button className="btn w-full">{tm.register}</button>
            </RegisterForm>
          </section>

          <section className="card space-y-3">
            <h2 className="font-extrabold">{tm.haveCode}</h2>
            <JoinForm>
              <label className="label" htmlFor="join">{tm.joinCode}</label>
              <div className="flex gap-2">
                <input className="field font-mono uppercase tracking-widest" id="join" name="code" required dir="ltr" autoComplete="off" maxLength={20} />
                <button className="btn shrink-0">{tm.join}</button>
              </div>
            </JoinForm>
          </section>
        </>
      )}
    </div>
  );
}

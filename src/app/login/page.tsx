import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { safeNext } from "@/lib/next-path";
import Link from "next/link";
import { GoogleButton } from "./google-button";
import { LogoMark } from "@/components/logo";
import { ForgetOffline } from "@/app/contacts/save-offline";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [{ t }, viewer, params] = await Promise.all([getDict(), getViewer(), searchParams]);
  const next = typeof params.next === "string" ? safeNext(params.next) : undefined;
  if (viewer.userId) redirect(next ?? "/");

  return (
    <div className="mx-auto mt-10 max-w-sm space-y-6 text-center">
      <ForgetOffline />
      <LogoMark size={96} id="login" className="mx-auto drop-shadow-lg" />
      <div>
        <h1 className="font-brand text-5xl font-extrabold tracking-tight">{t.appName}</h1>
        <p className="mt-2 text-muted">{t.tagline}</p>
      </div>
      {params.deleted && <p className="text-sm font-semibold text-accent" role="status">✓ {t.privacy.deleted}</p>}
      {params.error && <p className="text-sm font-semibold text-danger">{t.errors.generic}</p>}
      <GoogleButton label={t.signInWithGoogle} next={next} />
      <p className="text-sm text-muted">{t.signInNote}</p>
      <Link href="/merchant/register" className="block text-sm font-semibold text-accent hover:underline">🏪 {t.offers.merchant.loginLink}</Link>
    </div>
  );
}

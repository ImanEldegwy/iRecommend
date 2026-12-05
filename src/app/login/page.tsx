import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { GoogleButton } from "./google-button";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [{ t }, viewer, params] = await Promise.all([getDict(), getViewer(), searchParams]);
  const next = typeof params.next === "string" && /^\/join\/[a-z0-9]+$/.test(params.next) ? params.next : undefined;
  if (viewer.userId) redirect(next ?? "/");

  return (
    <div className="mx-auto mt-10 max-w-sm space-y-6 text-center">
      <div className="text-6xl">🏡</div>
      <div>
        <h1 className="text-3xl font-extrabold">{t.appName}</h1>
        <p className="mt-2 text-muted">{t.tagline}</p>
      </div>
      {params.error && <p className="text-sm font-semibold text-danger">{t.errors.generic}</p>}
      <GoogleButton label={t.signInWithGoogle} next={next} />
      <p className="text-sm text-muted">{t.signInNote}</p>
    </div>
  );
}

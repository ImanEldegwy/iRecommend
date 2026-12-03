import Link from "next/link";
import { canUseApp, getViewer } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { setLanguage } from "@/app/actions";

export async function Header() {
  const [{ t, lang }, viewer] = await Promise.all([getDict(), getViewer()]);
  const member = canUseApp(viewer.profile);
  const isAdmin = viewer.profile?.role === "admin";
  const { count: unread } = member
    ? await viewer.supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null)
    : { count: 0 };

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
        <Link href="/" className="text-lg font-extrabold text-accent">
          {t.appName}
        </Link>
        <nav className="ms-auto flex items-center gap-1 text-sm font-semibold">
          {member && (
            <>
              <Link href="/ask" className="rounded-lg px-2 py-1.5 hover:bg-background">
                💬 {t.nav.ask}
              </Link>
              <Link href="/workers/new" className="rounded-lg px-2 py-1.5 hover:bg-background">
                ＋ <span className="hidden sm:inline">{t.nav.addWorker}</span>
              </Link>
              {isAdmin && (
                <Link href="/admin" className="rounded-lg px-2 py-1.5 hover:bg-background">
                  {t.nav.admin}
                </Link>
              )}
              <Link href="/notifications" aria-label={t.notifications.bell(unread ?? 0)} className="relative rounded-lg px-2 py-1.5 hover:bg-background">
                🔔
                {!!unread && (
                  <span className="absolute -top-0.5 end-0 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-4 text-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
              <Link href="/me" className="rounded-lg px-2 py-1.5 hover:bg-background">
                {t.nav.me}
              </Link>
            </>
          )}
          <form action={setLanguage}>
            <input type="hidden" name="lang" value={lang === "ar" ? "en" : "ar"} />
            <button className="rounded-lg border border-border px-2 py-1.5 hover:bg-background">{t.switchLang}</button>
          </form>
        </nav>
      </div>
    </header>
  );
}

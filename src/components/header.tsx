import Link from "next/link";
import { canUseApp, isLeader, type getViewer } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { setLanguage } from "@/app/actions";
import { TabLink, TopNavLink } from "@/components/nav-link";

/** Gets the viewer from the layout, which also needs it for the community theme. */
export async function Header({ viewer }: { viewer: Awaited<ReturnType<typeof getViewer>> }) {
  const { t, lang } = await getDict();
  const member = canUseApp(viewer.community);
  const isAdmin = isLeader(viewer.community);
  const { count: unread } = member
    ? await viewer.supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null)
    : { count: 0 };

  // The main sections, shown in the top bar on desktop and as bottom tabs on phones.
  const sections = [
    { href: "/", icon: "🏠", label: t.nav.home },
    { href: "/ask", icon: "💬", label: t.nav.ask },
    { href: "/market", icon: "🛍️", label: t.nav.market },
    { href: "/events", icon: "🎪", label: t.nav.events },
    { href: "/workers", icon: "🛠️", label: t.nav.workers },
  ];
  const adminSection = { href: "/admin", icon: "🛡️", label: t.nav.admin };

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <Link href="/" className="text-lg font-extrabold text-accent">
            {t.appName}
          </Link>
          {member && viewer.community && (
            <Link
              href="/communities"
              title={t.communities.switch}
              className="min-w-0 max-w-24 shrink truncate rounded-full sm:shrink-0 bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent sm:max-w-48"
              dir="auto"
            >
              {viewer.community.name} ▾
            </Link>
          )}

          {member && (
            <nav aria-label={t.appName} className="ms-2 hidden items-center gap-1 text-sm font-semibold sm:flex">
              {[...sections, ...(isAdmin ? [adminSection] : [])].map((s) => (
                <TopNavLink key={s.href} {...s} />
              ))}
            </nav>
          )}

          <div className="ms-auto flex items-center gap-1 text-sm font-semibold">
            {member && (
              <>
                <Link
                  href="/notifications"
                  aria-label={t.notifications.bell(unread ?? 0)}
                  className="relative rounded-lg px-1.5 py-1.5 hover:bg-background sm:px-2"
                >
                  🔔
                  {!!unread && (
                    <span className="absolute -top-0.5 end-0 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-4 text-white">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </Link>
                {isAdmin && (
                  <Link href="/admin" aria-label={t.nav.admin} title={t.nav.admin} className="rounded-lg px-1.5 py-1.5 hover:bg-background sm:px-2 sm:hidden">
                    🛡️
                  </Link>
                )}
                <Link href="/me" aria-label={t.nav.me} title={t.nav.me} className="rounded-lg px-1.5 py-1.5 hover:bg-background sm:px-2">
                  👤
                </Link>
              </>
            )}
            <form action={setLanguage}>
              <input type="hidden" name="lang" value={lang === "ar" ? "en" : "ar"} />
              <button className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-background">{t.switchLang}</button>
            </form>
          </div>
        </div>
      </header>

      {member && (
        <nav
          aria-label={t.appName}
          className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
        >
          <div className="mx-auto flex max-w-3xl">
            {sections.map((s) => (
              <TabLink key={s.href} {...s} />
            ))}
          </div>
        </nav>
      )}
    </>
  );
}

import Link from "next/link";
import { FEATURES } from "@/lib/features";
import { canUseApp, isLeader, type getViewer } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { setLanguage } from "@/app/actions";
import { TabLink, TopNavLink } from "@/components/nav-link";
import { LogoMark } from "@/components/logo";
import { BETA } from "@/lib/beta";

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
    { href: "/community", icon: viewer.community ? t.kinds[viewer.community.kind]?.icon ?? "🏘️" : "🏘️", label: t.nav.community },
    { href: "/ask", icon: "💬", label: t.nav.ask },
    ...(FEATURES.market ? [{ href: "/market", icon: "🛍️", label: t.nav.market }] : []),
    ...(FEATURES.events ? [{ href: "/events", icon: "🎪", label: t.nav.events }] : []),
    { href: "/workers", icon: "⭐", label: t.nav.workers },
  ];
  const adminSection = { href: "/admin", icon: "🛡️", label: t.nav.admin };

  const initial = (viewer.profile?.full_name ?? "").trim().charAt(0).toUpperCase() || "?";
  const kindIcon = viewer.community ? t.kinds[viewer.community.kind]?.icon : "";

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border/70 bg-surface/85 shadow-[0_1px_12px_rgba(0,0,0,0.04)] backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
          <Link href="/" aria-label={t.appName} className="flex min-w-0 items-center gap-2.5">
            <LogoMark size={38} id="hdr" />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-1.5">
                <span className="font-brand text-[1.4rem] font-extrabold leading-none tracking-tight">{t.appName}</span>
                {BETA && (
                  <span className="rounded-full bg-accent/12 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-accent ring-1 ring-accent/25">
                    {t.privacy.betaBadge}
                  </span>
                )}
              </span>
              {member && viewer.community && (
                <span className="truncate text-[11px] font-semibold leading-tight text-muted" dir="auto">
                  {kindIcon} {viewer.community.name}
                </span>
              )}
            </span>
          </Link>
          {member && viewer.community && (
            <Link
              href="/"
              title={t.my.navLabel}
              aria-label={t.my.navLabel}
              className="-ms-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden><path d="M5.2 7.7a.9.9 0 0 1 1.3 0L10 11.2l3.5-3.5a.9.9 0 1 1 1.3 1.3l-4.2 4.2a.9.9 0 0 1-1.2 0L5.2 9a.9.9 0 0 1 0-1.3z" /></svg>
            </Link>
          )}

          {member && (
            <nav aria-label={t.appName} className="ms-3 hidden items-center gap-0.5 text-sm font-semibold md:flex">
              {[...sections, ...(isAdmin ? [adminSection] : [])].map((s) => (
                <TopNavLink key={s.href} {...s} />
              ))}
            </nav>
          )}

          <div className="ms-auto flex shrink-0 items-center gap-1.5">
            {member && (
              <>
                <Link href="/notifications" aria-label={t.notifications.bell(unread ?? 0)} title={t.notifications.title} className={ICON_BTN}>
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                  </svg>
                  {!!unread && (
                    <span className="absolute -end-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white ring-2 ring-surface">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </Link>
                {isAdmin && (
                  <Link href="/admin" aria-label={t.nav.admin} title={t.nav.admin} className={`${ICON_BTN} md:hidden`}>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </Link>
                )}
              </>
            )}
            <form action={setLanguage}>
              <input type="hidden" name="lang" value={lang === "ar" ? "en" : "ar"} />
              <button title={t.language} className={`${ICON_BTN} text-xs font-extrabold`} lang={lang === "ar" ? "en" : "ar"}>
                {lang === "ar" ? "EN" : "ع"}
              </button>
            </form>
            {member && (
              <Link
                href="/me"
                aria-label={t.nav.me}
                title={t.nav.me}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] text-sm font-extrabold text-white shadow-sm ring-2 ring-surface transition hover:scale-105"
              >
                {initial}
              </Link>
            )}
          </div>
        </div>
      </header>

      {member && (
        <nav
          aria-label={t.appName}
          className="fixed inset-x-0 bottom-0 z-20 border-t border-border/70 bg-surface/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-md md:hidden"
        >
          <div className="mx-auto flex max-w-3xl px-1">
            {sections.map((s) => (
              <TabLink key={s.href} {...s} />
            ))}
          </div>
        </nav>
      )}
    </>
  );
}

const ICON_BTN =
  "relative flex h-9 w-9 items-center justify-center rounded-full border border-border/80 bg-background/60 text-foreground transition hover:border-accent hover:text-accent";

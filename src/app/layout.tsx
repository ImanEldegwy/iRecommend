import type { Metadata, Viewport } from "next";
import { Baloo_Bhaijaan_2, Cairo, Roboto } from "next/font/google";
import { cookies } from "next/headers";
import { Header } from "@/components/header";
import { CommunitySync } from "@/components/community-sync";
import { SiteFooter } from "@/components/site-footer";
import { ServiceWorker } from "@/components/service-worker";
import { getDict } from "@/lib/i18n";
import { canUseApp, getViewer, type Theme } from "@/lib/auth";
import "./globals.css";

const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo" });
// Used by the "sage" community theme only, so it isn't preloaded.
// The rounded display face for the El Lamma name, in both scripts.
const baloo = Baloo_Bhaijaan_2({ subsets: ["arabic", "latin"], weight: ["700", "800"], variable: "--font-baloo" });
const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700", "900"], variable: "--font-roboto", preload: false });

/** Browser bar color on phones, per community theme. */
const THEME_COLOR: Record<Theme, string> = { classic: "#0f766e", crimson: "#2c2a26", sage: "#629976" };

export const metadata: Metadata = {
  title: "El Lamma · اللمّة",
  description: "Your community app: events, a neighbors marketplace, questions and trusted recommendations.",
  // Private testing: don't let search engines index or preview any page.
  robots: { index: false, follow: false },
  applicationName: "El Lamma",
  appleWebApp: { capable: true, title: "El Lamma", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-180.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

/** Root font size for the "Text size" setting on My account; everything is sized in rem, so it all grows. */
const TEXT_SIZE: Record<string, string> = { md: "100%", lg: "112.5%", xl: "125%" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [{ lang, t }, viewer, jar] = await Promise.all([getDict(), getViewer(), cookies()]);
  const fontSize = TEXT_SIZE[jar.get("textsize")?.value ?? "md"] ?? "100%";
  // Members see their open community's look and feel; everyone else sees the classic one.
  const theme: Theme = canUseApp(viewer.community) ? (viewer.community?.theme ?? "classic") : "classic";
  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      data-theme={theme}
      style={{ fontSize }}
      className={`${cairo.variable} ${roboto.variable} ${baloo.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <meta name="theme-color" content={THEME_COLOR[theme]} />
        <Header viewer={viewer} />
        {viewer.userId && <CommunitySync communityId={viewer.community?.id ?? null} />}
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-6 pt-4">{children}</main>
        <SiteFooter t={t} />
        <ServiceWorker />
      </body>
    </html>
  );
}

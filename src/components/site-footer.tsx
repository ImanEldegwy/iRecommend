import type { Dict } from "@/lib/i18n";
import { BETA, COPYRIGHT_YEAR } from "@/lib/beta";
import { LegalLinks } from "@/components/legal-links";

/** Copyright on every page, and the confidentiality reminder while El Lamma is in private testing. */
export function SiteFooter({ t }: { t: Dict }) {
  return (
    <footer className="mx-auto w-full max-w-3xl space-y-1 px-4 pb-28 pt-2 text-center text-xs text-muted md:pb-6">
      <p>{t.privacy.copyright(COPYRIGHT_YEAR)}</p>
      {BETA && <p className="font-semibold">🔒 {t.privacy.confidential}</p>}
      <LegalLinks t={t} />
    </footer>
  );
}

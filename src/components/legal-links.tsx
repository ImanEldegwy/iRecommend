import Link from "next/link";
import type { Dict } from "@/lib/i18n";
import { BETA } from "@/lib/beta";

export function LegalLinks({ t }: { t: Dict }) {
  return (
    <p className="text-center text-xs text-muted">
      <Link href="/privacy" className="underline">{t.privacy.policy}</Link>
      {" · "}
      <Link href="/terms" className="underline">{t.privacy.terms}</Link>
      {" · "}
      <Link href="/providers" className="underline">{t.privacy.forProviders}</Link>
      {BETA && (
        <>
          {" · "}
          <Link href="/beta" className="underline">{t.privacy.beta}</Link>
        </>
      )}
    </p>
  );
}

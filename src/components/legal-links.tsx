import Link from "next/link";
import type { Dict } from "@/lib/i18n";

export function LegalLinks({ t }: { t: Dict }) {
  return (
    <p className="text-center text-xs text-muted">
      <Link href="/privacy" className="underline">{t.privacy.policy}</Link>
      {" · "}
      <Link href="/terms" className="underline">{t.privacy.terms}</Link>
    </p>
  );
}

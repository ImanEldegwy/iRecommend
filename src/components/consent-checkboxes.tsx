import Link from "next/link";
import { BETA } from "@/lib/beta";

export type ConsentLabels = { agree: string; and: string; policy: string; terms: string; beta: string; betaAgree: string };

/** The required agreement checkboxes, used at sign-up and on /consent. Each document opens in a new tab. */
export function ConsentCheckboxes({ t }: { t: ConsentLabels }) {
  const link = (href: string, label: string) => (
    <Link href={href} target="_blank" className="font-semibold text-accent underline">{label}</Link>
  );
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" value="yes" required className="mt-1 size-4 shrink-0 accent-accent" />
        <span>
          {t.agree} {link("/privacy", t.policy)} {t.and} {link("/terms", t.terms)}
        </span>
      </label>
      {BETA && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="beta" value="yes" required className="mt-1 size-4 shrink-0 accent-accent" />
          <span>
            {t.betaAgree} {link("/beta", t.beta)}
          </span>
        </label>
      )}
    </div>
  );
}

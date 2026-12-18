import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getDict, formatDate } from "@/lib/i18n";
import { formatEgp } from "@/lib/money";
import { VendorForm } from "./vendor-form";

export const metadata: Metadata = { title: "El Lamma · Offers", robots: { index: false, follow: false } };

type Portal = {
  name: string;
  offers: { title: string; discount_label: string; ends_on: string | null; commission_pct: number }[];
  uses: { code: string; title: string; redeemed_at: string; amount_egp: number; commission_egp: number; collected: boolean }[];
  owed_egp: number;
};

/** A vendor's private page (no sign-in): confirm customers' codes and see what they owe El Lamma. */
export default async function VendorPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, { t, lang }, supabase] = await Promise.all([params, getDict(), createClient()]);
  const tv = t.offers.vendor;
  const { data } = await supabase.rpc("vendor_portal", { p_token: token });
  const portal = data as Portal | null;

  if (!portal) {
    return <p className="card mx-auto max-w-md text-center font-semibold">{tv.invalid}</p>;
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="card space-y-3">
        <h1 className="text-xl font-extrabold" dir="auto">🏷️ {tv.title(portal.name)}</h1>
        <p className="text-sm text-muted">{tv.intro}</p>
        <VendorForm
          token={token}
          labels={{ code: tv.code, codePlaceholder: tv.codePlaceholder, check: tv.check, amount: tv.amount, confirm: tv.confirm, another: tv.another }}
        />
      </section>

      {portal.offers.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-extrabold">{tv.yourOffers}</h2>
          <ul className="space-y-1.5 text-sm">
            {portal.offers.map((o) => (
              <li key={o.title} className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-accent-soft px-2 py-0.5 font-bold text-accent" dir="auto">{o.discount_label}</span>
                <span className="font-semibold" dir="auto">{o.title}</span>
                <span className="text-muted">· {tv.rate(formatEgp(o.commission_pct, lang))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold">{tv.recent}</h2>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {tv.owed(formatEgp(portal.owed_egp, lang))}
          </span>
        </div>
        {portal.uses.length === 0 ? (
          <p className="text-sm text-muted">{tv.none}</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {portal.uses.map((u) => (
              <li key={u.code} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
                <span className="font-mono font-bold" dir="ltr">{u.code}</span>
                <span className="min-w-0 flex-1 truncate" dir="auto">{u.title}</span>
                <span className="text-muted">{formatDate(u.redeemed_at, lang, true)}</span>
                <span>{t.offers.dash.egp(formatEgp(u.amount_egp, lang))}</span>
                <span className="font-semibold">→ {formatEgp(u.commission_egp, lang)}</span>
                {u.collected && <span className="text-xs text-muted">✓ {tv.paid}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

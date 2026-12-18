import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { FEATURES } from "@/lib/features";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { formatEgp } from "@/lib/money";
import { cancelCode } from "./actions";
import { ClaimButton, ReportUse, type ReportLabels } from "./offer-forms";

type Offer = {
  id: string; title: string; discount_label: string; details: string | null; terms: string | null;
  starts_on: string; ends_on: string | null; max_per_member: number; vendor_name: string; vendor_phone: string | null;
  my_codes: number; my_open_code: string | null; sold_out: boolean;
};
type MyCode = {
  id: string; offer_id: string; code: string; status: "claimed" | "redeemed" | "cancelled"; claimed_at: string;
  redeemed_at: string | null; amount_egp: number | null; member_report: "used" | "not_used" | null;
  member_amount_egp: number | null; title: string; discount_label: string; ends_on: string | null; vendor_name: string;
};

const digits = (phone: string) => phone.replace(/\D/g, "");

/** Offers from vendors for the open community. A member takes a code and shows it at the shop. */
export default async function OffersPage() {
  if (!FEATURES.offers) notFound();
  const [{ supabase, profile }, { t, lang }, h] = await Promise.all([requireVerified(), getDict(), headers()]);
  const to = t.offers;
  const [{ data: offerData }, { data: codeData }] = await Promise.all([
    supabase.rpc("offers_for_me"),
    supabase.rpc("my_offer_codes"),
  ]);
  const offers = (offerData ?? []) as Offer[];
  // The QR opens the merchant portal with the code filled in, so the cashier scans instead of typing.
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const origin = `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  const qr = new Map(await Promise.all(
    offers.filter((o) => o.my_open_code).map(async (o) => [
      o.my_open_code!,
      await QRCode.toString(`${origin}/merchant?code=${o.my_open_code}`, { type: "svg", margin: 1, errorCorrectionLevel: "M" }),
    ] as const),
  ));
  const codes = (codeData ?? []) as MyCode[];
  const day = (d: string) => formatDate(`${d}T12:00:00Z`, lang, true);
  const labels: ReportLabels = {
    iUsedIt: to.iUsedIt, billAmount: to.billAmount, send: to.send, notMe: to.notMe,
    thanksUsed: to.reportedUsed, thanksNot: to.reportedNotUsed,
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/community" className="text-sm font-semibold text-accent hover:underline">› {to.back}</Link>
      <section className="rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white shadow-lg">
        <h1 className="text-2xl font-extrabold">🏷️ {to.title}</h1>
        <p className="mt-1 text-sm text-white/90">{to.intro}</p>
      </section>

      {profile.role === "admin" && (
        <Link href="/offers/dashboard" className="card flex items-center justify-between font-semibold text-accent hover:border-accent">
          📊 {to.dashboardLink} <span aria-hidden>→</span>
        </Link>
      )}

      {offers.length === 0 && <p className="card text-sm text-muted">{to.empty}</p>}

      <ul className="space-y-4">
        {offers.map((o) => {
          const done = !o.my_open_code && o.my_codes >= o.max_per_member;
          return (
            <li key={o.id} className="card space-y-3">
              <div className="flex items-start gap-3">
                <span className="shrink-0 rounded-xl bg-accent px-3 py-2 text-center text-lg font-extrabold leading-tight text-white dark:text-black" dir="auto">
                  {o.discount_label}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-extrabold" dir="auto">{o.title}</h2>
                  <p className="text-sm text-muted">
                    <span dir="auto">{to.by(o.vendor_name)}</span>
                    {o.ends_on && <> · {to.until(day(o.ends_on))}</>}
                  </p>
                </div>
              </div>
              {o.details && <p className="whitespace-pre-line text-sm" dir="auto">{o.details}</p>}
              {o.terms && (
                <p className="text-xs text-muted" dir="auto"><span className="font-semibold">{to.terms}:</span> {o.terms}</p>
              )}

              {o.my_open_code ? (
                <div className="rounded-2xl border-2 border-dashed border-accent bg-accent-soft p-4 text-center">
                  <p className="text-xs font-semibold text-muted">{to.yourCode}</p>
                  <p className="my-1 font-mono text-3xl font-extrabold tracking-widest" dir="ltr">{o.my_open_code}</p>
                  {qr.get(o.my_open_code) && (
                    <div
                      className="mx-auto my-2 size-40 rounded-xl bg-white p-1 [&>svg]:size-full" role="img" aria-label={to.qrLabel}
                      dangerouslySetInnerHTML={{ __html: qr.get(o.my_open_code)! }}
                    />
                  )}
                  <p className="text-sm">{to.showCode(o.vendor_name)}</p>
                </div>
              ) : done ? (
                <p className="rounded-xl bg-background px-3 py-2 text-sm font-semibold text-muted">✓ {to.limitReached}</p>
              ) : o.sold_out ? (
                <p className="rounded-xl bg-background px-3 py-2 text-sm font-semibold text-muted">{to.soldOut}</p>
              ) : (
                <ClaimButton offerId={o.id} label={to.getCode} />
              )}

              <div className="flex flex-wrap items-center gap-3 text-sm">
                {o.max_per_member > 1 && <span className="text-muted">{to.usedCount(o.my_codes, o.max_per_member)}</span>}
                {o.vendor_phone && (
                  <>
                    <a href={`tel:${o.vendor_phone}`} className="font-semibold text-accent hover:underline">📞 {to.call}</a>
                    <a href={`https://wa.me/${digits(o.vendor_phone)}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">💬 {to.whatsapp}</a>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {codes.length > 0 && (
        <section className="card">
          <h2 className="mb-3 text-lg font-extrabold">🎟️ {to.myCodes}</h2>
          <ul className="divide-y divide-border">
            {codes.map((c) => (
              <li key={c.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold" dir="ltr">{c.code}</span>
                  <span className="min-w-0 flex-1 truncate text-sm" dir="auto">{c.title} · {c.vendor_name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      c.status === "redeemed" ? "bg-accent-soft text-accent" : c.status === "cancelled" ? "bg-background text-muted" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                    }`}
                  >
                    {c.status === "redeemed" ? to.statusRedeemed(formatDate(c.redeemed_at!, lang, true)) : c.status === "cancelled" ? to.statusCancelled : to.statusClaimed}
                  </span>
                </div>
                {c.status === "redeemed" && c.amount_egp != null && <p className="text-sm text-muted">{to.bill(formatEgp(c.amount_egp, lang))}</p>}
                {c.status === "claimed" && (
                  c.member_report === "used" ? (
                    <p className="text-sm text-muted">{labels.thanksUsed}</p>
                  ) : (
                    <div className="flex flex-wrap items-start gap-4">
                      <ReportUse claimId={c.id} mode="used" labels={labels} />
                      <form action={cancelCode}>
                        <input type="hidden" name="claim_id" value={c.id} />
                        <button className="text-sm font-semibold text-muted hover:underline">{to.giveBack}</button>
                      </form>
                    </div>
                  )
                )}
                {c.status === "redeemed" && (
                  c.member_report === "not_used" ? <p className="text-sm text-muted">{labels.thanksNot}</p> : <ReportUse claimId={c.id} mode="not_used" labels={labels} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

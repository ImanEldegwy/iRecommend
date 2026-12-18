import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireLogin } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { formatEgp } from "@/lib/money";
import { displayPhone } from "@/lib/validation";
import { decideStaff, newJoinCode } from "./actions";
import { checkCodeWith } from "./check";
import { CodeForm, ProposeForm } from "./forms";

export const metadata: Metadata = { title: "El Lamma · Merchant portal", robots: { index: false, follow: false } };

type MyMerchant = { id: string; name: string; vendor_status: "pending" | "approved" | "rejected"; active: boolean; role: "owner" | "staff"; member_status: "pending" | "active" };
type OfferStatus = "pending" | "active" | "paused" | "ended" | "rejected";
type Portal = {
  id: string;
  name: string;
  status: "pending" | "approved" | "rejected";
  active: boolean;
  commission_pct: number;
  is_owner: boolean;
  join_code: string | null;
  offers: { id: string; title: string; discount_label: string; status: OfferStatus; ends_on: string | null; commission_pct: number; codes: number; used: number }[];
  uses: { code: string; title: string; redeemed_at: string; amount_egp: number; commission_egp: number; collected: boolean; by: string | null }[];
  month: { used: number; sales: number; commission: number };
  owed_egp: number;
  staff: { user_id: string; name: string; phone: string | null; role: "owner" | "staff"; status: "pending" | "active" }[] | null;
};

const STATUS_STYLE: Record<OfferStatus, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  active: "bg-accent-soft text-accent",
  paused: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  ended: "bg-background text-muted",
  rejected: "bg-danger/10 text-danger",
};

/**
 * The merchant portal: a signed-in owner or cashier confirms customers' codes (typed, or opened
 * from the QR on the member's code), and sees uses, sales and the commission owed to El Lamma.
 */
export default async function MerchantPage({ searchParams }: { searchParams: Promise<{ v?: string; code?: string }> }) {
  const [{ supabase, profile }, { t, lang }, sp] = await Promise.all([requireLogin(), getDict(), searchParams]);
  const tm = t.offers.merchant;
  const tv = t.offers.vendor;
  if (!profile) redirect("/merchant/register");

  const { data } = await supabase.rpc("my_merchants");
  const mine = (data ?? []) as MyMerchant[];
  if (mine.length === 0) redirect("/merchant/register");

  const usable = mine.filter((m) => m.member_status === "active" && m.vendor_status === "approved");
  const current = usable.find((m) => m.id === sp.v) ?? usable[0];
  const waiting = mine.filter((m) => m !== current && (m.member_status !== "active" || m.vendor_status !== "approved"));
  const code = /^LM-[A-Z0-9]{5}$/.test(sp.code ?? "") ? sp.code! : undefined;

  const [portalRes, initial] = current
    ? await Promise.all([
        supabase.rpc("merchant_portal", { p_vendor_id: current.id }),
        code ? checkCodeWith(supabase, t, lang, current.id, code) : Promise.resolve(undefined),
      ])
    : [{ data: null }, undefined];
  const portal = portalRes.data as Portal | null;
  const egp = (n: number) => t.offers.dash.egp(formatEgp(n, lang));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">🏪 {tm.title}</h1>
        <Link href="/merchant/register" className="text-sm font-semibold text-accent hover:underline">+ {tm.addAnother}</Link>
      </div>

      {usable.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label={tm.switchTo}>
          {usable.map((m) => (
            <Link
              key={m.id} href={`/merchant?v=${m.id}`} dir="auto"
              className={`rounded-full border px-3 py-1 text-sm font-semibold ${m.id === current?.id ? "border-accent bg-accent-soft text-accent" : "border-border"}`}
            >
              {m.name}
            </Link>
          ))}
        </nav>
      )}

      {waiting.map((m) => (
        <p key={m.id} className={`card text-sm font-semibold ${m.vendor_status === "rejected" ? "text-danger" : ""}`} dir="auto">
          {m.vendor_status === "rejected" ? tm.rejected(m.name)
            : m.vendor_status === "pending" && m.role === "owner" ? tm.pendingBusiness(m.name)
            : tm.pendingMember(m.name)}
        </p>
      ))}

      {portal && (
        <>
          <section className="card space-y-3">
            <h2 className="text-lg font-extrabold" dir="auto">{tm.confirmTitle} · {portal.name}</h2>
            <CodeForm
              vendorId={portal.id}
              initial={initial}
              labels={{ code: tv.code, codePlaceholder: tv.codePlaceholder, check: tv.check, amount: tv.amount, confirm: tv.confirm, another: tv.another }}
            />
            <p className="text-xs text-muted">{tm.scanTip}</p>
          </section>

          <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: tm.monthUses, value: portal.month.used.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB") },
              { label: tm.monthSales, value: egp(portal.month.sales) },
              { label: tm.monthCommission, value: egp(portal.month.commission) },
              { label: tm.owed, value: egp(portal.owed_egp), strong: true },
            ].map((k) => (
              <div key={k.label} className="card !p-3">
                <p className="text-xs text-muted">{k.label}</p>
                <p className={`mt-1 text-lg font-extrabold ${k.strong ? "text-accent" : ""}`}>{k.value}</p>
              </div>
            ))}
          </section>
          <p className="text-sm text-muted">{tm.rate(formatEgp(portal.commission_pct, lang))}</p>

          <section className="card space-y-3">
            <h2 className="font-extrabold">{tm.offersTitle}</h2>
            {portal.offers.length === 0 ? <p className="text-sm text-muted">{tm.noOffers}</p> : (
              <ul className="divide-y divide-border text-sm">
                {portal.offers.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="rounded-lg bg-accent-soft px-2 py-0.5 font-bold text-accent" dir="auto">{o.discount_label}</span>
                    <span className="font-semibold" dir="auto">{o.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[o.status]}`}>{tm.offerStatus[o.status]}</span>
                    <span className="ms-auto text-muted">{tm.offerCounts(o.codes, o.used)}</span>
                  </li>
                ))}
              </ul>
            )}
            {portal.is_owner && (
              <details>
                <summary className="cursor-pointer font-semibold text-accent">+ {tm.propose}</summary>
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-muted">{tm.proposeHint}</p>
                  <ProposeForm>
                    <input type="hidden" name="vendor_id" value={portal.id} />
                    <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                      <div>
                        <label className="label" htmlFor="p-title">{tm.pTitle}</label>
                        <input className="field" id="p-title" name="title" required minLength={3} maxLength={120} />
                      </div>
                      <div>
                        <label className="label" htmlFor="p-discount">{tm.pDiscount}</label>
                        <input className="field" id="p-discount" name="discount_label" required maxLength={40} placeholder="15%" />
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="p-details">{tm.pDetails}</label>
                      <textarea className="field" id="p-details" name="details" rows={2} maxLength={1000} />
                    </div>
                    <div>
                      <label className="label" htmlFor="p-terms">{tm.pTerms}</label>
                      <input className="field" id="p-terms" name="terms" maxLength={500} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label" htmlFor="p-ends">{tm.pEnds}</label>
                        <input className="field" id="p-ends" name="ends_on" type="date" dir="ltr" />
                      </div>
                      <div>
                        <label className="label" htmlFor="p-per">{tm.pPerMember}</label>
                        <input className="field" id="p-per" name="max_per_member" type="number" min={1} max={50} defaultValue={1} dir="ltr" />
                      </div>
                    </div>
                    <button className="btn">{tm.propose}</button>
                  </ProposeForm>
                </div>
              </details>
            )}
          </section>

          <section className="card">
            <h2 className="mb-2 font-extrabold">{tm.usesTitle}</h2>
            {portal.uses.length === 0 ? <p className="text-sm text-muted">{tm.noUses}</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {portal.uses.map((u) => (
                      <tr key={u.code}>
                        <td className="py-2 pe-2">
                          <p className="font-semibold" dir="auto">{u.title}</p>
                          <p className="text-xs text-muted">
                            <span className="whitespace-nowrap font-mono" dir="ltr">{u.code}</span> · {formatDate(u.redeemed_at, lang, true)}
                            {u.by && <> · <span dir="auto">{tm.by(u.by)}</span></>}
                          </p>
                        </td>
                        <td className="whitespace-nowrap py-2 pe-2 text-end">{egp(u.amount_egp)}</td>
                        <td className="whitespace-nowrap py-2 text-end font-semibold">
                          {egp(u.commission_egp)}
                          {u.collected && <span className="ms-1 text-xs text-accent">✓ {tm.paid}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {portal.is_owner && portal.staff && (
            <section className="card space-y-3">
              <h2 className="font-extrabold">{tm.staffTitle}</h2>
              <p className="text-sm text-muted">{tm.staffHint}</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">{tm.staffCode}:</span>
                <span className="rounded-lg bg-background px-3 py-1 font-mono text-lg font-bold tracking-widest" dir="ltr">{portal.join_code}</span>
                <form action={newJoinCode}>
                  <input type="hidden" name="vendor_id" value={portal.id} />
                  <button className="text-sm font-semibold text-muted underline">{tm.newCode}</button>
                </form>
              </div>
              <ul className="divide-y divide-border text-sm">
                {portal.staff.map((s) => (
                  <li key={s.user_id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="font-semibold" dir="auto">{s.name}</span>
                    {s.phone && <span className="text-muted" dir="ltr">{displayPhone(s.phone)}</span>}
                    <span className="rounded-full bg-background px-2 py-0.5 text-xs font-bold">
                      {s.role === "owner" ? tm.owner : s.status === "pending" ? `${tm.staff} · ${tm.pending}` : tm.staff}
                    </span>
                    {s.role === "staff" && (
                      <span className="ms-auto flex gap-2">
                        {s.status === "pending" && (
                          <form action={decideStaff}>
                            <input type="hidden" name="vendor_id" value={portal.id} />
                            <input type="hidden" name="user_id" value={s.user_id} />
                            <input type="hidden" name="approve" value="yes" />
                            <button className="btn !px-3 !py-1 text-sm">{tm.approve}</button>
                          </form>
                        )}
                        <form action={decideStaff}>
                          <input type="hidden" name="vendor_id" value={portal.id} />
                          <input type="hidden" name="user_id" value={s.user_id} />
                          <input type="hidden" name="approve" value="no" />
                          <button className="btn-ghost !px-3 !py-1 text-sm text-danger">{tm.remove}</button>
                        </form>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

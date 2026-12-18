import Link from "next/link";
import { headers } from "next/headers";
import { getDict, formatDate } from "@/lib/i18n";
import { formatEgp } from "@/lib/money";
import { requirePlatformAdmin } from "./admin";
import { cairoMonth, inPeriod, loadOffersData, totals, type Claim } from "./data";
import { decideMerchant, markCollected, newVendorJoinCode, setOfferStatus, undoUse } from "./actions";
import { ConfirmCode, CopyButton, OfferEditor, VendorEditor, type OfferLabels, type VendorLabels } from "./forms";

const STATUS_STYLE = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  rejected: "bg-danger/10 text-danger",
  active: "bg-accent-soft text-accent",
  paused: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  ended: "bg-background text-muted",
} as const;

/** Iman's side: every offer, code and use, and the commission each vendor owes. */
export default async function OffersDashboard({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const [{ supabase }, { t, lang }, h, sp] = await Promise.all([requirePlatformAdmin(), getDict(), headers(), searchParams]);
  const td = t.offers.dash;
  const { vendors, offers, claims, communities, members, requests } = await loadOffersData(supabase);

  const thisMonth = cairoMonth(new Date().toISOString());
  const period = sp.m === "all" || /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : thisMonth;
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(`${thisMonth}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - i);
    return d.toISOString().slice(0, 7);
  });
  const monthName = (m: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));

  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const egp = (n: number | null | undefined) => formatEgp(n, lang);
  const num = (n: number) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB");

  const sum = totals(claims, period);
  const offerById = new Map(offers.map((o) => [o.id, o]));
  const vendorById = new Map(vendors.map((v) => [v.id, v]));
  const communityName = new Map(communities.map((c) => [c.id, c.name]));
  const claimsOf = (pred: (c: Claim) => boolean) => claims.filter(pred);
  const vendorOf = (c: Claim) => vendorById.get(offerById.get(c.offer_id)?.vendor_id ?? "");

  const followUps = claimsOf((c) => c.status === "claimed" && c.member_report === "used");
  const disputes = claimsOf((c) => c.status === "redeemed" && c.member_report === "not_used");
  const uses = claimsOf((c) => c.status === "redeemed" && inPeriod(c.redeemed_at, period)).slice(0, 100);

  const kpis = [
    { label: td.kpi.codes, value: num(sum.codes) },
    { label: td.kpi.used, value: num(sum.used) },
    { label: td.kpi.rate, value: sum.codes ? `${Math.round((sum.used / sum.codes) * 100)}%` : "–" },
    { label: td.kpi.sales, value: td.egp(egp(sum.sales)) },
    { label: td.kpi.commission, value: td.egp(egp(sum.commission)), strong: true },
    { label: td.kpi.collected, value: td.egp(egp(sum.collected)) },
    { label: td.kpi.outstanding, value: td.egp(egp(sum.outstanding)), strong: true },
  ];

  const vendorLabels: VendorLabels = {
    vendorName: td.vendorName, vendorPhone: td.vendorPhone, vendorRate: td.vendorRate, vendorNotes: td.vendorNotes, vendorActive: td.vendorActive, save: td.save,
  };
  const offerLabels: OfferLabels = {
    fVendor: td.fVendor, fTitle: td.fTitle, fTitlePlaceholder: td.fTitlePlaceholder, fDiscount: td.fDiscount, fDiscountPlaceholder: td.fDiscountPlaceholder,
    fDetails: td.fDetails, fTerms: td.fTerms, fTermsPlaceholder: td.fTermsPlaceholder, fStart: td.fStart, fEnd: td.fEnd, fRate: td.fRate,
    fPerMember: td.fPerMember, fMaxTotal: td.fMaxTotal, fCommunities: td.fCommunities, fAllCommunities: td.fAllCommunities, fStatus: td.fStatus,
    status: td.status, save: td.save,
  };
  const confirmLabels = { code: td.code, amount: td.amount, confirm: td.confirmWith };
  const vendorChoices = vendors.map((v) => ({ id: v.id, name: v.name }));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());

  const stat = (list: Claim[]) => {
    const used = list.filter((c) => c.status === "redeemed" && inPeriod(c.redeemed_at, period));
    return {
      codes: list.filter((c) => c.status !== "cancelled" && inPeriod(c.claimed_at, period)).length,
      used: used.length,
      sales: used.reduce((s, c) => s + Number(c.amount_egp ?? 0), 0),
      commission: used.reduce((s, c) => s + Number(c.commission_egp ?? 0), 0),
      owed: list.filter((c) => c.status === "redeemed" && !c.collected_at).reduce((s, c) => s + Number(c.commission_egp ?? 0), 0),
    };
  };

  return (
    <div className="space-y-6">
      <Link href="/offers" className="text-sm font-semibold text-accent hover:underline">› {t.offers.title}</Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">📊 {td.title}</h1>
          <p className="text-sm text-muted">{td.intro}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2">
            <label htmlFor="m" className="text-sm font-semibold">{td.period}</label>
            <select id="m" name="m" defaultValue={period} className="field w-auto py-1.5">
              <option value="all">{td.allTime}</option>
              {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
            </select>
            <button className="btn-ghost px-3 py-1.5 text-sm">↻</button>
          </form>
          <a href={`/offers/dashboard/export?m=${period}`} className="btn-ghost px-3 py-1.5 text-sm">⬇ {td.export}</a>
        </div>
      </header>

      {/* Numbers for the period */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {kpis.map((k) => (
          <div key={k.label} className={`card p-3 ${k.strong ? "border-accent" : ""}`}>
            <p className="text-xs font-semibold text-muted">{k.label}</p>
            <p className={`mt-1 text-lg font-extrabold ${k.strong ? "text-accent" : ""}`}>{k.value}</p>
          </div>
        ))}
      </section>

      {(followUps.length > 0 || disputes.length > 0) && (
        <section className="card space-y-3 border-amber-300 dark:border-amber-800">
          {followUps.length > 0 && (
            <>
              <h2 className="text-lg font-extrabold">⚠️ {td.followUp} ({num(followUps.length)})</h2>
              <p className="text-sm text-muted">{td.followUpIntro}</p>
              <ul className="divide-y divide-border">
                {followUps.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 text-sm">
                    <span className="font-mono font-bold" dir="ltr">{c.code}</span>
                    <span className="min-w-0 flex-1" dir="auto">{offerById.get(c.offer_id)?.title} · {vendorOf(c)?.name} · {c.member?.full_name ?? "—"}</span>
                    <span className="text-muted">{c.member_amount_egp ? td.memberSays(egp(c.member_amount_egp)) : td.memberSaysNoAmount}</span>
                    <ConfirmCode code={c.code} amount={c.member_amount_egp} labels={confirmLabels} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {disputes.length > 0 && (
            <>
              <h2 className="text-lg font-extrabold">❓ {td.disputes} ({num(disputes.length)})</h2>
              <ul className="divide-y divide-border">
                {disputes.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 text-sm">
                    <span className="font-mono font-bold" dir="ltr">{c.code}</span>
                    <span className="min-w-0 flex-1" dir="auto">{offerById.get(c.offer_id)?.title} · {vendorOf(c)?.name} · {c.member?.full_name ?? "—"}</span>
                    <span>{td.egp(egp(c.amount_egp))}</span>
                    <form action={undoUse}>
                      <input type="hidden" name="claim_id" value={c.id} />
                      <button className="btn-ghost px-3 py-1.5 text-sm text-danger">{td.undo}</button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <section className="card space-y-2">
        <h2 className="font-extrabold">✅ {td.confirmCode}</h2>
        <p className="text-sm text-muted">{td.confirmCodeHint}</p>
        <ConfirmCode labels={{ ...confirmLabels, confirm: td.confirmWith }} />
      </section>

      {/* Merchants who registered on the portal and wait for Iman */}
      {requests.length > 0 && (
        <section className="card space-y-3 border-amber-300 dark:border-amber-800">
          <h2 className="text-lg font-extrabold">🏪 {td.requests} ({num(requests.length)})</h2>
          <ul className="divide-y divide-border">
            {requests.map((r) => (
              <li key={`${r.vendor_id}-${r.user_id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-bold" dir="auto">
                    {r.vendor_name}
                    <span className="ms-2 rounded-full bg-background px-2 py-0.5 text-xs font-semibold text-muted">
                      {r.vendor_status === "pending" ? td.requestNew : td.requestJoin}
                    </span>
                  </p>
                  <p className="text-muted">
                    {[r.category, r.address].filter(Boolean).map((x) => <span key={x}><span dir="auto">{x}</span> · </span>)}
                    {r.phone && <><span dir="ltr">{r.phone}</span> · </>}
                    <span dir="auto">{r.person_name}</span>
                    {r.person_phone && <> · <span dir="ltr">{r.person_phone}</span></>}
                    {" "}· {formatDate(r.created_at, lang, true)}
                  </p>
                </div>
                {(["yes", "no"] as const).map((a) => (
                  <form key={a} action={decideMerchant}>
                    <input type="hidden" name="vendor_id" value={r.vendor_id} />
                    <input type="hidden" name="user_id" value={r.user_id} />
                    <input type="hidden" name="approve" value={a} />
                    <button className={a === "yes" ? "btn px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm text-danger"}>
                      {a === "yes" ? td.approve : td.reject}
                    </button>
                  </form>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Vendors: what each owes, their merchant accounts, and collecting */}
      <section className="card space-y-3">
        <h2 className="text-lg font-extrabold">🏪 {td.vendors}</h2>
        {vendors.length === 0 && <p className="text-sm text-muted">{td.noVendors}</p>}
        <ul className="divide-y divide-border">
          {vendors.map((v) => {
            const s = stat(claimsOf((c) => offerById.get(c.offer_id)?.vendor_id === v.id));
            const onPortal = members.filter((m) => m.vendor_id === v.id && m.status === "active").length;
            const invite = td.inviteMessage(v.name, `${proto}://${host}/merchant/register`, v.join_code);
            return (
              <li key={v.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={`font-bold ${v.active ? "" : "text-muted line-through"}`} dir="auto">{v.name}</span>
                  {v.status !== "approved" && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[v.status === "pending" ? "pending" : "rejected"]}`}>
                      {v.status === "pending" ? td.businessPending : td.businessRejected}
                    </span>
                  )}
                  <span className="text-sm text-muted">{formatEgp(v.commission_pct, lang)}%</span>
                  {v.phone && <span className="text-sm text-muted" dir="ltr">{v.phone}</span>}
                  <span className="ms-auto text-sm">
                    {td.colCodes} {num(s.codes)} · {td.colUsed} {num(s.used)} · {td.colSales} {egp(s.sales)} · {td.colCommission} <b>{egp(s.commission)}</b>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {s.owed > 0 ? (
                    <form action={markCollected}>
                      <input type="hidden" name="vendor_id" value={v.id} />
                      <button className="btn px-3 py-1.5 text-sm">💵 {td.markCollected(egp(s.owed))}</button>
                    </form>
                  ) : (
                    <span className="text-sm text-muted">{td.nothingToCollect}</span>
                  )}
                  <span className="text-sm text-muted">{onPortal > 0 ? td.accounts(onPortal) : td.noAccount}</span>
                  <span className="text-sm">
                    {td.joinCode}: <span className="font-mono font-bold tracking-widest" dir="ltr">{v.join_code}</span>
                  </span>
                  <CopyButton value={invite} label={`📋 ${td.copy}`} done={td.copied} />
                  {v.phone && (
                    <a
                      className="btn-ghost px-3 py-1.5 text-sm" target="_blank" rel="noopener noreferrer"
                      href={`https://wa.me/${v.phone.replace(/\D/g, "")}?text=${encodeURIComponent(invite)}`}
                    >
                      💬 {td.inviteWhatsApp}
                    </a>
                  )}
                </div>
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-accent">✏️ {td.edit}</summary>
                  <VendorEditor initial={v} labels={vendorLabels} />
                  <form action={newVendorJoinCode} className="mt-2">
                    <input type="hidden" name="vendor_id" value={v.id} />
                    <button className="text-sm font-semibold text-danger hover:underline">↻ {t.offers.merchant.newCode}</button>
                  </form>
                </details>
              </li>
            );
          })}
        </ul>
        <details className="rounded-xl border border-dashed border-border p-3">
          <summary className="cursor-pointer font-bold text-accent">＋ {td.addVendor}</summary>
          <VendorEditor initial={{ name: "", phone: null, commission_pct: 10, notes: null, active: true }} labels={vendorLabels} />
        </details>
      </section>

      {/* Offers */}
      <section className="card space-y-3">
        <h2 className="text-lg font-extrabold">🏷️ {td.offers}</h2>
        <ul className="divide-y divide-border">
          {offers.map((o) => {
            const s = stat(claimsOf((c) => c.offer_id === o.id));
            const v = vendorById.get(o.vendor_id);
            const where = o.community_ids.length === 0 ? td.fAllCommunities : o.community_ids.map((id) => communityName.get(id) ?? "?").join("، ");
            return (
              <li key={o.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="rounded-lg bg-accent-soft px-2 py-0.5 text-sm font-bold text-accent" dir="auto">{o.discount_label}</span>
                  <span className="font-bold" dir="auto">{o.title}</span>
                  <span className="text-sm text-muted" dir="auto">· {v?.name}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[o.status]}`}>{td.status[o.status]}</span>
                  {o.proposed_by && <span className="text-xs text-muted">· {td.proposedTag}</span>}
                </div>
                <p className="text-xs text-muted">
                  <span dir="auto">{where}</span> · {formatDate(`${o.starts_on}T12:00:00Z`, lang, true)}
                  {o.ends_on && <> – {formatDate(`${o.ends_on}T12:00:00Z`, lang, true)}</>}
                  {" "}· {formatEgp(o.commission_pct ?? v?.commission_pct ?? 0, lang)}%
                </p>
                <p className="text-sm">
                  {td.colCodes} {num(s.codes)} · {td.colUsed} {num(s.used)} · {td.colSales} {egp(s.sales)} · {td.colCommission} <b>{egp(s.commission)}</b>
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  {(o.status === "pending" ? (["active", "rejected"] as const) : (["active", "paused", "ended"] as const)).filter((st) => st !== o.status).map((st) => (
                    <form key={st} action={setOfferStatus}>
                      <input type="hidden" name="id" value={o.id} />
                      <input type="hidden" name="status" value={st} />
                      <button className="text-sm font-semibold text-accent hover:underline">→ {td.status[st]}</button>
                    </form>
                  ))}
                </div>
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-accent">✏️ {td.edit}</summary>
                  <OfferEditor initial={o} labels={offerLabels} vendors={vendorChoices} communities={communities} />
                </details>
              </li>
            );
          })}
        </ul>
        <details className="rounded-xl border border-dashed border-border p-3">
          <summary className="cursor-pointer font-bold text-accent">＋ {td.addOffer}</summary>
          {vendors.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{td.noVendors}</p>
          ) : (
            <OfferEditor
              initial={{
                vendor_id: vendors[0].id, title: "", discount_label: "", details: null, terms: null, community_ids: [],
                starts_on: today, ends_on: null, commission_pct: null, max_per_member: 1, max_total: null, status: "active",
              }}
              labels={offerLabels} vendors={vendorChoices} communities={communities}
            />
          )}
        </details>
      </section>

      {/* Every use in the period */}
      <section className="card">
        <h2 className="mb-3 text-lg font-extrabold">🧾 {td.uses}</h2>
        {uses.length === 0 ? (
          <p className="text-sm text-muted">{td.noUses}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                {uses.map((c) => (
                  <tr key={c.id}>
                    <td className="whitespace-nowrap py-2 pe-3 text-muted">{formatDate(c.redeemed_at!, lang, true)}</td>
                    <td className="whitespace-nowrap py-2 pe-3 font-mono font-bold" dir="ltr">{c.code}</td>
                    <td className="py-2 pe-3" dir="auto">{offerById.get(c.offer_id)?.title} · {vendorOf(c)?.name}</td>
                    <td className="py-2 pe-3" dir="auto">{c.member?.full_name ?? "—"}{c.community_id && communityName.get(c.community_id) ? ` · ${communityName.get(c.community_id)}` : ""}</td>
                    <td className="whitespace-nowrap py-2 pe-3">{td.egp(egp(c.amount_egp))}</td>
                    <td className="whitespace-nowrap py-2 pe-3 font-bold">{egp(c.commission_egp)}</td>
                    <td className="whitespace-nowrap py-2 pe-3 text-xs text-muted">
                      {c.confirmed_by === "admin" ? td.byAdmin : td.byVendor}
                      {c.collected_at && <> · ✓ {td.collectedTag}</>}
                    </td>
                    <td className="py-2">
                      {!c.collected_at && (
                        <form action={undoUse}>
                          <input type="hidden" name="claim_id" value={c.id} />
                          <button className="text-xs font-semibold text-danger hover:underline">{td.undo}</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

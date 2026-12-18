import type { SupabaseClient } from "@supabase/supabase-js";

export type Vendor = {
  id: string; name: string; phone: string | null; commission_pct: number; token: string; notes: string | null; active: boolean;
};
export type OfferRow = {
  id: string; vendor_id: string; title: string; discount_label: string; details: string | null; terms: string | null;
  community_ids: string[]; starts_on: string; ends_on: string | null; commission_pct: number | null;
  max_per_member: number; max_total: number | null; status: "active" | "paused" | "ended";
};
export type Claim = {
  id: string; offer_id: string; user_id: string | null; community_id: string | null; code: string;
  status: "claimed" | "redeemed" | "cancelled"; claimed_at: string; redeemed_at: string | null;
  amount_egp: number | null; commission_pct: number | null; commission_egp: number | null; confirmed_by: "vendor" | "admin" | null;
  member_report: "used" | "not_used" | null; member_amount_egp: number | null; collected_at: string | null;
  member: { full_name: string } | null;
};

/** Everything the dashboard needs. Platform admins read all rows (RLS). */
export async function loadOffersData(supabase: SupabaseClient) {
  const [{ data: vendors }, { data: offers }, { data: claims }, { data: communities }] = await Promise.all([
    supabase.from("offer_vendors").select("id, name, phone, commission_pct, token, notes, active").order("name").returns<Vendor[]>(),
    supabase.from("offers").select("id, vendor_id, title, discount_label, details, terms, community_ids, starts_on, ends_on, commission_pct, max_per_member, max_total, status")
      .order("created_at", { ascending: false }).returns<OfferRow[]>(),
    supabase.from("offer_claims")
      .select("id, offer_id, user_id, community_id, code, status, claimed_at, redeemed_at, amount_egp, commission_pct, commission_egp, confirmed_by, member_report, member_amount_egp, collected_at, member:profiles(full_name)")
      .order("claimed_at", { ascending: false }).limit(10000).returns<Claim[]>(),
    supabase.rpc("offer_community_choices"),
  ]);
  return { vendors: vendors ?? [], offers: offers ?? [], claims: claims ?? [], communities: (communities ?? []) as { id: string; name: string; kind: string }[] };
}

/** "2026-12" for a timestamp, in Cairo time. */
export function cairoMonth(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit" }).format(new Date(iso)).slice(0, 7);
}

export const inPeriod = (iso: string | null, period: string) => Boolean(iso) && (period === "all" || cairoMonth(iso!) === period);

export function totals(claims: Claim[], period: string) {
  const codes = claims.filter((c) => c.status !== "cancelled" && inPeriod(c.claimed_at, period)).length;
  const used = claims.filter((c) => c.status === "redeemed" && inPeriod(c.redeemed_at, period));
  const sum = (list: Claim[], k: "amount_egp" | "commission_egp") => list.reduce((s, c) => s + Number(c[k] ?? 0), 0);
  return {
    codes,
    used: used.length,
    sales: sum(used, "amount_egp"),
    commission: sum(used, "commission_egp"),
    collected: sum(used.filter((c) => c.collected_at), "commission_egp"),
    // What vendors owe now, whatever the period.
    outstanding: sum(claims.filter((c) => c.status === "redeemed" && !c.collected_at), "commission_egp"),
  };
}

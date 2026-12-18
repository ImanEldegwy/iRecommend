"use server";

import { revalidatePath } from "next/cache";
import { getBaseDict } from "@/lib/i18n";
import { parseAmount } from "@/lib/money";
import { normalizeEgyptPhone, text } from "@/lib/validation";
import { requirePlatformAdmin } from "./admin";

export type DashState = { error?: string; ok?: boolean; message?: string } | undefined;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ["pending", "active", "paused", "ended", "rejected"];

function refresh() {
  revalidatePath("/offers/dashboard");
  revalidatePath("/offers");
}

function pct(raw: string): number | null {
  const n = parseAmount(raw);
  return n !== null && n <= 100 ? n : raw.trim() === "0" ? 0 : null;
}

export async function saveVendor(_prev: DashState, form: FormData): Promise<DashState> {
  const [{ supabase }, { t }] = await Promise.all([requirePlatformAdmin(), getBaseDict()]);
  const id = text(form, "id");
  const rawPhone = text(form, "phone");
  const row = {
    name: text(form, "name").slice(0, 100),
    phone: rawPhone ? normalizeEgyptPhone(rawPhone) : null,
    commission_pct: pct(text(form, "commission_pct")) ?? 10,
    notes: text(form, "notes").slice(0, 500) || null,
    active: id ? form.get("active") === "on" : true,
  };
  if (row.name.length < 2) return { error: t.offers.dash.errorVendor };
  if (rawPhone && !row.phone) return { error: t.providerHelp.invalidPhone };
  const { error } = id ? await supabase.from("offer_vendors").update(row).eq("id", id) : await supabase.from("offer_vendors").insert(row);
  if (error) return { error: t.errors.generic };
  refresh();
  return { ok: true };
}

export async function saveOffer(_prev: DashState, form: FormData): Promise<DashState> {
  const [{ supabase }, { t }] = await Promise.all([requirePlatformAdmin(), getBaseDict()]);
  const id = text(form, "id");
  const startsOn = text(form, "starts_on");
  const endsOn = text(form, "ends_on");
  const rate = text(form, "commission_pct");
  const perMember = Number(text(form, "max_per_member")) || 1;
  const maxTotal = Number(text(form, "max_total"));
  const status = text(form, "status");
  const communities = form.getAll("community_ids").map(String).filter((c) => /^[0-9a-f-]{36}$/.test(c));
  const row = {
    vendor_id: text(form, "vendor_id"),
    title: text(form, "title").slice(0, 120),
    discount_label: text(form, "discount_label").slice(0, 40),
    details: text(form, "details").slice(0, 1000) || null,
    terms: text(form, "terms").slice(0, 500) || null,
    community_ids: form.get("all_communities") === "on" ? [] : communities,
    ...(DAY.test(startsOn) ? { starts_on: startsOn } : {}),
    ends_on: DAY.test(endsOn) && (!DAY.test(startsOn) || endsOn >= startsOn) ? endsOn : null,
    commission_pct: rate ? pct(rate) : null,
    max_per_member: Math.min(50, Math.max(1, Math.round(perMember))),
    max_total: Number.isFinite(maxTotal) && maxTotal >= 1 ? Math.round(maxTotal) : null,
    status: STATUSES.includes(status) ? status : "active",
  };
  if (row.title.length < 3 || !row.discount_label || !row.vendor_id) return { error: t.offers.dash.errorOffer };
  const { error } = id ? await supabase.from("offers").update(row).eq("id", id) : await supabase.from("offers").insert(row);
  if (error) return { error: t.errors.generic };
  refresh();
  return { ok: true };
}

export async function setOfferStatus(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const status = text(form, "status");
  if (!STATUSES.includes(status)) return;
  await supabase.from("offers").update({ status }).eq("id", text(form, "id"));
  refresh();
}

/** Confirm a code by hand (the vendor called), from the form or a follow-up row. */
export async function confirmCodeAsAdmin(_prev: DashState, form: FormData): Promise<DashState> {
  const [{ supabase }, { t }] = await Promise.all([requirePlatformAdmin(), getBaseDict()]);
  const td = t.offers.dash;
  const amount = parseAmount(text(form, "amount"));
  if (amount === null) return { error: t.offers.errors.invalid_amount };
  const { error } = await supabase.rpc("admin_redeem_offer_code", { p_code: text(form, "code"), p_amount: amount });
  if (error) {
    const m = error.message;
    return { error: m.includes("code_not_found") ? td.errorCode : m.includes("already_used") ? td.errorUsed : m.includes("code_cancelled") ? td.errorCancelled : t.errors.generic };
  }
  refresh();
  return { ok: true, message: td.confirmed };
}

export async function undoUse(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  await supabase.rpc("admin_undo_offer_use", { p_claim_id: text(form, "claim_id") });
  refresh();
}

export async function markCollected(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  await supabase.rpc("mark_offer_commission_collected", { p_vendor_id: text(form, "vendor_id") });
  refresh();
}

/** A new merchant join code: the old one stops working, people already on the portal stay. */
export async function newVendorJoinCode(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  await supabase.rpc("merchant_new_join_code", { p_vendor_id: text(form, "vendor_id") });
  refresh();
}

/** Approve or turn down a merchant who registered (and their business, if it's new). */
export async function decideMerchant(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  await supabase.rpc("admin_decide_merchant", {
    p_vendor_id: text(form, "vendor_id"), p_user_id: text(form, "user_id"), p_approve: text(form, "approve") === "yes",
  });
  refresh();
  revalidatePath("/merchant");
}

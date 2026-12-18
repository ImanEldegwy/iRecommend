"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLogin } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { LEGAL_VERSION } from "@/lib/legal";
import { BETA } from "@/lib/beta";
import { formatEgp, parseAmount } from "@/lib/money";
import { checkCodeWith, errorText, type CodeState } from "./check";
import { normalizeEgyptMobile, normalizeEgyptPhone, text } from "@/lib/validation";

export type { CodeState };
export type MerchantState = { error?: string; ok?: boolean; message?: string } | undefined;
const codeOf = (form: FormData) => {
  const raw = String(form.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `LM-${raw.startsWith("LM") ? raw.slice(2) : raw}`.slice(0, 12);
};

/** First step for someone new to El Lamma: their name, mobile and agreement to the terms. */
export async function saveMerchantProfile(_prev: MerchantState, form: FormData): Promise<MerchantState> {
  const [{ supabase, userId, profile }, { t }] = await Promise.all([requireLogin({ skipConsent: true }), getDict()]);
  if (profile) redirect("/merchant/register");
  const fullName = text(form, "full_name").slice(0, 100);
  const phone = normalizeEgyptMobile(text(form, "phone"));
  if (fullName.length < 2) return { error: t.errors.required };
  if (!phone) return { error: t.errors.phone };
  if (text(form, "consent") !== "yes") return { error: t.privacy.consentRequired };
  if (BETA && text(form, "beta") !== "yes") return { error: t.privacy.betaRequired };
  const { error } = await supabase.from("profiles").insert({
    id: userId, full_name: fullName, phone, consented_at: new Date().toISOString(), consent_version: LEGAL_VERSION,
  });
  if (error) return { error: t.errors.generic };
  redirect("/merchant/register");
}

export async function registerMerchant(_prev: MerchantState, form: FormData): Promise<MerchantState> {
  const [{ supabase }, { t }] = await Promise.all([requireLogin(), getDict()]);
  const rawPhone = text(form, "phone");
  const phone = rawPhone ? normalizeEgyptPhone(rawPhone) : null;
  if (rawPhone && !phone) return { error: t.errors.phone };
  const { data, error } = await supabase.rpc("register_merchant", {
    p_name: text(form, "name").slice(0, 100),
    p_phone: phone,
    p_category: text(form, "category").slice(0, 60),
    p_address: text(form, "address").slice(0, 200),
  });
  if (error) return { error: errorText(error.message, t) };
  redirect(`/merchant?v=${data}`);
}

export async function joinMerchant(_prev: MerchantState, form: FormData): Promise<MerchantState> {
  const [{ supabase }, { t }] = await Promise.all([requireLogin(), getDict()]);
  const { data, error } = await supabase.rpc("join_merchant", { p_code: text(form, "code").replace(/\s/g, "").slice(0, 20) });
  if (error) return { error: errorText(error.message, t) };
  revalidatePath("/merchant");
  return { ok: true, message: t.offers.merchant.joined(data as string) };
}

/** Step 1 at the till: is the code for one of our offers, and can it still be used? */
export async function checkCode(_prev: CodeState, form: FormData): Promise<CodeState> {
  const [{ supabase }, { t, lang }] = await Promise.all([requireLogin(), getDict()]);
  return checkCodeWith(supabase, t, lang, text(form, "vendor_id"), codeOf(form));
}

/** Step 2: confirm with the bill after the discount. */
export async function confirmCode(_prev: CodeState, form: FormData): Promise<CodeState> {
  const [{ supabase }, { t, lang }] = await Promise.all([requireLogin(), getDict()]);
  const tv = t.offers.vendor;
  const code = codeOf(form);
  const amount = parseAmount(text(form, "amount"));
  if (amount === null) return { step: "checked", code, message: t.offers.errors.invalid_amount };
  const { data, error } = await supabase.rpc("merchant_redeem", { p_vendor_id: text(form, "vendor_id"), p_code: code, p_amount: amount });
  if (error) {
    const m = error.message;
    const message = m.includes("code_not_found") ? tv.notFound
      : m.includes("already_used") ? tv.used(formatDate(new Date().toISOString(), lang, true))
      : m.includes("code_cancelled") ? tv.cancelled
      : m.includes("offer_expired") ? tv.expired
      : m.includes("too_many") ? tv.tooMany
      : m.includes("invalid_amount") ? t.offers.errors.invalid_amount
      : errorText(m, t);
    return { step: "error", code, message };
  }
  revalidatePath("/merchant");
  return { step: "done", message: tv.done(formatEgp((data as { commission_egp: number }).commission_egp, lang)) };
}

export async function proposeOffer(_prev: MerchantState, form: FormData): Promise<MerchantState> {
  const [{ supabase }, { t }] = await Promise.all([requireLogin(), getDict()]);
  const title = text(form, "title").slice(0, 120);
  const discount = text(form, "discount_label").slice(0, 40);
  if (title.length < 3 || !discount) return { error: t.offers.dash.errorOffer };
  const ends = text(form, "ends_on");
  const { error } = await supabase.rpc("merchant_propose_offer", {
    p_vendor_id: text(form, "vendor_id"),
    p_title: title,
    p_discount: discount,
    p_details: text(form, "details").slice(0, 1000),
    p_terms: text(form, "terms").slice(0, 500),
    p_ends_on: /^\d{4}-\d{2}-\d{2}$/.test(ends) ? ends : null,
    p_max_per_member: Number(text(form, "max_per_member")) || 1,
  });
  if (error) return { error: errorText(error.message, t) };
  revalidatePath("/merchant");
  revalidatePath("/offers/dashboard");
  return { ok: true, message: t.offers.merchant.proposed };
}

export async function decideStaff(form: FormData) {
  const { supabase } = await requireLogin();
  await supabase.rpc("merchant_decide_staff", {
    p_vendor_id: text(form, "vendor_id"), p_user_id: text(form, "user_id"), p_approve: text(form, "approve") === "yes",
  });
  revalidatePath("/merchant");
}

export async function newJoinCode(form: FormData) {
  const { supabase } = await requireLogin();
  await supabase.rpc("merchant_new_join_code", { p_vendor_id: text(form, "vendor_id") });
  revalidatePath("/merchant");
  revalidatePath("/offers/dashboard");
}

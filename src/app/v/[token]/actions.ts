"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getDict, formatDate } from "@/lib/i18n";
import { formatEgp, parseAmount } from "@/lib/money";

export type VendorState =
  | { step: "checked"; code: string; message: string }
  | { step: "done"; message: string }
  | { step: "error"; code?: string; message: string }
  | undefined;

const tokenOf = (form: FormData) => String(form.get("token") ?? "").slice(0, 100);
const codeOf = (form: FormData) => {
  const raw = String(form.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = raw.startsWith("LM") ? raw.slice(2) : raw;
  return `LM-${body}`.slice(0, 12);
};

/** Step 1: is the code valid for this vendor, and which offer is it for? */
export async function checkCode(_prev: VendorState, form: FormData): Promise<VendorState> {
  const [{ t, lang }, supabase] = await Promise.all([getDict(), createClient()]);
  const tv = t.offers.vendor;
  const code = codeOf(form);
  const { data, error } = await supabase.rpc("vendor_check_code", { p_token: tokenOf(form), p_code: code });
  if (error) return { step: "error", message: error.message.includes("invalid_link") ? tv.invalid : t.errors.generic };
  const r = data as { found: boolean; status?: string; title?: string; discount_label?: string; redeemed_at?: string; expired?: boolean };
  if (!r.found) return { step: "error", code, message: tv.notFound };
  if (r.status === "redeemed") return { step: "error", code, message: tv.used(formatDate(r.redeemed_at!, lang, true)) };
  if (r.status === "cancelled") return { step: "error", code, message: tv.cancelled };
  if (r.expired) return { step: "error", code, message: tv.expired };
  return { step: "checked", code, message: tv.valid(r.title!, r.discount_label!) };
}

/** Step 2: confirm the code with the bill amount. */
export async function confirmCode(_prev: VendorState, form: FormData): Promise<VendorState> {
  const [{ t, lang }, supabase] = await Promise.all([getDict(), createClient()]);
  const tv = t.offers.vendor;
  const code = codeOf(form);
  const amount = parseAmount(String(form.get("amount") ?? ""));
  if (amount === null) return { step: "checked", code, message: t.offers.errors.invalid_amount };
  const token = tokenOf(form);
  const { data, error } = await supabase.rpc("vendor_redeem", { p_token: token, p_code: code, p_amount: amount });
  if (error) {
    const m = error.message;
    const message = m.includes("invalid_link") ? tv.invalid
      : m.includes("code_not_found") ? tv.notFound
      : m.includes("already_used") ? tv.used(formatDate(new Date().toISOString(), lang, true))
      : m.includes("code_cancelled") ? tv.cancelled
      : m.includes("offer_expired") ? tv.expired
      : m.includes("too_many") ? tv.tooMany
      : m.includes("invalid_amount") ? t.offers.errors.invalid_amount
      : t.errors.generic;
    return { step: "error", code, message };
  }
  revalidatePath(`/v/${token}`);
  return { step: "done", message: tv.done(formatEgp((data as { commission_egp: number }).commission_egp, lang)) };
}

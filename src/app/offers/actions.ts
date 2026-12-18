"use server";

import { revalidatePath } from "next/cache";
import { requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { parseAmount } from "@/lib/money";

export type OfferState = { error?: string; ok?: boolean; code?: string } | undefined;

const KNOWN = ["offer_unavailable", "limit_reached", "sold_out", "invalid_amount"] as const;

function errorText(message: string, t: Awaited<ReturnType<typeof getBaseDict>>["t"]) {
  const key = KNOWN.find((k) => message.includes(k));
  return key ? t.offers.errors[key] : t.errors.generic;
}

/** Get a code for an offer (or the unused one I already hold). */
export async function claimOffer(_prev: OfferState, form: FormData): Promise<OfferState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const { data, error } = await supabase.rpc("claim_offer", { p_offer_id: String(form.get("offer_id") ?? "") });
  if (error) return { error: errorText(error.message, t) };
  revalidatePath("/offers");
  return { ok: true, code: data as string };
}

/** Give back an unused code. */
export async function cancelCode(form: FormData) {
  const { supabase } = await requireVerified();
  await supabase.rpc("cancel_offer_code", { p_claim_id: String(form.get("claim_id") ?? "") });
  revalidatePath("/offers");
}

/** The member says they used the code (with the bill) or that they didn't. */
export async function reportUse(_prev: OfferState, form: FormData): Promise<OfferState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const used = form.get("used") === "yes";
  const raw = String(form.get("amount") ?? "").trim();
  const amount = used && raw ? parseAmount(raw) : null;
  if (used && raw && amount === null) return { error: t.offers.errors.invalid_amount };
  const { error } = await supabase.rpc("report_offer_use", { p_claim_id: String(form.get("claim_id") ?? ""), p_used: used, p_amount: amount });
  if (error) return { error: errorText(error.message, t) };
  revalidatePath("/offers");
  return { ok: true };
}

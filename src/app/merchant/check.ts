import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate, type Dict, type Lang } from "@/lib/i18n";

export type CodeState =
  | { step: "checked"; code: string; message: string }
  | { step: "done"; message: string }
  | { step: "error"; code?: string; message: string }
  | undefined;

const KNOWN = ["no_profile", "invalid_name", "too_many", "code_not_found", "not_allowed"] as const;
export function errorText(message: string, t: Dict) {
  const key = KNOWN.find((k) => message.includes(k));
  return key ? t.offers.merchant.errors[key] : t.errors.generic;
}

/** Is the code for one of this business's offers, and can it still be used? */
export async function checkCodeWith(
  supabase: SupabaseClient, t: Dict, lang: Lang, vendorId: string, code: string,
): Promise<CodeState> {
  const tv = t.offers.vendor;
  const { data, error } = await supabase.rpc("merchant_check_code", { p_vendor_id: vendorId, p_code: code });
  if (error) return { step: "error", code, message: errorText(error.message, t) };
  const r = data as { found: boolean; status?: string; title?: string; discount_label?: string; redeemed_at?: string; expired?: boolean };
  if (!r.found) return { step: "error", code, message: tv.notFound };
  if (r.status === "redeemed") return { step: "error", code, message: tv.used(formatDate(r.redeemed_at!, lang, true)) };
  if (r.status === "cancelled") return { step: "error", code, message: tv.cancelled };
  if (r.expired) return { step: "error", code, message: tv.expired };
  return { step: "checked", code, message: tv.valid(r.title!, r.discount_label!) };
}


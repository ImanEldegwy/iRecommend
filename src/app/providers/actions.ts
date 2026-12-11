"use server";

import { createClient } from "@/lib/supabase/server";
import { getDict } from "@/lib/i18n";

export type ProviderRequestState = { ok?: boolean; error?: string } | undefined;

const KINDS = ["correct", "remove", "review"] as const;

/** A request from someone listed on El Lamma. No account needed; the database checks the number and limits. */
export async function submitProviderRequest(_prev: ProviderRequestState, form: FormData): Promise<ProviderRequestState> {
  const { t } = await getDict();
  // Hidden field that people never fill in: anything in it means a bot.
  if (String(form.get("website") ?? "")) return { ok: true };
  const kind = String(form.get("kind") ?? "");
  if (!KINDS.includes(kind as (typeof KINDS)[number])) return { error: t.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_provider_request", {
    p_phone: String(form.get("phone") ?? "").slice(0, 30),
    p_name: String(form.get("name") ?? "").slice(0, 100),
    p_kind: kind,
    p_message: String(form.get("message") ?? "").slice(0, 1000),
  });
  if (error) {
    if (error.message.includes("invalid_phone")) return { error: t.providerHelp.invalidPhone };
    if (error.message.includes("too_many_requests")) return { error: t.providerHelp.tooMany };
    return { error: t.errors.generic };
  }
  return { ok: true };
}

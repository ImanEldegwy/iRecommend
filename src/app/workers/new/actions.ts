"use server";

import { redirect } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { normalizeEgyptPhone, text } from "@/lib/validation";

export type Similar = { id: string; name: string; phone: string; match: "phone" | "name" };
export type AddWorkerState = { error?: string; existingId?: string; existingName?: string; similar?: Similar[] } | undefined;

export async function addWorker(_prev: AddWorkerState, form: FormData): Promise<AddWorkerState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);

  const name = text(form, "name");
  const phone = normalizeEgyptPhone(text(form, "phone"));
  const tradeIds = form.getAll("trades").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (name.length < 2) return { error: t.errors.required };
  if (!phone) return { error: t.errors.anyPhone };
  if (tradeIds.length === 0) return { error: t.errors.trades };

  // Same phone = same worker. Point the owner to the existing profile instead of creating a duplicate.
  const { data: existing } = await supabase.from("workers").select("id, name").eq("phone", phone).is("merged_into", null).maybeSingle();
  if (existing) return { error: t.addWorker.duplicate, existingId: existing.id, existingName: existing.name };

  // A similar name (e.g. "أ. محمود السباك" vs "محمود السباك") may be the same person with another number.
  // Show them first; the member confirms it's someone new to go ahead.
  if (text(form, "confirm_new") !== "1") {
    const { data: similar } = await supabase.rpc("similar_workers", { p_name: name, p_phone: phone });
    if (similar && similar.length > 0) return { similar: similar as Similar[] };
  }

  const { data: worker, error } = await supabase
    .from("workers")
    .insert({ name, phone, created_by: userId })
    .select("id")
    .single();
  if (error || !worker) return { error: t.errors.generic };

  const { error: tradeError } = await supabase
    .from("worker_trades")
    .insert(tradeIds.map((trade_id) => ({ worker_id: worker.id, trade_id })));
  if (tradeError) return { error: t.errors.generic };

  redirect(`/workers/${worker.id}/review?trade=${tradeIds[0]}`);
}

export type Elsewhere = { name: string; tradeIds: number[]; message: string } | null;

/** While adding: is this number already recommended in other communities that share? Never says which. */
export async function lookupElsewhere(rawPhone: string): Promise<Elsewhere> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const phone = normalizeEgyptPhone(rawPhone);
  if (!phone) return null;
  const { data } = await supabase.rpc("provider_elsewhere", { p_phone: phone }).maybeSingle<{ name: string; trade_ids: number[]; community_count: number }>();
  return data ? { name: data.name, tradeIds: data.trade_ids ?? [], message: t.providers.elsewhere(data.community_count, data.name) } : null;
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { normalizeEgyptPhone, text } from "@/lib/validation";
import { readReview } from "@/lib/review-input";
import { removeMyOrphanFiles } from "@/lib/storage-cleanup";
import { chosenCommunities, shareReview } from "@/lib/share";
import { readLevels } from "@/lib/data";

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

  // The recommendation and its first review are saved together, or not at all.
  const read = readReview(form, userId, t);
  if ("error" in read) return { error: read.error };
  const r = read.review;
  const tradeId = tradeIds[0];
  const { data: workerId, error } = await supabase.rpc("add_worker_with_review", {
    p_name: name, p_phone: phone, p_trade_ids: tradeIds, p_trade_id: tradeId, p_job_date: r.job_date,
    p_rating_overall: r.rating_overall, p_rating_quality: r.rating_quality, p_rating_price: r.rating_price,
    p_rating_punctuality: r.rating_punctuality, p_rating_cleanliness: r.rating_cleanliness,
    p_price_level: r.price_level, p_amount_egp: r.amount_egp, p_description: r.description,
    p_would_hire_again: r.would_hire_again, p_photo_paths: r.paths, p_photo_hashes: r.hashes,
  });
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error?.message.includes("already listed")) return { error: t.addWorker.phoneTaken };
  if (error || !workerId) return { error: t.errors.generic };

  // Teachers: the grades and school systems they cover. Optional, so a failure here doesn't undo the recommendation.
  const { levels, curricula } = readLevels(form);
  if (levels.length || curricula.length) {
    await supabase.rpc("set_worker_levels", { p_worker_id: workerId, p_levels: levels, p_curricula: curricula });
  }

  // Also post the review in my other communities, if I ticked any.
  const to = await chosenCommunities(supabase, form);
  let shared = 0;
  if (to.length) {
    const { data: review } = await supabase
      .from("reviews").select("id").eq("worker_id", workerId).eq("author_id", userId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle<{ id: string }>();
    if (review) shared = await shareReview(supabase, userId, review.id, r.paths, r.hashes, to);
  }
  revalidatePath("/workers");
  await removeMyOrphanFiles(supabase);
  redirect(`/workers/${workerId}?trade=${tradeId}&posted=1${shared ? `&shared=${shared}` : ""}`);
}

export type Elsewhere = { name: string; tradeIds: number[]; message: string } | null;
export type PhoneLookup = { here: { id: string; name: string } | null; elsewhere: Elsewhere };

/**
 * While adding, as soon as the phone is typed: is this number already recommended here (then the member
 * reviews that one instead of filling the whole form), or in other communities that share (never says which)?
 */
export async function lookupPhone(rawPhone: string): Promise<PhoneLookup> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const phone = normalizeEgyptPhone(rawPhone);
  if (!phone) return { here: null, elsewhere: null };
  const [{ data: here }, { data }] = await Promise.all([
    supabase.from("workers").select("id, name").eq("phone", phone).is("merged_into", null).maybeSingle(),
    supabase.rpc("provider_elsewhere", { p_phone: phone }).maybeSingle<{ name: string; trade_ids: number[]; community_count: number }>(),
  ]);
  return {
    here: here ?? null,
    elsewhere: data ? { name: data.name, tradeIds: data.trade_ids ?? [], message: t.providers.elsewhere(data.community_count, data.name) } : null,
  };
}

/** Step one of adding: recommendations here with a similar name, so the member can pick one before writing a review. */
export async function findSimilar(name: string, rawPhone: string): Promise<Similar[]> {
  const { supabase } = await requireVerified();
  const phone = normalizeEgyptPhone(rawPhone);
  if (name.trim().length < 2 || !phone) return [];
  const { data } = await supabase.rpc("similar_workers", { p_name: name.trim(), p_phone: phone });
  return (data ?? []) as Similar[];
}

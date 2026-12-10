"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { readReview } from "@/lib/review-input";
import { removeMyOrphanFiles } from "@/lib/storage-cleanup";
import { chosenCommunities, shareReview } from "@/lib/share";

export type ReviewState = { error?: string } | undefined;

export async function createReview(workerId: string, _prev: ReviewState, form: FormData): Promise<ReviewState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);

  const tradeId = Number(form.get("trade_id"));
  if (!Number.isInteger(tradeId)) return { error: t.errors.required };
  const read = readReview(form, userId, t);
  if ("error" in read) return { error: read.error };
  const { paths, hashes, ...fields } = read.review;

  const { data: review, error } = await supabase
    .from("reviews")
    .insert({
      worker_id: workerId,
      author_id: userId,
      trade_id: tradeId,
      ...fields,
    })
    .select("id")
    .single();
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error || !review) return { error: t.errors.generic };

  // Photos are optional (Iman, 2026-12-10).
  const { error: photoError } = paths.length === 0 ? { error: null } : await supabase
    .from("review_photos")
    .insert(paths.map((path, i) => ({ review_id: review.id, path, sha256: hashes[i] })));
  if (photoError) {
    await supabase.from("reviews").delete().eq("id", review.id);
    return { error: t.errors.generic };
  }

  // A worker reviewed for a new trade gets that trade added to their profile.
  await supabase.from("worker_trades").upsert({ worker_id: workerId, trade_id: tradeId }, { ignoreDuplicates: true });

  const shared = await shareReview(supabase, userId, review.id, paths, hashes, await chosenCommunities(supabase, form));
  revalidatePath(`/workers/${workerId}`);
  await removeMyOrphanFiles(supabase);
  redirect(`/workers/${workerId}?trade=${tradeId}&posted=1${shared ? `&shared=${shared}` : ""}`);
}

"use server";

import { revalidatePath } from "next/cache";
import { requireVerified } from "@/lib/auth";

const UUID = /^[0-9a-f-]{36}$/;

/** Adds or removes a recommendation from the member's own trusted list. */
export async function toggleSaved(workerId: string, save: boolean) {
  if (!UUID.test(workerId)) return;
  const { supabase, userId } = await requireVerified();
  if (save) await supabase.from("saved_workers").upsert({ user_id: userId, worker_id: workerId }, { ignoreDuplicates: true });
  else await supabase.from("saved_workers").delete().eq("user_id", userId).eq("worker_id", workerId);
  revalidatePath("/workers/saved");
}

/** Marks a review helpful, or takes the vote back. Not allowed on your own review (the database refuses it). */
export async function toggleHelpful(reviewId: string, helpful: boolean, workerId: string) {
  if (!UUID.test(reviewId) || !UUID.test(workerId)) return;
  const { supabase, userId } = await requireVerified();
  if (helpful) await supabase.from("review_votes").upsert({ review_id: reviewId, user_id: userId }, { ignoreDuplicates: true });
  else await supabase.from("review_votes").delete().eq("review_id", reviewId).eq("user_id", userId);
  revalidatePath(`/workers/${workerId}`);
}

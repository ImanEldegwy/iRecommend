"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { text } from "@/lib/validation";

export async function decideOwner(form: FormData) {
  const { supabase } = await requireAdmin();
  const profileId = text(form, "profile_id");
  const approve = text(form, "decision") === "approve";
  const note = text(form, "note") || null;

  const { error } = await supabase.rpc("decide_owner", { p_profile_id: profileId, p_approve: approve, p_note: note });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export async function decideReview(form: FormData) {
  const { supabase } = await requireAdmin();
  const reviewId = text(form, "review_id");
  const approve = text(form, "decision") === "approve";
  const note = text(form, "note") || null;

  const { data: review } = await supabase.from("reviews").select("worker_id").eq("id", reviewId).maybeSingle();
  const { error } = await supabase.rpc("decide_review", { p_review_id: reviewId, p_approve: approve, p_note: note });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/workers");
  if (review) revalidatePath(`/workers/${review.worker_id}`);
}

export async function updateCommunity(form: FormData) {
  const { supabase, community } = await requireAdmin();
  const name = text(form, "name");
  if (name.length < 2) return;
  await supabase
    .from("communities")
    .update({ name, city: text(form, "city") || null, description: text(form, "description") || null })
    .eq("id", community.id);
  revalidatePath("/", "layout");
}

export async function newInviteLink() {
  const { supabase } = await requireAdmin();
  await supabase.rpc("new_invite_code");
  revalidatePath("/admin");
}

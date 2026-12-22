"use server";

import { revalidatePath } from "next/cache";
import { getDict } from "@/lib/i18n";
import { requireAdmin, THEMES, type Theme } from "@/lib/auth";
import { text } from "@/lib/validation";
import { COMMUNITY_KINDS, type CommunityKind } from "@/lib/places";

export async function decideOwner(form: FormData) {
  const { supabase } = await requireAdmin();
  const profileId = text(form, "profile_id");
  const approve = text(form, "decision") === "approve";
  const note = text(form, "note") || null;

  const { error } = await supabase.rpc("decide_owner", { p_profile_id: profileId, p_approve: approve, p_note: note });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

/** Approve several people waiting to join. Anyone who can't be approved (their unit is full) stays in the list. */
export async function approveOwners(ids: string[]): Promise<{ done?: string; error?: string }> {
  const [{ supabase }, { t }] = await Promise.all([requireAdmin(), getDict()]);
  const { data, error } = await supabase.rpc("approve_owners", { p_profile_ids: ids });
  if (error) return { error: t.errors.generic };
  const approved = Number(data ?? 0);
  revalidatePath("/admin");
  return {
    done: approved > 0 ? t.admin.approvedMany(approved) : undefined,
    error: approved < ids.length ? t.admin.approveSkipped(ids.length - approved) : undefined,
  };
}

export async function decideReview(form: FormData) {
  const { supabase } = await requireAdmin();
  const reviewId = text(form, "review_id");
  const approve = text(form, "decision") === "approve";
  // A quick reason (in the leader's language) goes before anything they typed.
  const { t } = await getDict();
  const quick = approve ? "" : (t.admin.rejectReasons[text(form, "reason")] ?? "");
  const note = [quick, text(form, "note")].filter(Boolean).join(" ").slice(0, 500) || null;

  const { data: review } = await supabase.from("reviews").select("worker_id").eq("id", reviewId).maybeSingle();
  const { error } = await supabase.rpc("decide_review", { p_review_id: reviewId, p_approve: approve, p_note: note });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/community");
  revalidatePath("/workers");
  if (review) revalidatePath(`/workers/${review.worker_id}`);
}

export async function updateCommunity(form: FormData) {
  const { supabase, community } = await requireAdmin();
  const name = text(form, "name");
  if (name.length < 2) return;
  const theme = text(form, "theme") as Theme;
  const kind = text(form, "kind") as CommunityKind;
  const { error } = await supabase
    .from("communities")
    .update({
      name,
      city: text(form, "city") || null,
      description: text(form, "description") || null,
      share_ratings: text(form, "share_ratings") === "1",
      ...(THEMES.includes(theme) ? { theme } : {}),
      ...(COMMUNITY_KINDS.includes(kind) ? { kind } : {}),
    })
    .eq("id", community.id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function newInviteLink() {
  const { supabase } = await requireAdmin();
  await supabase.rpc("new_invite_code");
  revalidatePath("/admin");
}

/** Suspend, reinstate or remove a member, or make them a leader / step them down. Logged in the audit log. */
export async function changeMember(form: FormData) {
  const { supabase } = await requireAdmin();
  const userId = text(form, "user_id");
  const action = text(form, "action");
  const { error } =
    action === "make_leader" || action === "step_down"
      ? await supabase.rpc("set_member_role", { p_user_id: userId, p_leader: action === "make_leader" })
      : await supabase.rpc("set_member_status", { p_user_id: userId, p_action: action, p_note: text(form, "note") || null });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

const REPORT_KINDS = ["question", "answer", "listing", "event", "review"];

/** A leader decides on a reported post: keep it (shown again) or hide it. Either way its reports are cleared. */
export async function resolveReport(form: FormData) {
  const { supabase } = await requireAdmin();
  const kind = text(form, "kind");
  if (!REPORT_KINDS.includes(kind)) throw new Error("Unknown kind");
  const { error } = await supabase.rpc("resolve_reports", {
    p_kind: kind,
    p_id: text(form, "id"),
    p_hide: text(form, "decision") === "hide",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

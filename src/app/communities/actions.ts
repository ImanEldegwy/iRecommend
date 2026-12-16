"use server";

import { redirect } from "next/navigation";
import { COMMUNITY_KINDS, MEMBER_TYPES, type CommunityKind, type MemberType } from "@/lib/places";
import { revalidatePath } from "next/cache";
import { requireLogin } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { normalizeEgyptMobile, text } from "@/lib/validation";
import { BETA, LEGAL_VERSION } from "@/lib/legal";

export type FormState = { error?: string } | undefined;

const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/** Accepts a bare code or a full invite link (…/join/abc123). */
function inviteCode(input: string) {
  const match = input.match(/join\/([A-Za-z0-9]+)/);
  return (match ? match[1] : input).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export async function goToInvite(form: FormData) {
  const code = inviteCode(text(form, "code"));
  if (code) redirect(`/join/${code}`);
}

export async function switchCommunity(form: FormData) {
  const { supabase, userId } = await requireLogin();
  await supabase.from("profiles").update({ current_community_id: text(form, "community_id") }).eq("id", userId);
  revalidatePath("/", "layout");
  redirect("/community");
}

/** Join with an invite code, or ask for a new community. Creates the profile first if needed. */
export async function saveMembership(_prev: FormState, form: FormData): Promise<FormState> {
  const { t } = await getBaseDict();
  const { supabase, userId, profile } = await requireLogin();
  const mode = text(form, "mode");
  const kind = text(form, "kind") as CommunityKind;
  if (!COMMUNITY_KINDS.includes(kind)) return { error: t.errors.generic };
  const memberType = text(form, "member_type") as MemberType;
  if (!MEMBER_TYPES[kind].includes(memberType)) return { error: t.errors.required };
  const building = text(form, "building");
  const unitNumber = text(form, "unit_number");
  const childName = memberType === "parent" ? text(form, "child_name") : "";
  // Compounds and neighborhoods need both parts of the address; schools need a child's name for parents.
  if (!building || (kind !== "school" && !unitNumber) || (memberType === "parent" && !childName)) {
    return { error: t.errors.required };
  }
  // A child's name is shared only with the guardian's consent (data protection regulations, children under 15).
  const guardianConsent = text(form, "guardian_consent") === "yes";
  if (childName && !guardianConsent) return { error: t.privacy.guardianRequired };

  if (!profile) {
    const fullName = text(form, "full_name");
    const phone = normalizeEgyptMobile(text(form, "phone"));
    if (!fullName) return { error: t.errors.required };
    if (!phone) return { error: t.errors.phone };
    if (text(form, "consent") !== "yes") return { error: t.privacy.consentRequired };
    if (BETA && text(form, "beta") !== "yes") return { error: t.privacy.betaRequired };
    const { error } = await supabase.from("profiles").insert({
      id: userId,
      full_name: fullName,
      phone,
      consented_at: new Date().toISOString(),
      consent_version: LEGAL_VERSION,
    });
    if (error) return { error: t.errors.generic };
  }

  if (mode === "create") {
    const name = text(form, "name");
    if (name.length < 2) return { error: t.errors.required };
    const { error } = await supabase.rpc("create_community", {
      p_name: name,
      p_city: text(form, "city"),
      p_description: text(form, "description"),
      p_building: building,
      p_unit_number: unitNumber,
      p_kind: kind,
      p_member_type: memberType,
      p_child_name: childName || null,
      p_guardian_consent: guardianConsent,
    });
    if (error) return { error: t.errors.generic };
  } else {
    // Optional proof of ownership, stored privately (only the owner and the community's leaders can read it).
    let proofPath: string | null = null;
    const proof = form.get("proof");
    if (proof instanceof File && proof.size > 0) {
      if (!PROOF_TYPES.includes(proof.type) || proof.size > 10 * 1024 * 1024) return { error: t.errors.generic };
      const ext = proof.type === "application/pdf" ? "pdf" : proof.type.split("/")[1];
      proofPath = `${userId}/proof-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("proofs").upload(proofPath, proof, { contentType: proof.type });
      if (error) return { error: t.errors.generic };
    }
    const { error } = await supabase.rpc("join_community", {
      p_code: text(form, "code"),
      p_building: building,
      p_unit_number: unitNumber,
      p_proof_path: proofPath,
      p_member_type: memberType,
      p_child_name: childName || null,
      p_guardian_consent: guardianConsent,
    });
    if (error) return { error: error.message.includes("suspended") ? t.communities.memberSuspended : t.communities.codeNotFound };
  }

  revalidatePath("/", "layout");
  redirect("/communities");
}

export async function decideCommunity(form: FormData) {
  const { supabase } = await requireLogin();
  const { error } = await supabase.rpc("decide_community", {
    p_community_id: text(form, "community_id"),
    p_approve: text(form, "decision") === "approve",
    p_note: text(form, "note") || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/communities");
}

/** Leave a community (or withdraw a request). The last leader must hand over first. */
export async function leaveCommunity(form: FormData) {
  const { supabase } = await requireLogin();
  const { error } = await supabase.rpc("leave_community", { p_community_id: text(form, "community_id") });
  if (error) redirect(error.message.includes("leader") ? "/communities?error=last_leader" : "/communities?error=generic");
  revalidatePath("/", "layout");
  redirect("/communities");
}

const MY_BUCKETS = ["review-photos", "proofs", "listing-photos", "event-photos"];

/**
 * Delete the account and everything in it. Files are removed first through the Storage API
 * (the database can't delete them), then the account itself, which takes all rows with it.
 */
export async function deleteAccount(form: FormData) {
  const { supabase, userId } = await requireLogin({ skipConsent: true });
  if (text(form, "confirm") !== "yes") redirect("/communities?error=generic");

  const { data: blocking } = await supabase.rpc("communities_needing_leader");
  if (blocking && blocking.length > 0) redirect("/communities?error=needs_leader");

  for (const bucket of MY_BUCKETS) {
    for (;;) {
      const { data: files } = await supabase.storage.from(bucket).list(userId, { limit: 100 });
      const paths = (files ?? []).filter((f) => f.id).map((f) => `${userId}/${f.name}`);
      if (paths.length === 0) break;
      const { data: removed } = await supabase.storage.from(bucket).remove(paths);
      if (!removed || removed.length === 0) break;
    }
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error) redirect(error.message.includes("leader") ? "/communities?error=needs_leader" : "/communities?error=generic");
  await supabase.auth.signOut();
  redirect("/login?deleted=1");
}

/** Platform admins: hide every listing of a provider's number while a request is checked, or show it again. */
export async function setProviderHidden(form: FormData) {
  const { supabase } = await requireLogin();
  const { error } = await supabase.rpc("set_provider_hidden", {
    p_request_id: text(form, "request_id"),
    p_hidden: text(form, "hidden") === "1",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/communities");
  revalidatePath("/workers");
}

export async function decideProviderRequest(form: FormData) {
  const { supabase } = await requireLogin();
  const status = text(form, "status");
  const { error } = await supabase.rpc("decide_provider_request", {
    p_request_id: text(form, "request_id"),
    p_status: status === "done" || status === "rejected" ? status : "open",
    p_note: text(form, "note") || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/communities");
}

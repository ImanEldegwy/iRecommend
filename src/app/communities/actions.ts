"use server";

import { redirect } from "next/navigation";
import { COMMUNITY_KINDS, MEMBER_TYPES, type CommunityKind, type MemberType } from "@/lib/places";
import { revalidatePath } from "next/cache";
import { requireLogin } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { normalizeEgyptMobile, text } from "@/lib/validation";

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
  redirect("/");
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

  if (!profile) {
    const fullName = text(form, "full_name");
    const phone = normalizeEgyptMobile(text(form, "phone"));
    if (!fullName) return { error: t.errors.required };
    if (!phone) return { error: t.errors.phone };
    const { error } = await supabase.from("profiles").insert({ id: userId, full_name: fullName, phone });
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
    });
    if (error) return { error: t.communities.codeNotFound };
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

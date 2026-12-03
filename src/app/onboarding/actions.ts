"use server";

import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { normalizeEgyptMobile, text } from "@/lib/validation";

export type FormState = { error?: string } | undefined;

const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export async function submitOnboarding(_prev: FormState, form: FormData): Promise<FormState> {
  const { t } = await getDict();
  const { supabase, userId, profile } = await getViewer();
  if (!userId) redirect("/login");
  if (profile && profile.status !== "rejected") redirect("/onboarding");

  const fullName = text(form, "full_name");
  const building = text(form, "building");
  const unitNumber = text(form, "unit_number");
  const phone = normalizeEgyptMobile(text(form, "phone"));
  if (!fullName || !building || !unitNumber) return { error: t.errors.required };
  if (!phone) return { error: t.errors.phone };

  // Optional proof of ownership, stored privately (only the owner and admins can read it).
  let proofPath: string | null = null;
  const proof = form.get("proof");
  if (proof instanceof File && proof.size > 0) {
    if (!PROOF_TYPES.includes(proof.type) || proof.size > 10 * 1024 * 1024) return { error: t.errors.generic };
    const ext = proof.type === "application/pdf" ? "pdf" : proof.type.split("/")[1];
    proofPath = `${userId}/proof-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("proofs").upload(proofPath, proof, { contentType: proof.type });
    if (error) return { error: t.errors.generic };
  }

  if (!profile) {
    const { error } = await supabase
      .from("profiles")
      .insert({ id: userId, full_name: fullName, phone, building, unit_number: unitNumber });
    if (error) return { error: t.errors.generic };
    const { error: reqError } = await supabase
      .from("verification_requests")
      .insert({ profile_id: userId, proof_path: proofPath });
    if (reqError) return { error: t.errors.generic };
  } else {
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, phone, building, unit_number: unitNumber })
      .eq("id", userId);
    if (error) return { error: t.errors.generic };
    const { error: rpcError } = await supabase.rpc("resubmit_verification", { p_proof_path: proofPath });
    if (rpcError) return { error: t.errors.generic };
  }

  redirect("/onboarding");
}

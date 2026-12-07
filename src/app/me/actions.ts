"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { normalizeEgyptMobile, text } from "@/lib/validation";

/** A member updates their name, phone and place in the open community. */
export async function updateMyDetails(form: FormData) {
  const { supabase, userId } = await requireVerified();
  const fullName = text(form, "full_name").slice(0, 100);
  const phone = normalizeEgyptMobile(text(form, "phone"));
  if (fullName.length < 2) redirect("/me?error=name#details");
  if (!phone) redirect("/me?error=phone#details");
  const { error: profileError } = await supabase.from("profiles").update({ full_name: fullName, phone }).eq("id", userId);
  if (profileError) redirect("/me?error=generic#details");
  const memberType = text(form, "member_type") || null;
  const { error } = await supabase.rpc("update_my_membership", {
    p_building: text(form, "building"),
    p_unit_number: text(form, "unit_number"),
    p_member_type: memberType,
    p_child_name: memberType === "parent" ? text(form, "child_name") : null,
    p_guardian_consent: text(form, "guardian_consent") === "yes",
  });
  if (error) {
    const code = error.message.includes("guardian") ? "guardian" : error.message.includes("Unit") ? "unit" : "generic";
    redirect(`/me?error=${code}#details`);
  }
  revalidatePath("/", "layout");
  redirect("/me?saved=1#details");
}

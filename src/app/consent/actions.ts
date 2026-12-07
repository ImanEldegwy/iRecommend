"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireLogin } from "@/lib/auth";
import { BETA, LEGAL_VERSION } from "@/lib/legal";

export async function acceptTerms(form: FormData) {
  // The checkboxes are required in the page too; this catches a form sent without them.
  if (form.get("consent") !== "yes" || (BETA && form.get("beta") !== "yes")) redirect("/consent?missing=1");
  const { supabase } = await requireLogin({ skipConsent: true });
  const { error } = await supabase.rpc("accept_terms", { p_version: LEGAL_VERSION });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/");
}

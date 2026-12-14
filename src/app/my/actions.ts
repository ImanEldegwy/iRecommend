"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireLogin } from "@/lib/auth";
import { text } from "@/lib/validation";

/** Opens another of the person's communities and goes straight to a page in it (a recommendation, an event). */
export async function openInCommunity(form: FormData) {
  const { supabase, userId } = await requireLogin();
  const next = text(form, "next");
  // Only pages inside the app.
  const target = /^\/[a-z0-9/_-]*$/i.test(next) && !next.startsWith("//") ? next : "/community";
  // current_community() only honors a community where the person is a verified member, so a wrong id opens nothing.
  await supabase.from("profiles").update({ current_community_id: text(form, "community_id") }).eq("id", userId);
  revalidatePath("/", "layout");
  redirect(target);
}

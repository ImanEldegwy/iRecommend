"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function setLanguage(formData: FormData) {
  const lang = formData.get("lang") === "en" ? "en" : "ar";
  (await cookies()).set("lang", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) {
    await supabase.from("profiles").update({ lang }).eq("id", data.claims.sub);
  }
  revalidatePath("/", "layout");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Bigger text for anyone who finds the app hard to read; remembered on this device. */
export async function setTextSize(formData: FormData) {
  const size = String(formData.get("size"));
  const value = size === "lg" || size === "xl" ? size : "md";
  (await cookies()).set("textsize", value, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

/**
 * The community open right now, read fresh from the database. The header and theme come from the root
 * layout, which the browser keeps across page changes; if the person switched community in another tab
 * or on another device, CommunitySync compares the two and reloads so the header matches the content.
 */
export async function openCommunityId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return null;
  const { data: community } = await supabase.rpc("open_community").maybeSingle<{ id: string }>();
  return community?.id ?? null;
}

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ProfileStatus = "pending" | "verified" | "rejected" | "former" | "suspended";

export type Profile = {
  id: string;
  full_name: string;
  phone: string;
  building: string;
  unit_number: string;
  role: "owner" | "admin";
  status: ProfileStatus;
  lang: "ar" | "en";
};

/** The signed-in user and their profile (null profile = hasn't finished sign-up yet). */
export async function getViewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { supabase, userId: null, email: null, profile: null };

  // Phone and unit number are private columns, so the owner reads their own row through my_profile().
  const { data: profile } = await supabase.rpc("my_profile").maybeSingle<Profile>();

  return { supabase, userId, email: (data?.claims?.email as string | undefined) ?? null, profile };
}

export function canUseApp(profile: Profile | null) {
  return Boolean(profile && (profile.role === "admin" || profile.status === "verified"));
}

/** Use at the top of every page and action that needs a verified owner. */
export async function requireVerified() {
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  if (!canUseApp(viewer.profile)) redirect("/onboarding");
  return viewer as typeof viewer & { userId: string; profile: Profile };
}

export async function requireAdmin() {
  const viewer = await requireVerified();
  if (viewer.profile.role !== "admin") redirect("/");
  return viewer;
}

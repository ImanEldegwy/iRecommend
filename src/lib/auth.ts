import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CommunityKind } from "@/lib/places";

export type Theme = "classic" | "crimson" | "sage";
export const THEMES: Theme[] = ["classic", "crimson", "sage"];

export type MemberStatus = "pending" | "verified" | "rejected" | "former" | "suspended";

export type Profile = {
  id: string;
  full_name: string;
  phone: string;
  /** "admin" = platform admin: approves new communities. */
  role: "owner" | "admin";
  lang: "ar" | "en";
  current_community_id: string | null;
};

/** The community the person has open, with their membership in it. */
export type Community = {
  id: string;
  name: string;
  role: "member" | "leader";
  building: string;
  unit_number: string;
  status: MemberStatus;
  theme: Theme;
  kind: CommunityKind;
  member_type: string | null;
  child_name: string | null;
};

/** The signed-in user, their profile (null = hasn't finished sign-up) and their open community. */
export async function getViewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { supabase, userId: null, email: null, profile: null, community: null };

  // Phone is private, so the owner reads their own row through my_profile().
  const { data: profile } = await supabase.rpc("my_profile").maybeSingle<Profile>();
  // Opens the first usable community if none is open yet.
  const { data: community } = profile
    ? await supabase.rpc("open_community").maybeSingle<Community>()
    : { data: null };

  return { supabase, userId, email: (data?.claims?.email as string | undefined) ?? null, profile, community };
}

export function canUseApp(community: Community | null) {
  return Boolean(community && community.status === "verified");
}

/** Signed in, any stage of sign-up. */
export async function requireLogin() {
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  return viewer as typeof viewer & { userId: string };
}

/** Use at the top of every page and action that needs a verified member of the open community. */
export async function requireVerified() {
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  if (!viewer.profile || !viewer.community || !canUseApp(viewer.community)) redirect("/communities");
  return { ...viewer, userId: viewer.userId, profile: viewer.profile, community: viewer.community, isLeader: isLeader(viewer.community) };
}

/** Leader of the open community. */
export async function requireAdmin() {
  const viewer = await requireVerified();
  if (!viewer.isLeader) redirect("/");
  return viewer;
}

export function isLeader(community: Community | null) {
  return community?.role === "leader" && community.status === "verified";
}

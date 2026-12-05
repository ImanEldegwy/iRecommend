import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CommunityKind } from "@/lib/places";
import { LEGAL_VERSION } from "@/lib/legal";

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
  consented_at: string | null;
  consent_version: string | null;
};

/** Signed up before the current privacy policy and terms: asked to agree before going on. */
export function needsConsent(profile: Profile | null) {
  return Boolean(profile && profile.consent_version !== LEGAL_VERSION);
}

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

/**
 * The signed-in user, their profile (null = hasn't finished sign-up) and their open community.
 * Cached for one page render, so the layout, the header and the page share a single lookup.
 * (React's cache does nothing inside server actions, so actions always read fresh data.)
 */
export const getViewer = cache(loadViewer);

async function loadViewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { supabase, userId: null, email: null, profile: null, community: null };

  // Both at once: phone is private, so the owner reads their own row through my_profile();
  // open_community() opens the first usable community if none is open yet (nothing without a profile).
  const [{ data: profile }, { data: openCommunity }] = await Promise.all([
    supabase.rpc("my_profile").maybeSingle<Profile>(),
    supabase.rpc("open_community").maybeSingle<Community>(),
  ]);
  const community = profile ? openCommunity : null;

  return { supabase, userId, email: (data?.claims?.email as string | undefined) ?? null, profile, community };
}

export function canUseApp(community: Community | null) {
  return Boolean(community && community.status === "verified");
}

/** Signed in, any stage of sign-up. Sends people who haven't agreed to the current terms to /consent first. */
export async function requireLogin({ skipConsent = false } = {}) {
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  if (!skipConsent && needsConsent(viewer.profile)) redirect("/consent");
  return viewer as typeof viewer & { userId: string };
}

/** Use at the top of every page and action that needs a verified member of the open community. */
export async function requireVerified() {
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  if (needsConsent(viewer.profile)) redirect("/consent");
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

import type { SupabaseClient } from "@supabase/supabase-js";

export type OtherCommunity = { id: string; name: string };

/** Communities where I'm a verified member, other than the open one: where I can also post. */
export async function otherCommunities(supabase: SupabaseClient): Promise<OtherCommunity[]> {
  const { data } = await supabase.rpc("my_communities");
  return ((data ?? []) as { id: string; name: string; community_status: string; status: string; is_current: boolean }[])
    .filter((c) => !c.is_current && c.status === "verified" && c.community_status === "active")
    .map((c) => ({ id: c.id, name: c.name }));
}

/** The communities ticked under "Also post in", limited to ones I really belong to. */
export async function chosenCommunities(supabase: SupabaseClient, form: FormData): Promise<string[]> {
  const ids = new Set(form.getAll("also_in").map(String));
  if (ids.size === 0) return [];
  return (await otherCommunities(supabase)).filter((c) => ids.has(c.id)).map((c) => c.id);
}

/** Copies my photos to new files, so each community's post owns its own (deleting one leaves the rest). */
async function copyPhotos(supabase: SupabaseClient, bucket: string, userId: string, paths: string[]) {
  const out: string[] = [];
  for (const path of paths) {
    const ext = path.includes(".") ? path.slice(path.lastIndexOf(".")) : "";
    const to = `${userId}/${crypto.randomUUID()}${ext}`;
    const { error } = await supabase.storage.from(bucket).copy(path, to);
    if (error) throw error;
    out.push(to);
  }
  return out;
}

/** Posts copies in the chosen communities. Returns how many worked; one failure doesn't stop the rest. */
export async function shareListing(supabase: SupabaseClient, userId: string, listingId: string, photos: string[], to: string[]) {
  let ok = 0;
  for (const community of to) {
    try {
      const copies = await copyPhotos(supabase, "listing-photos", userId, photos);
      const { error } = await supabase.rpc("share_listing", { p_listing: listingId, p_community: community, p_photo_paths: copies });
      if (!error) ok++;
    } catch {}
  }
  return ok;
}

export async function shareEvent(supabase: SupabaseClient, userId: string, eventId: string, photo: string | null, to: string[]) {
  let ok = 0;
  for (const community of to) {
    try {
      const [copy] = photo ? await copyPhotos(supabase, "event-photos", userId, [photo]) : [null];
      const { error } = await supabase.rpc("share_event", { p_event: eventId, p_community: community, p_photo_path: copy });
      if (!error) ok++;
    } catch {}
  }
  return ok;
}

export async function shareReview(
  supabase: SupabaseClient, userId: string, reviewId: string, photos: string[], hashes: string[], to: string[],
) {
  let ok = 0;
  for (const community of to) {
    try {
      const copies = await copyPhotos(supabase, "review-photos", userId, photos);
      const { data, error } = await supabase.rpc("share_review", {
        p_review: reviewId, p_community: community, p_photo_paths: copies, p_photo_hashes: hashes,
      });
      if (!error && data) ok++;
    } catch {}
  }
  return ok;
}

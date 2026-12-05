import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Deletes the signed-in person's uploads that no post uses any more (picked but never posted, or
 * dropped from a post), older than a day. Best effort: a failure never blocks the action that called it.
 */
export async function removeMyOrphanFiles(supabase: Client) {
  try {
    const { data } = await supabase.rpc("my_orphan_files");
    const byBucket = new Map<string, string[]>();
    for (const f of (data ?? []) as { bucket: string; path: string }[]) {
      byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
    }
    await Promise.all([...byBucket].map(([bucket, paths]) => supabase.storage.from(bucket).remove(paths)));
  } catch {
    // Leftovers are tried again after the next post.
  }
}

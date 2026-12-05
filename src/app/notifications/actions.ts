"use server";

import { revalidatePath } from "next/cache";
import { requireVerified } from "@/lib/auth";

/** Seeing the list counts as reading it; refreshes the layout so the bell's badge clears. */
export async function markNotificationsRead() {
  const { supabase } = await requireVerified();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/", "layout");
}

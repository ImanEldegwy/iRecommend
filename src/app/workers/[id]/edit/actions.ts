"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { normalizeEgyptPhone, text } from "@/lib/validation";
import { readLevels } from "@/lib/data";

export type EditWorkerState = { error?: string; saved?: boolean } | undefined;

export async function updateWorker(_prev: EditWorkerState, form: FormData): Promise<EditWorkerState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const id = text(form, "id");
  const name = text(form, "name");
  const phone = normalizeEgyptPhone(text(form, "phone"));
  const tradeIds = form.getAll("trades").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (name.length < 2) return { error: t.errors.required };
  if (!phone) return { error: t.errors.anyPhone };
  if (tradeIds.length === 0) return { error: t.errors.trades };
  const { error } = await supabase.rpc("update_worker", { p_worker_id: id, p_name: name, p_phone: phone, p_trade_ids: tradeIds });
  if (error?.message.includes("phone number")) return { error: t.addWorker.phoneTaken };
  if (error) return { error: t.errors.generic };
  if (text(form, "has_levels") === "1") {
    const { levels, curricula } = readLevels(form);
    const { error: levelError } = await supabase.rpc("set_worker_levels", { p_worker_id: id, p_levels: levels, p_curricula: curricula });
    if (levelError) return { error: t.errors.generic };
  }
  revalidatePath(`/workers/${id}`);
  revalidatePath("/workers");
  return { saved: true };
}

export async function mergeWorker(form: FormData) {
  const { supabase } = await requireAdmin();
  const from = text(form, "id");
  const into = text(form, "into");
  if (text(form, "confirm") !== "1" || !into) return;
  const { error } = await supabase.rpc("merge_workers", { p_from: from, p_into: into });
  if (error) throw new Error(error.message);
  revalidatePath("/workers");
  redirect(`/workers/${into}`);
}

/** Leaders keep a recommendation apart from the same number in other communities, or match it again. */
export async function setWorkerLink(form: FormData) {
  const { supabase } = await requireAdmin();
  const id = text(form, "id");
  const { error } = await supabase.rpc("set_worker_link", { p_worker_id: id, p_link: text(form, "link") === "1" });
  if (error) throw new Error(error.message);
  revalidatePath(`/workers/${id}`);
  revalidatePath(`/workers/${id}/edit`);
}

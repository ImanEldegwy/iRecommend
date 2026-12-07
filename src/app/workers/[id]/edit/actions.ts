"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { normalizeEgyptMobile, text } from "@/lib/validation";

export type EditWorkerState = { error?: string; saved?: boolean } | undefined;

export async function updateWorker(_prev: EditWorkerState, form: FormData): Promise<EditWorkerState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const id = text(form, "id");
  const name = text(form, "name");
  const phone = normalizeEgyptMobile(text(form, "phone"));
  const tradeIds = form.getAll("trades").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (name.length < 2) return { error: t.errors.required };
  if (!phone) return { error: t.errors.phone };
  if (tradeIds.length === 0) return { error: t.errors.trades };
  const { error } = await supabase.rpc("update_worker", { p_worker_id: id, p_name: name, p_phone: phone, p_trade_ids: tradeIds });
  if (error?.message.includes("phone number")) return { error: t.addWorker.phoneTaken };
  if (error) return { error: t.errors.generic };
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

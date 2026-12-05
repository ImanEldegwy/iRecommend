"use server";

import { redirect } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { normalizeEgyptMobile, text } from "@/lib/validation";

export type AddWorkerState = { error?: string; existingId?: string; existingName?: string } | undefined;

export async function addWorker(_prev: AddWorkerState, form: FormData): Promise<AddWorkerState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);

  const name = text(form, "name");
  const phone = normalizeEgyptMobile(text(form, "phone"));
  const tradeIds = form.getAll("trades").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (name.length < 2) return { error: t.errors.required };
  if (!phone) return { error: t.errors.phone };
  if (tradeIds.length === 0) return { error: t.errors.trades };

  // Same phone = same worker. Point the owner to the existing profile instead of creating a duplicate.
  const { data: existing } = await supabase.from("workers").select("id, name").eq("phone", phone).is("merged_into", null).maybeSingle();
  if (existing) return { error: t.addWorker.duplicate, existingId: existing.id, existingName: existing.name };

  const { data: worker, error } = await supabase
    .from("workers")
    .insert({ name, phone, created_by: userId })
    .select("id")
    .single();
  if (error || !worker) return { error: t.errors.generic };

  const { error: tradeError } = await supabase
    .from("worker_trades")
    .insert(tradeIds.map((trade_id) => ({ worker_id: worker.id, trade_id })));
  if (tradeError) return { error: t.errors.generic };

  redirect(`/workers/${worker.id}/review?trade=${tradeIds[0]}`);
}

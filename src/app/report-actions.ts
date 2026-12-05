"use server";

import { revalidatePath } from "next/cache";
import { requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { text } from "@/lib/validation";

export type ReportState = { ok?: boolean; error?: string } | undefined;

const KINDS = ["question", "answer", "listing", "event", "review"];

export async function reportPost(_prev: ReportState, form: FormData): Promise<ReportState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const kind = text(form, "kind");
  if (!KINDS.includes(kind)) return { error: t.errors.generic };
  const { error } = await supabase.rpc("report_post", {
    p_kind: kind,
    p_id: text(form, "id"),
    p_reason: text(form, "reason").slice(0, 500) || null,
  });
  if (error) return { error: error.message.includes("Daily limit") ? t.errors.dailyLimit : t.errors.generic };
  const path = text(form, "path");
  if (path.startsWith("/")) revalidatePath(path);
  return { ok: true };
}

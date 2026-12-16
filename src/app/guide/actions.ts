"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { text } from "@/lib/validation";
import { TOPICS, type Topic } from "./topics";

export type GuideState = { error?: string; ok?: boolean } | undefined;

export async function saveGuide(_prev: GuideState, form: FormData): Promise<GuideState> {
  const [{ supabase }, { t }] = await Promise.all([requireAdmin(), getBaseDict()]);
  const id = text(form, "id");
  const topic = text(form, "topic") as Topic;
  const sort = Number.parseInt(text(form, "sort"), 10);
  const row = {
    topic: TOPICS.includes(topic) ? topic : "other",
    question: text(form, "question").slice(0, 160),
    // Keep the line breaks: one point per line reads best on a phone.
    answer: String(form.get("answer") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 1500),
    sort: Number.isFinite(sort) ? Math.max(0, Math.min(sort, 9999)) : 100,
  };
  if (row.question.length < 3) return { error: t.guide.errorQuestion };
  if (row.answer.length < 3) return { error: t.guide.errorAnswer };
  const { error } = id ? await supabase.from("community_guide").update(row).eq("id", id) : await supabase.from("community_guide").insert(row);
  if (error) return { error: t.errors.generic };
  revalidatePath("/guide");
  return { ok: true };
}

export async function removeGuide(form: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("community_guide").delete().eq("id", text(form, "id"));
  if (error) throw new Error(error.message);
  revalidatePath("/guide");
}

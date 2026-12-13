"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { text } from "@/lib/validation";
import { getTopics } from "@/lib/data";
import { getSuggestions, type Suggestions } from "@/lib/suggest";

export type AskState = { error?: string; ok?: number } | undefined;

export async function askQuestion(_prev: AskState, form: FormData): Promise<AskState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const title = text(form, "title").slice(0, 200);
  const body = text(form, "body").slice(0, 4000) || null;
  const topicId = Number(form.get("topic_id")) || null;
  const tradeId = Number(form.get("trade_id")) || null;
  if (title.length < 5) return { error: t.ask.errorTitle };
  if (!topicId) return { error: t.ask.errorTopic };

  const { data, error } = await supabase
    .from("questions")
    .insert({ author_id: userId, title, body, topic_id: topicId, trade_id: tradeId })
    .select("id")
    .single();
  // The database refuses a topic that isn't offered in this kind of community.
  if (error?.message.includes("topic is not available")) return { error: t.ask.errorTopic };
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error || !data) return { error: t.errors.generic };
  revalidatePath("/ask");
  redirect(`/ask/${data.id}`);
}

export async function answerQuestion(questionId: string, _prev: AskState, form: FormData): Promise<AskState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const body = text(form, "body").slice(0, 4000);
  const workerId = text(form, "worker_id") || null;
  if (body.length < 2) return { error: t.ask.errorAnswer };
  if (workerId && !/^[0-9a-f-]{36}$/.test(workerId)) return { error: t.errors.notAllowed };

  const { error } = await supabase
    .from("answers")
    .insert({ question_id: questionId, author_id: userId, body, worker_id: workerId });
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error) return { error: t.errors.generic };
  revalidatePath(`/ask/${questionId}`);
  revalidatePath("/ask");
  return { ok: Date.now() };
}

export async function setPostHidden(form: FormData) {
  const { supabase } = await requireAdmin();
  const kind = text(form, "kind") === "answer" ? "answer" : "question";
  const id = text(form, "id");
  const questionId = text(form, "question_id");
  const hidden = text(form, "hidden") === "1";
  const { error } = await supabase.rpc("set_post_status", { p_kind: kind, p_id: id, p_hidden: hidden });
  if (error) throw new Error(error.message);
  revalidatePath("/ask");
  revalidatePath(`/ask/${questionId}`);
}

/** Suggestions for the question being typed: Trusted providers and answered questions from the open community. */
export async function suggestForQuestion(title: string, body: string, tradeId: number | null, topicId: number | null): Promise<Suggestions> {
  const [{ supabase, community }, { lang }] = await Promise.all([requireVerified(), getBaseDict()]);
  const t = String(title ?? "").slice(0, 200);
  if (t.trim().length < 4) return { providers: [], questions: [] };
  const topics = topicId ? await getTopics(supabase, community.kind) : [];
  return getSuggestions(supabase, {
    title: t,
    body: String(body ?? "").slice(0, 1000),
    tradeId: Number(tradeId) || null,
    topicSlug: topics.find((tp) => tp.id === Number(topicId))?.slug,
    lang,
  });
}

/** The asker marks the answer that helped them, or clears it. */
export async function setBestAnswer(form: FormData) {
  const { supabase } = await requireVerified();
  const questionId = text(form, "question_id");
  const answerId = text(form, "answer_id") || null;
  if (!/^[0-9a-f-]{36}$/.test(questionId) || (answerId && !/^[0-9a-f-]{36}$/.test(answerId))) return;
  await supabase.rpc("set_best_answer", { p_question_id: questionId, p_answer_id: answerId });
  revalidatePath(`/ask/${questionId}`);
  revalidatePath("/ask");
}

/** Say thanks for an answer, or take it back. */
export async function toggleThanks(form: FormData) {
  const { supabase } = await requireVerified();
  const questionId = text(form, "question_id");
  const answerId = text(form, "answer_id");
  if (!/^[0-9a-f-]{36}$/.test(answerId)) return;
  await supabase.rpc("toggle_answer_thanks", { p_answer_id: answerId });
  revalidatePath(`/ask/${questionId}`);
}

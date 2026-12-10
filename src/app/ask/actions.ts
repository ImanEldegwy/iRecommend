"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { text } from "@/lib/validation";
import { summarizeExistingAnswers, type PastQuestion } from "@/lib/ai";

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

export type ExistingAnswers = {
  summary: string;
  questions: { id: string; title: string; answers: number }[];
} | null;

const HISTORY_SIZE = 80;

/** Before someone posts, checks whether neighbors already answered something similar. */
export async function checkExistingAnswers(form: FormData): Promise<ExistingAnswers> {
  const [{ supabase }, { lang }] = await Promise.all([requireVerified(), getDict()]);
  const title = text(form, "title").slice(0, 200);
  const body = text(form, "body").slice(0, 1000);
  if (title.length < 5) return null;

  const { data } = await supabase
    .from("questions")
    .select("id, title, body, answers(body, status)")
    .eq("status", "visible")
    .eq("answers.status", "visible")
    .order("last_activity_at", { ascending: false })
    .limit(HISTORY_SIZE)
    .returns<{ id: string; title: string; body: string | null; answers: { body: string }[] }[]>();
  const history: PastQuestion[] = (data ?? [])
    .filter((q) => q.answers.length > 0)
    .map((q) => ({
      id: q.id,
      title: q.title,
      body: q.body?.slice(0, 500) ?? null,
      answers: q.answers.slice(0, 6).map((a) => a.body.slice(0, 500)),
    }));

  const result = await summarizeExistingAnswers(title, body, history, lang);
  if (!result) return null;
  const byId = new Map(history.map((q) => [q.id, q]));
  return {
    summary: result.summary,
    questions: result.questionIds.flatMap((id) => {
      const q = byId.get(id);
      return q ? [{ id, title: q.title, answers: q.answers.length }] : [];
    }),
  };
}

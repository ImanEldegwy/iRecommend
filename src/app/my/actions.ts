"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireLogin } from "@/lib/auth";
import { text } from "@/lib/validation";
import { getBaseDict } from "@/lib/i18n";

/** Opens another of the person's communities and goes straight to a page in it (a recommendation, an event). */
export async function openInCommunity(form: FormData) {
  const { supabase, userId } = await requireLogin();
  const next = text(form, "next");
  // Only pages inside the app.
  const target = /^\/[a-z0-9/_-]*$/i.test(next) && !next.startsWith("//") ? next : "/community";
  // current_community() only honors a community where the person is a verified member, so a wrong id opens nothing.
  await supabase.from("profiles").update({ current_community_id: text(form, "community_id") }).eq("id", userId);
  revalidatePath("/", "layout");
  redirect(target);
}

export type AskEverywhereState = { error?: string } | undefined;

/** Ask from the home page: the same question goes to each community the member ticked. */
export async function askEverywhere(_prev: AskEverywhereState, form: FormData): Promise<AskEverywhereState> {
  const [{ supabase }, { t }] = await Promise.all([requireLogin(), getBaseDict()]);
  const title = text(form, "title").slice(0, 200);
  const body = text(form, "body").slice(0, 4000);
  const topic = text(form, "topic").replace(/[^a-z_]/g, "").slice(0, 40);
  const communities = form.getAll("community").filter((v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v));
  if (title.length < 5) return { error: t.ask.errorTitle };
  if (communities.length === 0) return { error: t.my.askPickOne };
  const { data, error } = await supabase.rpc("ask_in_communities", {
    p_title: title, p_body: body, p_topic_slug: topic, p_communities: communities.slice(0, 5),
  });
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error || !data?.length) return { error: t.errors.generic };
  revalidatePath("/");
  // Back home with a note listing where it went, each linking to its copy.
  const posted = (data as { community_id: string; question_id: string }[]).map((r) => `${r.community_id}:${r.question_id}`).join(",");
  redirect(`/?asked=${posted}`);
}

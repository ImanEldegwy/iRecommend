"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { text } from "@/lib/validation";
import { KINDS, type Kind } from "./kinds";

export type DateState = { error?: string; ok?: boolean } | undefined;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function refresh() {
  revalidatePath("/dates");
  revalidatePath("/community");
  revalidatePath("/");
}

export async function saveDate(_prev: DateState, form: FormData): Promise<DateState> {
  const [{ supabase }, { t }] = await Promise.all([requireAdmin(), getBaseDict()]);
  const id = text(form, "id");
  const kind = text(form, "kind") as Kind;
  const startsOn = text(form, "starts_on");
  const endsOn = text(form, "ends_on");
  const row = {
    title: text(form, "title").slice(0, 120),
    kind: KINDS.includes(kind) ? kind : "event",
    starts_on: startsOn,
    ends_on: DAY.test(endsOn) && endsOn > startsOn ? endsOn : null,
    note: text(form, "note").slice(0, 200) || null,
  };
  if (row.title.length < 2) return { error: t.dates.errorTitle };
  if (!DAY.test(startsOn)) return { error: t.dates.errorDate };
  const { error } = id ? await supabase.from("community_dates").update(row).eq("id", id) : await supabase.from("community_dates").insert(row);
  if (error) return { error: t.errors.generic };
  refresh();
  return { ok: true };
}

export async function removeDate(form: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("community_dates").delete().eq("id", text(form, "id"));
  if (error) throw new Error(error.message);
  refresh();
}

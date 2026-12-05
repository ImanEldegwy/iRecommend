"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { communityLocalToIso, getDict } from "@/lib/i18n";
import { normalizeEgyptMobile, text } from "@/lib/validation";

export type EventState = { error?: string } | undefined;

function refresh(id?: string) {
  revalidatePath("/events");
  revalidatePath("/");
  if (id) revalidatePath(`/events/${id}`);
}

export async function createEvent(_prev: EventState, form: FormData): Promise<EventState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getDict()]);
  const kind = text(form, "kind") === "campaign" ? "campaign" : "event";
  const title = text(form, "title").slice(0, 120);
  const startsAt = text(form, "starts_at") ? communityLocalToIso(text(form, "starts_at")) : null;
  const endsAt = text(form, "ends_at") ? communityLocalToIso(text(form, "ends_at")) : null;
  const rawPhone = text(form, "phone");
  const phone = rawPhone ? normalizeEgyptMobile(rawPhone) : null;
  const link = text(form, "link").slice(0, 500) || null;
  const photo = text(form, "photo_path") || null;

  if (title.length < 3) return { error: t.events.errorTitle };
  if (kind === "event" && !startsAt) return { error: t.events.errorDate };
  if (startsAt && endsAt && endsAt < startsAt) return { error: t.events.errorEnd };
  if (rawPhone && !phone) return { error: t.events.errorPhone };
  if (link && !/^https:\/\/\S+$/.test(link)) return { error: t.events.errorLink };
  if (photo && !photo.startsWith(`${userId}/`)) return { error: t.errors.notAllowed };

  const { data, error } = await supabase
    .from("events")
    .insert({
      author_id: userId,
      kind,
      title,
      description: text(form, "description").slice(0, 3000) || null,
      location: text(form, "location").slice(0, 200) || null,
      starts_at: kind === "event" ? startsAt : null,
      ends_at: endsAt,
      how_to_help: kind === "campaign" ? text(form, "how_to_help").slice(0, 1000) || null : null,
      contact_phone: phone,
      link_url: link,
      photo_path: photo,
    })
    .select("id")
    .single();
  if (error || !data) return { error: t.errors.generic };
  refresh();
  redirect(`/events/${data.id}`);
}

export async function setEventCancelled(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "id");
  const cancelled = text(form, "cancelled") === "1";
  const { error } = await supabase.from("events").update({ status: cancelled ? "cancelled" : "visible" }).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(id);
}

export async function deleteEvent(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "id");
  const { data } = await supabase.from("events").select("photo_path").eq("id", id).maybeSingle<{ photo_path: string | null }>();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if (data?.photo_path) await supabase.storage.from("event-photos").remove([data.photo_path]);
  refresh();
  redirect("/events");
}

export async function setEventHidden(form: FormData) {
  const { supabase } = await requireAdmin();
  const id = text(form, "id");
  const hidden = text(form, "hidden") === "1";
  const { error } = await supabase.from("events").update({ status: hidden ? "hidden" : "visible" }).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(id);
}

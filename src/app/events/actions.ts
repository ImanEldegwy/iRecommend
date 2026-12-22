"use server";

import { FEATURES } from "@/lib/features";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { communityLocalToIso, getBaseDict } from "@/lib/i18n";
import { normalizeEgyptMobile, text } from "@/lib/validation";
import { removeMyOrphanFiles } from "@/lib/storage-cleanup";
import { chosenCommunities, shareEvent } from "@/lib/share";

export type EventState = { error?: string } | undefined;

function refresh(id?: string) {
  revalidatePath("/events");
  revalidatePath("/");
  revalidatePath("/community");
  if (id) revalidatePath(`/events/${id}`);
}

export async function createEvent(_prev: EventState, form: FormData): Promise<EventState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const kind = FEATURES.campaigns && text(form, "kind") === "campaign" ? "campaign" : "event";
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

  // Who can come, places and tickets (events only).
  const isEvent = kind === "event";
  const booking = isEvent && FEATURES.eventBooking;
  const capacityRaw = text(form, "capacity");
  const capacity = booking && capacityRaw ? Number(capacityRaw) : null;
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000)) return { error: t.events.errorCapacity };
  const requiresTicket = booking && text(form, "requires_ticket") === "1";
  const priceRaw = text(form, "ticket_price");
  const price = requiresTicket ? (priceRaw ? Number(priceRaw) : 0) : null;
  if (price !== null && (!Number.isInteger(price) || price < 0 || price > 1000000)) return { error: t.events.errorPrice };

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
      children_allowed: !isEvent || text(form, "children_allowed") !== "0",
      requires_ticket: requiresTicket,
      ticket_price_egp: price,
      capacity,
      ticket_info: requiresTicket ? text(form, "ticket_info").slice(0, 500) || null : null,
    })
    .select("id")
    .single();
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error || !data) return { error: t.errors.generic };
  const shared = await shareEvent(supabase, userId, data.id, photo, await chosenCommunities(supabase, form));
  refresh();
  await removeMyOrphanFiles(supabase);
  redirect(`/events/${data.id}${shared ? `?shared=${shared}` : ""}`);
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
  // Through the logged function, so every hide and show is in the audit log.
  const { error } = await supabase.rpc("set_post_status", { p_kind: "event", p_id: id, p_hidden: hidden });
  if (error) throw new Error(error.message);
  refresh(id);
}

/** Going, not going, or take the answer back ("none"). For ticketed events "going" books the tickets. */
export async function rsvpEvent(_prev: EventState, form: FormData): Promise<EventState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  if (!FEATURES.eventBooking) return { error: t.errors.notAllowed };
  const id = text(form, "id");
  const status = text(form, "status");
  const adults = Math.max(0, Math.min(20, Number(text(form, "adults") || 1)));
  const children = Math.max(0, Math.min(20, Number(text(form, "children") || 0)));
  const { error } = await supabase.rpc("rsvp_event", {
    p_event_id: id,
    p_status: ["going", "not_going", "none"].includes(status) ? status : "none",
    p_adults: adults,
    p_children: children,
  });
  if (error) return { error: t.events.errorRsvp };
  if (status === "going") {
    await supabase.rpc("set_rsvp_share_phone", { p_event_id: id, p_share: text(form, "share_phone") === "yes" });
  }
  refresh(id);
  return undefined;
}

export async function setTicketPaid(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "id");
  const { error } = await supabase.rpc("set_ticket_paid", {
    p_event_id: id,
    p_user_id: text(form, "user_id"),
    p_paid: text(form, "paid") === "1",
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/events/${id}`);
  revalidatePath(`/events/${id}/tickets`);
}

/** The organizer team marks a booking as arrived (or undoes it). */
export async function setTicketCheckedIn(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "id");
  const { error } = await supabase.rpc("set_ticket_checked_in", {
    p_event_id: id,
    p_user_id: text(form, "user_id"),
    p_in: text(form, "in") === "1",
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/events/${id}/tickets`);
}

export type TeamCandidate = { user_id: string; full_name: string; building: string | null; member_type: string | null };

/** Neighbors the organizer can add to the team, by name. */
export async function findTeamCandidates(eventId: string, query: string): Promise<TeamCandidate[]> {
  const { supabase } = await requireVerified();
  if (query.trim().length < 2) return [];
  const { data } = await supabase.rpc("event_team_candidates", { p_event_id: eventId, p_query: query.trim().slice(0, 60) });
  return (data ?? []) as TeamCandidate[];
}

export async function addTeamMember(eventId: string, userId: string): Promise<EventState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const { error } = await supabase.rpc("event_team_add", { p_event_id: eventId, p_user_id: userId });
  if (error) return { error: t.events.teamError };
  revalidatePath(`/events/${eventId}/tickets`);
  return undefined;
}

/** The organizer removes a helper, or a helper leaves the team. */
export async function removeTeamMember(form: FormData) {
  const { supabase, userId } = await requireVerified();
  const id = text(form, "id");
  const who = text(form, "user_id");
  const { error } = await supabase.rpc("event_team_remove", { p_event_id: id, p_user_id: who });
  if (error) throw new Error(error.message);
  revalidatePath(`/events/${id}`);
  if (who === userId) redirect(`/events/${id}`);
  revalidatePath(`/events/${id}/tickets`);
}

/** Leaders approve a member's event or campaign (it goes live) or reject it (only the author sees it). */
export async function decideEvent(form: FormData) {
  const { supabase } = await requireAdmin();
  const id = text(form, "event_id");
  const { error } = await supabase.rpc("decide_event", {
    p_event_id: id,
    p_approve: text(form, "decision") === "approve",
    p_note: text(form, "note").slice(0, 500) || null,
  });
  if (error) throw new Error(error.message);
  refresh(id);
  revalidatePath("/admin");
}

/** A member says they'll help a campaign (with an optional note), or takes it back. */
export async function helpCampaign(_prev: EventState, form: FormData): Promise<EventState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const id = text(form, "id");
  const { error } = await supabase.rpc("help_campaign", {
    p_event_id: id,
    p_help: text(form, "help") === "1",
    p_note: text(form, "note").slice(0, 200) || null,
    p_share_phone: text(form, "share_phone") === "yes",
  });
  if (error) return { error: t.events.helpError };
  refresh(id);
  revalidatePath(`/events/${id}/tickets`);
  return undefined;
}

/** Neighbors the organizer team can invite, by name. */
export async function findInviteCandidates(eventId: string, query: string): Promise<TeamCandidate[]> {
  const { supabase } = await requireVerified();
  if (query.trim().length < 2) return [];
  const { data } = await supabase.rpc("invite_candidates", { p_event_id: eventId, p_query: query.trim().slice(0, 60) });
  return (data ?? []) as TeamCandidate[];
}

/** Send invitations; each neighbor gets a notification. Returns how many were invited. */
export async function inviteNeighbors(eventId: string, userIds: string[]): Promise<{ error?: string; count?: number }> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const { data, error } = await supabase.rpc("invite_to_event", { p_event_id: eventId, p_user_ids: userIds.slice(0, 50) });
  if (error) return { error: t.events.inviteError };
  revalidatePath(`/events/${eventId}/tickets`);
  return { count: (data as number) ?? 0 };
}

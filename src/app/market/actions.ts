"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { latinDigits, normalizeEgyptMobile, text } from "@/lib/validation";
import { removeMyOrphanFiles } from "@/lib/storage-cleanup";
import { chosenCommunities, shareListing } from "@/lib/share";

export type ListingState = { error?: string } | undefined;

const MAX_PHOTOS = 5;
const CONDITIONS = ["new", "like_new", "used"];

export async function createListing(_prev: ListingState, form: FormData): Promise<ListingState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const title = text(form, "title").slice(0, 120);
  const description = text(form, "description").slice(0, 2000) || null;
  const rawPrice = latinDigits(text(form, "price")).replace(/[,\s]/g, "");
  const condition = CONDITIONS.includes(text(form, "condition")) ? text(form, "condition") : null;
  const phone = normalizeEgyptMobile(text(form, "phone"));
  const photos = form.getAll("photo_path").map(String).slice(0, MAX_PHOTOS);

  if (title.length < 3) return { error: t.market.errorTitle };
  if (rawPrice && !/^\d{1,8}$/.test(rawPrice)) return { error: t.market.errorPrice };
  if (!phone) return { error: t.market.errorPhone };
  if (photos.some((p) => !p.startsWith(`${userId}/`))) return { error: t.errors.notAllowed };

  const { data, error } = await supabase
    .from("listings")
    .insert({
      seller_id: userId,
      title,
      description,
      price_egp: rawPrice ? Number(rawPrice) : null,
      condition,
      contact_phone: phone,
      photo_paths: photos,
    })
    .select("id")
    .single();
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error || !data) return { error: t.errors.generic };
  const shared = await shareListing(supabase, userId, data.id, photos, await chosenCommunities(supabase, form));
  revalidatePath("/market");
  revalidatePath("/");
  revalidatePath("/community");
  await removeMyOrphanFiles(supabase);
  redirect(`/market/${data.id}${shared ? `?shared=${shared}` : ""}`);
}

const SELLER_STATUSES = ["available", "reserved", "sold"];

export async function setListingStatus(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "id");
  const status = text(form, "status");
  if (!SELLER_STATUSES.includes(status)) throw new Error("Unknown status");
  const { error } = await supabase.from("listings").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/market");
  revalidatePath(`/market/${id}`);
  revalidatePath("/");
  revalidatePath("/community");
}

export async function deleteListing(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "id");
  const { data } = await supabase.from("listings").select("photo_paths").eq("id", id).maybeSingle<{ photo_paths: string[] }>();
  const { error } = await supabase.from("listings").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if (data?.photo_paths.length) await supabase.storage.from("listing-photos").remove(data.photo_paths);
  revalidatePath("/market");
  revalidatePath("/");
  revalidatePath("/community");
  redirect("/market");
}

export async function setListingHidden(form: FormData) {
  const { supabase } = await requireAdmin();
  const id = text(form, "id");
  const hidden = text(form, "hidden") === "1";
  // Through the logged function, so every hide and show is in the audit log.
  const { error } = await supabase.rpc("set_post_status", { p_kind: "listing", p_id: id, p_hidden: hidden });
  if (error) throw new Error(error.message);
  revalidatePath("/market");
  revalidatePath(`/market/${id}`);
  revalidatePath("/");
  revalidatePath("/community");
}

export type BookingState = { error?: string; done?: boolean } | undefined;

function revalidateListing(id: string) {
  revalidatePath("/market");
  revalidatePath(`/market/${id}`);
  revalidatePath("/");
  revalidatePath("/community");
}

export async function bookListing(_prev: BookingState, form: FormData): Promise<BookingState> {
  const [{ supabase }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);
  const id = text(form, "id");
  const note = text(form, "note").slice(0, 300);
  const phone = normalizeEgyptMobile(text(form, "phone"));
  if (!phone) return { error: t.market.errorPhone };
  const { error } = await supabase.rpc("book_listing", { p_listing_id: id, p_note: note, p_phone: phone });
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error?.message.includes("no longer available")) return { error: t.market.book.gone };
  if (error) return { error: t.errors.generic };
  revalidateListing(id);
  return { done: true };
}

export async function cancelBooking(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "id");
  const { error } = await supabase.rpc("cancel_listing_booking", { p_listing_id: id });
  if (error) throw new Error(error.message);
  revalidateListing(id);
}

export async function answerBooking(form: FormData) {
  const { supabase } = await requireVerified();
  const id = text(form, "listing_id");
  const { error } = await supabase.rpc("answer_listing_booking", {
    p_booking_id: text(form, "booking_id"),
    p_accept: text(form, "accept") === "1",
  });
  if (error) throw new Error(error.message);
  revalidateListing(id);
}

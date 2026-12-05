import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lang } from "@/lib/i18n";

export type Trade = { id: number; slug: string; name_ar: string; name_en: string; icon: string };

export type WorkerStats = {
  worker_id: string;
  trade_id: number;
  worker_name: string;
  worker_phone: string;
  reviewer_count: number;
  review_count: number;
  overall: number | null;
  quality: number | null;
  price: number | null;
  punctuality: number | null;
  cleanliness: number | null;
  hire_again_pct: number | null;
  price_level: "budget" | "mid" | "premium" | null;
  typical_amount_egp: number | null;
  last_job_date: string | null;
  worker_created_at: string;
};

/** Stars only show once this many different owners have reviewed a worker for a trade. */
export const MIN_REVIEWERS_FOR_STARS = 3;
export const MAX_PHOTOS = 6;

export async function getTrades(supabase: SupabaseClient) {
  const { data } = await supabase.from("trades").select("id, slug, name_ar, name_en, icon").order("sort_order");
  return (data ?? []) as Trade[];
}

/** Question topics (doctors, schools, shops...), shared by every community. */
export type Topic = Trade;

export async function getTopics(supabase: SupabaseClient) {
  const { data } = await supabase.from("topics").select("id, slug, name_ar, name_en, icon").order("sort_order");
  return (data ?? []) as Topic[];
}

export function tradeName(trade: Trade | undefined, lang: Lang) {
  if (!trade) return "";
  return lang === "ar" ? trade.name_ar : trade.name_en;
}

/** Signed URLs for private review photos, valid for one hour. */
export async function signPhotos(supabase: SupabaseClient, paths: string[], bucket = "review-photos") {
  if (paths.length === 0) return new Map<string, string>();
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path ?? "", d.signedUrl as string] as const));
}

export type Listing = {
  id: string;
  title: string;
  description: string | null;
  price_egp: number | null;
  condition: string | null;
  contact_phone: string;
  photo_paths: string[];
  status: string;
  created_at: string;
  seller_id: string;
  seller: { full_name: string } | null;
  member: { building: string } | null;
};

export const LISTING_FIELDS =
  "id, title, description, price_egp, condition, contact_phone, photo_paths, status, created_at, seller_id, seller:profiles(full_name), member:memberships(building)";

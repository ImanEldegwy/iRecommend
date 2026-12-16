import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lang } from "@/lib/i18n";

export type Trade = { id: number; slug: string; name_ar: string; name_en: string; icon: string; category?: Category };

/** Groups for recommendations, in the order they are shown. Names are in the dictionary under `categories`. */
export const CATEGORIES = ["home", "health", "teachers", "learning", "shops", "transport", "household", "beauty", "events"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_ICON: Record<Category, string> = {
  home: "🛠️", health: "🩺", teachers: "🧑‍🏫", learning: "🎨", shops: "🛒", transport: "🚗", household: "🧹", beauty: "💇", events: "🎉",
};

/** Grades and school systems a teacher covers (workers.grade_levels / workers.curricula). Names under `levels`. */
export const GRADE_LEVELS = ["kg", "primary", "ks3", "igcse", "a_level"] as const;
export const CURRICULA = ["national", "british", "american", "ib", "french", "german"] as const;
export type GradeLevel = (typeof GRADE_LEVELS)[number];
export type Curriculum = (typeof CURRICULA)[number];
/** Groups whose recommendations can say which grades and school systems they cover. */
export const LEVEL_CATEGORIES: readonly Category[] = ["teachers", "learning"];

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
  const { data } = await supabase.from("trades").select("id, slug, name_ar, name_en, icon, category").order("sort_order");
  return (data ?? []) as Trade[];
}

/** Question topics (doctors, schools, shops...). Each topic lists the kinds of community it is offered in. */
export type Topic = Trade;

/** The topics offered in a community of this kind (schools get school topics, compounds the broad list). */
export async function getTopics(supabase: SupabaseClient, kind: string) {
  const { data } = await supabase
    .from("topics")
    .select("id, slug, name_ar, name_en, icon")
    .contains("kinds", [kind])
    .order("sort_order");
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
  member: { building: string; member_type: string | null } | null;
};

export const LISTING_FIELDS =
  "id, title, description, price_egp, condition, contact_phone, photo_paths, status, created_at, seller_id, seller:profiles(full_name), member:memberships(building, member_type)";

export type CommunityEvent = {
  id: string;
  kind: "event" | "campaign";
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string | null;
  ends_at: string | null;
  how_to_help: string | null;
  contact_phone: string | null;
  link_url: string | null;
  photo_path: string | null;
  status: string;
  decision_note: string | null;
  created_at: string;
  author_id: string;
  author: { full_name: string } | null;
  member: { building: string; member_type: string | null } | null;
  children_allowed: boolean;
  requires_ticket: boolean;
  ticket_price_egp: number | null;
  capacity: number | null;
  ticket_info: string | null;
};

export const EVENT_FIELDS =
  "id, kind, title, description, location, starts_at, ends_at, how_to_help, contact_phone, link_url, photo_path, status, decision_note, created_at, author_id, children_allowed, requires_ticket, ticket_price_egp, capacity, ticket_info, author:profiles!events_author_id_fkey(full_name), member:memberships(building, member_type)";

/** Events and campaigns waiting for a leader's approval: all of them for leaders, your own for members. */
export async function getPendingEvents(supabase: SupabaseClient, userId: string, isLeader: boolean) {
  let q = supabase.from("events").select(EVENT_FIELDS).in("status", isLeader ? ["pending"] : ["pending", "rejected"]);
  if (!isLeader) q = q.eq("author_id", userId);
  const { data } = await q.order("created_at", { ascending: true }).limit(50).returns<CommunityEvent[]>();
  return data ?? [];
}

/** Upcoming events (soonest first) and running campaigns (newest first) in the open community. */
export async function getActiveEvents(supabase: SupabaseClient, includeHidden: boolean) {
  // Past events drop off the list as soon as they are over: at their end time, or 3 hours after the start
  // when no end time was given. Campaigns stay until their end date passes.
  const now = new Date().toISOString();
  const startedRecently = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  const statuses = ["visible", "cancelled", ...(includeHidden ? ["hidden"] : [])];
  const [{ data: events }, { data: campaigns }] = await Promise.all([
    supabase
      .from("events")
      .select(EVENT_FIELDS)
      .eq("kind", "event")
      .in("status", statuses)
      .or(`ends_at.gte.${now},and(ends_at.is.null,starts_at.gte.${startedRecently})`)
      .order("starts_at", { ascending: true })
      .limit(50)
      .returns<CommunityEvent[]>(),
    supabase
      .from("events")
      .select(EVENT_FIELDS)
      .eq("kind", "campaign")
      .in("status", statuses)
      .or(`ends_at.is.null,ends_at.gte.${now}`)
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<CommunityEvent[]>(),
  ]);
  return { events: events ?? [], campaigns: campaigns ?? [] };
}

export type EventCount = { people: number; households: number; not_going: number };

/** How many are going to each event (people, households) and how many said no. */
export async function getEventCounts(supabase: SupabaseClient, ids: string[]) {
  if (ids.length === 0) return new Map<string, EventCount>();
  const { data } = await supabase.rpc("event_counts", { p_event_ids: ids });
  return new Map(((data ?? []) as (EventCount & { event_id: string })[]).map((r) => [r.event_id, r]));
}

/** Badges: "Trusted by N" from this many different reviewers. */
export const TRUSTED_BADGE_REVIEWERS = 5;

/**
 * The best-rated recommendation per service in the open community, for the "Top in …" badge.
 * Only where at least two have stars, so a lone entry is not "top" by default.
 */
export async function getTopByTrade(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("worker_trade_stats")
    .select("worker_id, trade_id, overall, reviewer_count")
    .gte("reviewer_count", MIN_REVIEWERS_FOR_STARS)
    .not("overall", "is", null)
    .order("overall", { ascending: false })
    .order("reviewer_count", { ascending: false });
  const rows = (data ?? []) as { worker_id: string; trade_id: number }[];
  const count = new Map<number, number>();
  const top = new Map<number, string>();
  for (const r of rows) {
    count.set(r.trade_id, (count.get(r.trade_id) ?? 0) + 1);
    if (!top.has(r.trade_id)) top.set(r.trade_id, r.worker_id);
  }
  for (const [tradeId, n] of count) if (n < 2) top.delete(tradeId);
  return top;
}

/** Chip labels for grades and school systems, ready for a client component. */
export function levelLabels(t: { levels: { gradesTitle: string; systemsTitle: string; optional: string; grade: Record<GradeLevel, string>; system: Record<Curriculum, string> } }) {
  return {
    gradesTitle: t.levels.gradesTitle,
    systemsTitle: t.levels.systemsTitle,
    optional: t.levels.optional,
    grades: GRADE_LEVELS.map((key) => ({ key, label: t.levels.grade[key] })),
    systems: CURRICULA.map((key) => ({ key, label: t.levels.system[key] })),
  };
}

/** The grades and school systems ticked in a form, keeping only known values. */
export function readLevels(form: FormData) {
  const pick = <T extends string>(name: string, allowed: readonly T[]) =>
    [...new Set(form.getAll(name).map(String))].filter((v): v is T => (allowed as readonly string[]).includes(v));
  return { levels: pick("levels", GRADE_LEVELS), curricula: pick("curricula", CURRICULA) };
}

import type { Dict } from "@/lib/i18n";

export type CommunityKind = "compound" | "neighborhood" | "school";
export const COMMUNITY_KINDS: CommunityKind[] = ["compound", "neighborhood", "school"];

export type MemberType = "owner" | "tenant" | "resident" | "business" | "parent" | "teacher" | "staff";
/** Who can join each kind of community. */
export const MEMBER_TYPES: Record<CommunityKind, MemberType[]> = {
  compound: ["owner", "tenant"],
  neighborhood: ["resident", "business"],
  school: ["parent", "teacher", "staff"],
};

/** What we know about where a member belongs. `building` and `unit_number` mean different things per kind. */
export type Place = {
  building?: string | null;
  unit_number?: string | null;
  member_type?: string | null;
  child_name?: string | null;
};

/**
 * Where someone belongs, in words. Short form for posts ("building 15B", "Street 9", "parent · Grade 5"),
 * full form for leaders and the member themself ("building 15B, unit 3", "parent of Ali · Grade 5 · class B").
 */
export function placeLabel(t: Dict, kind: string | null | undefined, m: Place | null | undefined, full = false): string {
  if (!m) return "";
  const b = m.building?.trim() ?? "";
  const u = m.unit_number?.trim() ?? "";
  const type = m.member_type && m.member_type in t.kinds.memberTypes ? t.kinds.memberTypes[m.member_type as MemberType] : "";
  const lower = (s: string) => s.toLocaleLowerCase();
  if (kind === "school") {
    if (m.member_type === "parent") {
      const who = full && m.child_name ? t.place.parentOf(m.child_name) : lower(type);
      return [who, b, full && u ? t.place.classOf(u) : ""].filter(Boolean).join(" · ");
    }
    if (type) return full && b ? `${lower(type)} · ${b}` : lower(type);
    return b;
  }
  if (kind === "neighborhood") {
    const where = full && u ? `${b} ${u}` : b;
    return m.member_type === "business" ? `${lower(type)} · ${where}` : where;
  }
  // Compound (and older memberships without a kind).
  const where = full && u ? t.place.unit(b, u) : t.place.building(b);
  return full && type ? `${where} · ${lower(type)}` : where;
}

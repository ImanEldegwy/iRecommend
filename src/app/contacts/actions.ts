"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { latinDigits, normalizeEgyptPhone, text } from "@/lib/validation";
import { SECTIONS, type Section } from "./sections";

export type ContactState = { error?: string; ok?: boolean } | undefined;

/** Egyptian mobiles and landlines go in +20 form; short hotlines (122, 19xxx) stay as typed. */
function cleanPhone(raw: string): string | null {
  const digits = latinDigits(raw).replace(/[\s\-().]/g, "");
  if (/^\d{3,6}$/.test(digits)) return digits;
  return normalizeEgyptPhone(digits) ?? (/^\+?\d{7,15}$/.test(digits) ? digits : null);
}

/** A plain address check; the database checks the same shape. */
function cleanEmail(raw: string): string | null {
  const v = raw.trim().slice(0, 120);
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : null;
}

function readForm(form: FormData) {
  const section = text(form, "section") as Section;
  return {
    section: SECTIONS.includes(section) ? section : "other",
    name: text(form, "name").slice(0, 80),
    note: text(form, "note").slice(0, 200) || null,
    hours: text(form, "hours").slice(0, 80) || null,
    phone: text(form, "phone") ? cleanPhone(text(form, "phone")) : null,
    phoneTyped: text(form, "phone") !== "",
    email: cleanEmail(text(form, "email")),
    emailTyped: text(form, "email") !== "",
    pinned: form.get("pinned") === "on",
  };
}

export async function saveContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  const [{ supabase }, { t }] = await Promise.all([requireAdmin(), getBaseDict()]);
  const id = text(form, "id");
  const { phoneTyped, emailTyped, ...row } = readForm(form);
  if (row.name.length < 2) return { error: t.contacts.errorName };
  if (phoneTyped && !row.phone) return { error: t.contacts.errorPhone };
  if (emailTyped && !row.email) return { error: t.contacts.errorEmail };
  if (!row.phone && !row.email) return { error: t.contacts.errorPhoneOrEmail };
  const { error } = id ? await supabase.from("community_contacts").update(row).eq("id", id) : await supabase.from("community_contacts").insert(row);
  if (error) return { error: t.errors.generic };
  revalidatePath("/contacts");
  return { ok: true };
}

export async function removeContact(form: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("community_contacts").delete().eq("id", text(form, "id"));
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
}

/** A member says a number didn't work. Once per member per number; leaders see the count. */
export async function flagContact(form: FormData) {
  const { supabase } = await requireVerified();
  const { error } = await supabase.from("contact_flags").insert({ contact_id: text(form, "id") });
  if (error && error.code !== "23505") throw new Error(error.message);
  revalidatePath("/contacts");
}

/** A leader looked at the flags and the number is fine: clear them without editing. */
export async function clearFlags(form: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("contact_flags").delete().eq("contact_id", text(form, "id"));
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath("/");
  revalidatePath("/community");
}

export async function addNotice(_prev: ContactState, form: FormData): Promise<ContactState> {
  const [{ supabase }, { t }] = await Promise.all([requireAdmin(), getBaseDict()]);
  const body = text(form, "body").slice(0, 300);
  const endsOn = text(form, "ends_on");
  if (body.length < 3) return { error: t.contacts.errorNotice };
  const { error } = await supabase.from("community_notices").insert({ body, ends_on: /^\d{4}-\d{2}-\d{2}$/.test(endsOn) ? endsOn : null });
  if (error) return { error: t.errors.generic };
  revalidatePath("/contacts");
  revalidatePath("/");
  revalidatePath("/community");
  return { ok: true };
}

export async function removeNotice(form: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("community_notices").delete().eq("id", text(form, "id"));
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath("/");
  revalidatePath("/community");
}

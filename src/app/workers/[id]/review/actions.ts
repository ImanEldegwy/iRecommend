"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireVerified } from "@/lib/auth";
import { getBaseDict } from "@/lib/i18n";
import { MAX_PHOTOS } from "@/lib/data";
import { latinDigits, text } from "@/lib/validation";
import { removeMyOrphanFiles } from "@/lib/storage-cleanup";

export type ReviewState = { error?: string } | undefined;

function rating(form: FormData, key: string) {
  const n = Number(form.get(key));
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

export async function createReview(workerId: string, _prev: ReviewState, form: FormData): Promise<ReviewState> {
  const [{ supabase, userId }, { t }] = await Promise.all([requireVerified(), getBaseDict()]);

  const tradeId = Number(form.get("trade_id"));
  const month = text(form, "job_month"); // "2026-11"
  const priceLevel = text(form, "price_level");
  const description = text(form, "description");
  const hire = text(form, "would_hire_again");
  const amountRaw = latinDigits(text(form, "amount_egp")).replace(/[^\d]/g, "");
  const ratings = {
    rating_overall: rating(form, "rating_overall"),
    rating_quality: rating(form, "rating_quality"),
    rating_price: rating(form, "rating_price"),
    rating_punctuality: rating(form, "rating_punctuality"),
    rating_cleanliness: rating(form, "rating_cleanliness"),
  };
  const paths = form.getAll("photo_path").map(String);
  const hashes = form.getAll("photo_hash").map(String);

  if (!Number.isInteger(tradeId) || !/^\d{4}-\d{2}$/.test(month) || !["budget", "mid", "premium"].includes(priceLevel)
      || !["yes", "no"].includes(hire) || ratings.rating_overall === null) {
    return { error: t.errors.required };
  }
  if (description.length < 30) return { error: t.errors.description };
  if (paths.length < 1 || paths.length > MAX_PHOTOS || paths.length !== hashes.length) return { error: t.errors.photos };
  // Photos must be ones this owner uploaded to their own folder.
  if (paths.some((p) => !p.startsWith(`${userId}/`) || p.includes("..")) || hashes.some((h) => !/^[0-9a-f]{64}$/.test(h))) {
    return { error: t.errors.notAllowed };
  }

  const { data: review, error } = await supabase
    .from("reviews")
    .insert({
      worker_id: workerId,
      author_id: userId,
      trade_id: tradeId,
      job_date: `${month}-01`,
      ...ratings,
      price_level: priceLevel,
      amount_egp: amountRaw ? Math.min(Number(amountRaw), 100_000_000) : null,
      description,
      would_hire_again: hire === "yes",
    })
    .select("id")
    .single();
  if (error?.message.includes("Daily limit")) return { error: t.errors.dailyLimit };
  if (error || !review) return { error: t.errors.generic };

  const { error: photoError } = await supabase
    .from("review_photos")
    .insert(paths.map((path, i) => ({ review_id: review.id, path, sha256: hashes[i] })));
  if (photoError) {
    await supabase.from("reviews").delete().eq("id", review.id);
    return { error: t.errors.generic };
  }

  // A worker reviewed for a new trade gets that trade added to their profile.
  await supabase.from("worker_trades").upsert({ worker_id: workerId, trade_id: tradeId }, { ignoreDuplicates: true });

  revalidatePath(`/workers/${workerId}`);
  await removeMyOrphanFiles(supabase);
  redirect(`/workers/${workerId}?trade=${tradeId}&posted=1`);
}

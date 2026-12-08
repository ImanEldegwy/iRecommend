import { MAX_PHOTOS } from "@/lib/data";
import type { Dict } from "@/lib/i18n";
import { latinDigits, text } from "@/lib/validation";

function rating(form: FormData, key: string) {
  const n = Number(form.get(key));
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

export type ReviewInput = {
  job_date: string;
  rating_overall: number;
  rating_quality: number | null;
  rating_price: number | null;
  rating_punctuality: number | null;
  rating_cleanliness: number | null;
  price_level: string;
  amount_egp: number | null;
  description: string;
  would_hire_again: boolean;
  paths: string[];
  hashes: string[];
};

/** Reads and checks the review fields shared by "Write a review" and "Recommend someone". */
export function readReview(form: FormData, userId: string, t: Pick<Dict, "errors">): { error: string } | { review: ReviewInput } {
  const month = text(form, "job_month"); // "2026-11"
  const priceLevel = text(form, "price_level");
  const description = text(form, "description");
  const hire = text(form, "would_hire_again");
  const amountRaw = latinDigits(text(form, "amount_egp")).replace(/[^\d]/g, "");
  const overall = rating(form, "rating_overall");
  const paths = form.getAll("photo_path").map(String);
  const hashes = form.getAll("photo_hash").map(String);

  if (!/^\d{4}-\d{2}$/.test(month) || !["budget", "mid", "premium"].includes(priceLevel) || !["yes", "no"].includes(hire) || overall === null) {
    return { error: t.errors.required };
  }
  if (description.length < 30) return { error: t.errors.description };
  if (paths.length < 1 || paths.length > MAX_PHOTOS || paths.length !== hashes.length) return { error: t.errors.photos };
  // Photos must be ones this member uploaded to their own folder.
  if (paths.some((p) => !p.startsWith(`${userId}/`) || p.includes("..")) || hashes.some((h) => !/^[0-9a-f]{64}$/.test(h))) {
    return { error: t.errors.notAllowed };
  }
  return {
    review: {
      job_date: `${month}-01`,
      rating_overall: overall,
      rating_quality: rating(form, "rating_quality"),
      rating_price: rating(form, "rating_price"),
      rating_punctuality: rating(form, "rating_punctuality"),
      rating_cleanliness: rating(form, "rating_cleanliness"),
      price_level: priceLevel,
      amount_egp: amountRaw ? Math.min(Number(amountRaw), 100_000_000) : null,
      description,
      would_hire_again: hire === "yes",
      paths,
      hashes,
    },
  };
}

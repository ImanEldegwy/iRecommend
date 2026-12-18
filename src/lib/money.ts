import { latinDigits } from "@/lib/validation";
import type { Lang } from "@/lib/i18n";

/** "1,250.50" or "١٢٥٠" -> 1250.5; null if it isn't a positive amount. */
export function parseAmount(raw: string): number | null {
  const cleaned = latinDigits(raw).replace(/[,\s٬]/g, "").replace("٫", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n > 0 && n <= 10_000_000 ? Math.round(n * 100) / 100 : null;
}

/** 1250.5 -> "1,250.5" / "١٬٢٥٠٫٥". */
export function formatEgp(n: number | string | null | undefined, lang: Lang) {
  return Number(n ?? 0).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { maximumFractionDigits: 2 });
}

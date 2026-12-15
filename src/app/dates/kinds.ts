export const KINDS = ["holiday", "break", "exam", "assessment", "parents", "event", "staff", "term"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_ICONS: Record<Kind, string> = {
  holiday: "🎉",
  break: "🏖️",
  exam: "📝",
  assessment: "📊",
  parents: "👨‍👩‍👧",
  event: "🎭",
  staff: "🧑‍🏫",
  term: "🏫",
};

/** Colors follow the usual school-calendar legend so parents recognise them. */
export const KIND_STYLES: Record<Kind, string> = {
  holiday: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  break: "bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
  exam: "bg-violet-100 text-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  assessment: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200",
  parents: "bg-orange-100 text-orange-900 dark:bg-orange-950/50 dark:text-orange-200",
  event: "bg-pink-100 text-pink-900 dark:bg-pink-950/50 dark:text-pink-200",
  staff: "bg-stone-200 text-stone-900 dark:bg-stone-800 dark:text-stone-200",
  term: "bg-red-100 text-red-900 dark:bg-red-950/50 dark:text-red-200",
};

/** Today in Cairo as yyyy-mm-dd. */
export function cairoToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
}

/** Whole days from today to a yyyy-mm-dd date (0 = today). */
export function daysUntil(day: string, today = cairoToday()) {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

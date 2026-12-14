import Link from "next/link";
import type { Suggestions } from "@/lib/suggest";

export type SuggestionLabels = {
  title: string;
  note: string;
  providers: string;
  questions: string;
  starsSoon: string;
  solved: string;
};

/**
 * "Suggested from your community", on the Ask form and on a question's page: a slim list, one line per
 * suggestion, so it reads like a short answer rather than a big box.
 */
export function AskSuggestions({ s, t, newTab = false }: { s: Suggestions; t: SuggestionLabels; newTab?: boolean }) {
  if (s.providers.length === 0 && s.questions.length === 0) return null;
  const target = newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  const title = t.title.replace(/^✨\s*/, "");
  const row = "flex items-center gap-2 px-3 py-2 text-sm transition hover:bg-white/70 dark:hover:bg-white/5";

  return (
    <section
      className="overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 shadow-sm dark:border-amber-900/60 dark:from-amber-950/40 dark:to-orange-950/30"
      aria-label={title}
      title={t.note}
    >
      <h2 className="flex items-center gap-1.5 px-3 pt-2.5 pb-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
        <span aria-hidden>✨</span> {title}
      </h2>
      <ul className="divide-y divide-amber-200/70 dark:divide-amber-900/50">
        {s.providers.map((p) => (
          <li key={p.worker_id}>
            <Link href={`/workers/${p.worker_id}?trade=${p.trade_id}`} {...target} className={row}>
              <span aria-hidden className="w-6 shrink-0 text-center">{p.icon}</span>
              <span className="min-w-0 flex-1 truncate">
                <span className="font-bold" dir="auto">{p.name}</span>
                <span className="text-muted"> · {p.trade}</span>
              </span>
              {p.rating != null && (
                <span className="shrink-0 text-xs font-bold text-amber-600">★ {p.rating.toFixed(1)}</span>
              )}
            </Link>
          </li>
        ))}
        {s.questions.map((q) => (
          <li key={q.id}>
            <Link href={`/ask/${q.id}`} {...target} className={row}>
              <span aria-hidden className="w-6 shrink-0 text-center">💬</span>
              <span className="min-w-0 flex-1 truncate font-semibold" dir="auto">{q.title}</span>
              <span className="shrink-0 text-xs text-muted">
                {q.solved ? <span className="font-bold text-accent">✓ {t.solved}</span> : q.answers}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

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

const ROW = "flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-background";
const ICON = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg";

/** The "Suggested from your community" card, on the Ask form and on a question's page. */
export function AskSuggestions({ s, t, newTab = false }: { s: Suggestions; t: SuggestionLabels; newTab?: boolean }) {
  if (s.providers.length === 0 && s.questions.length === 0) return null;
  const target = newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  const both = s.providers.length > 0 && s.questions.length > 0;
  const title = t.title.replace(/^✨\s*/, "");
  return (
    <section className="card p-4" aria-label={title}>
      <header className="flex items-start gap-3 border-b border-border pb-3">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-400 text-base shadow-sm">✨</span>
        <div className="min-w-0">
          <h2 className="font-bold leading-tight">{title}</h2>
          <p className="mt-0.5 text-xs text-muted">{t.note}</p>
        </div>
      </header>

      {s.providers.length > 0 && (
        <div className="mt-2">
          {both && <h3 className="px-2 pt-1 text-[11px] font-bold uppercase tracking-wide text-muted">{t.providers}</h3>}
          <ul>
            {s.providers.map((p) => (
              <li key={p.worker_id}>
                <Link href={`/workers/${p.worker_id}?trade=${p.trade_id}`} {...target} className={ROW}>
                  <span aria-hidden className={ICON}>{p.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold" dir="auto">{p.name}</span>
                    <span className="block truncate text-xs text-muted">{p.trade}</span>
                  </span>
                  {p.rating != null ? (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                      ★ {p.rating.toFixed(1)} <span className="font-normal opacity-70">({p.reviewers})</span>
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-background px-2.5 py-1 text-[11px] text-muted">{t.starsSoon}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {s.questions.length > 0 && (
        <div className={both ? "mt-2 border-t border-border pt-2" : "mt-2"}>
          {both && <h3 className="px-2 pt-1 text-[11px] font-bold uppercase tracking-wide text-muted">{t.questions}</h3>}
          <ul>
            {s.questions.map((q) => (
              <li key={q.id}>
                <Link href={`/ask/${q.id}`} {...target} className={ROW}>
                  <span aria-hidden className={ICON}>💬</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold" dir="auto">{q.title}</span>
                    <span className="block text-xs text-muted">💬 {q.answers}</span>
                  </span>
                  {q.solved && <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent">✓ {t.solved}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

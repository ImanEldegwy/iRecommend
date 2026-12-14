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

/** The "Suggested from your community" card, on the Ask form and on a question's page. */
export function AskSuggestions({ s, t, newTab = false }: { s: Suggestions; t: SuggestionLabels; newTab?: boolean }) {
  if (s.providers.length === 0 && s.questions.length === 0) return null;
  const target = newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <section className="card space-y-3" aria-label={t.title}>
      <div>
        <h2 className="text-sm font-bold">✨ {t.title}</h2>
        <p className="text-xs text-muted">{t.note}</p>
      </div>
      {s.providers.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-muted">⭐ {t.providers}</h3>
          <ul className="space-y-1.5">
            {s.providers.map((p) => (
              <li key={p.worker_id}>
                <Link href={`/workers/${p.worker_id}?trade=${p.trade_id}`} {...target}
                  className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 transition hover:border-accent">
                  <span aria-hidden className="text-xl">{p.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold" dir="auto">{p.name}</span>
                    <span className="block text-xs text-muted">{p.trade}</span>
                  </span>
                  <span className="shrink-0 text-sm font-bold">
                    {p.rating != null ? <>★ {p.rating.toFixed(1)} <span className="font-normal text-muted">({p.reviewers})</span></> : <span className="text-xs font-normal text-muted">{t.starsSoon}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {s.questions.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-muted">💬 {t.questions}</h3>
          <ul className="space-y-1.5">
            {s.questions.map((q) => (
              <li key={q.id}>
                <Link href={`/ask/${q.id}`} {...target}
                  className="block rounded-xl border border-border bg-background px-3 py-2 transition hover:border-accent">
                  <span className="block font-semibold" dir="auto">{q.title}</span>
                  <span className="block text-xs text-muted">
                    💬 {q.answers}{q.solved && <> · <span className="font-semibold text-accent">{t.solved}</span></>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

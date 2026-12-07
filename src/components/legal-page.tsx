import type { LegalDoc } from "@/lib/legal";
import { LEGAL_UPDATED } from "@/lib/legal";
import { formatDate, type Lang } from "@/lib/i18n";

export function LegalPage({ doc, lang }: { doc: LegalDoc; lang: Lang }) {
  return (
    <article className="card space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-extrabold">{doc.title}</h1>
        <p className="text-xs text-muted">{formatDate(LEGAL_UPDATED, lang)}</p>
        <p className="pt-2">{doc.intro}</p>
      </header>
      {doc.sections.map((section) => (
        <section key={section.title} className="space-y-2">
          <h2 className="text-lg font-bold">{section.title}</h2>
          <ul className="list-disc space-y-1.5 ps-5 text-sm leading-relaxed">
            {section.body.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

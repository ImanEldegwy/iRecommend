import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { formatDate, getDict } from "@/lib/i18n";
import { ContactSearch } from "../contacts/contact-search";
import { GuideForm, type GuideFormLabels } from "./guide-form";
import { removeGuide } from "./actions";
import { TOPIC_ICONS, TOPIC_WORDS, TOPICS, type Topic } from "./topics";

type Entry = { id: string; topic: Topic; question: string; answer: string; sort: number; updated_at: string };

/** Short questions and answers from the school handbook or the community's rules. Leaders keep it up to date. */
export default async function GuidePage() {
  const [{ supabase, community, isLeader }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const tg = t.guide;
  const school = community.kind === "school";
  const { data } = await supabase
    .from("community_guide")
    .select("id, topic, question, answer, sort, updated_at")
    .order("sort")
    .order("question")
    .returns<Entry[]>();
  const entries = data ?? [];
  const byTopic = new Map<Topic, Entry[]>();
  for (const e of entries) byTopic.set(e.topic, [...(byTopic.get(e.topic) ?? []), e]);

  const topicOptions = TOPICS.map((tp) => ({ value: tp, label: `${TOPIC_ICONS[tp]} ${tg.topics[tp]}` }));
  const labels: GuideFormLabels = {
    fTopic: tg.fTopic, fQuestion: tg.fQuestion, fQuestionPlaceholder: tg.fQuestionPlaceholder, fAnswer: tg.fAnswer,
    fAnswerPlaceholder: tg.fAnswerPlaceholder, fSort: tg.fSort, fSortHint: tg.fSortHint, save: tg.save,
  };

  const item = (e: Entry) => (
    <li key={e.id} className="py-2 first:pt-0 last:pb-0" data-search={`${e.question} ${e.answer} ${tg.topics[e.topic]} ${TOPIC_WORDS[e.topic]}`}>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start justify-between gap-3 rounded-lg py-1 font-bold">
          <span dir="auto">{e.question}</span>
          <span aria-hidden className="shrink-0 text-muted transition group-open:rotate-180">⌄</span>
        </summary>
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed" dir="auto">{e.answer}</p>
        <p className="mt-1 text-xs text-muted">{tg.updated(formatDate(e.updated_at, lang, true))}</p>
        {isLeader && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer font-semibold text-accent">✏️ {tg.edit}</summary>
            <GuideForm topics={topicOptions} labels={labels} initial={e} />
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold text-danger">🗑️ {tg.remove}</summary>
              <form action={removeGuide} className="mt-2 flex items-center gap-2">
                <input type="hidden" name="id" value={e.id} />
                <span>{tg.removeConfirm}</span>
                <button className="rounded-lg bg-danger px-3 py-1 font-bold text-white">{tg.remove}</button>
              </form>
            </details>
          </details>
        )}
      </details>
    </li>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/community" className="text-sm font-semibold text-accent hover:underline">› {tg.back}</Link>
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white shadow-lg">
        <h1 className="text-2xl font-extrabold">📖 {school ? tg.titleSchool : tg.title}</h1>
        <p className="mt-1 text-sm text-white/90">{school ? tg.introSchool : tg.intro}</p>
      </section>

      {entries.length > 0 && <ContactSearch label={tg.search} placeholder={tg.searchPlaceholder} noMatch={tg.noMatch} />}

      {entries.length > 0 && (
        <nav className="flex flex-wrap gap-2" aria-label={tg.fTopic}>
          {TOPICS.filter((tp) => byTopic.has(tp)).map((tp) => (
            <a key={tp} href={`#${tp}`} className="rounded-full border border-border bg-surface px-3 py-1 text-sm font-semibold hover:bg-background">
              {TOPIC_ICONS[tp]} {tg.topics[tp]}
            </a>
          ))}
        </nav>
      )}

      {isLeader && (
        <section className="card border-dashed">
          <details>
            <summary className="cursor-pointer font-bold text-accent">＋ {tg.add}</summary>
            <p className="hint mt-1">{tg.leaderHint}</p>
            <GuideForm topics={topicOptions} labels={labels} initial={{ topic: "timings", question: "", answer: "", sort: 100 }} />
          </details>
        </section>
      )}

      {entries.length === 0 && <p className="card text-sm text-muted">{tg.empty}</p>}

      {TOPICS.map((tp) => {
        const list = byTopic.get(tp);
        if (!list) return null;
        return (
          <section key={tp} id={tp} className="card scroll-mt-20" data-block>
            <h2 className="mb-2 text-lg font-extrabold">{TOPIC_ICONS[tp]} {tg.topics[tp]}</h2>
            <ul className="divide-y divide-border">{list.map(item)}</ul>
          </section>
        );
      })}

      {school && entries.length > 0 && <p className="text-xs text-muted">{tg.disclaimer}</p>}
    </div>
  );
}

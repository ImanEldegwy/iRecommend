import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { getTopics, getTrades, tradeName } from "@/lib/data";
import { TopicFilter } from "./topic-filter";

type QuestionRow = {
  id: string;
  title: string;
  trade_id: number | null;
  topic_id: number | null;
  status: string;
  last_activity_at: string;
  author: { full_name: string } | null;
  member: { building: string; member_type: string | null } | null;
  answers: { count: number }[];
};

export default async function AskPage({ searchParams }: PageProps<"/ask">) {
  const [{ supabase, isLeader, community }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const [trades, topics] = await Promise.all([getTrades(supabase), getTopics(supabase, community.kind)]);
  const topic = topics.find((tp) => tp.slug === sp.topic);

  let query = supabase
    .from("questions")
    .select("id, title, trade_id, topic_id, status, last_activity_at, author:profiles(full_name), member:memberships(building, member_type), answers(count)")
    .order("last_activity_at", { ascending: false })
    .limit(50);
  // Hidden questions are only listed for admins; hidden answers are never counted.
  if (!isLeader) query = query.eq("status", "visible");
  if (topic) query = query.eq("topic_id", topic.id);
  query = query.eq("answers.status", "visible");
  const { data } = await query.returns<QuestionRow[]>();
  const questions = data ?? [];
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));
  const topicById = new Map(topics.map((tp) => [tp.id, tp]));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{t.ask.title}</h1>
          <p className="text-sm text-muted">{t.ask.intro}</p>
        </div>
        <Link href={topic ? `/ask/new?topic=${topic.slug}` : "/ask/new"} className="btn shrink-0">＋ {t.ask.askButton}</Link>
      </div>

      <TopicFilter label={t.ask.topic} allLabel={t.ask.allTopics} value={topic?.slug ?? ""}
        topics={topics.map((tp) => ({ slug: tp.slug, label: `${tp.icon} ${tradeName(tp, lang)}` }))} />

      {questions.length === 0 && <p className="card text-muted">{t.ask.none}</p>}
      <ul className="space-y-2">
        {questions.map((q) => {
          const count = q.answers[0]?.count ?? 0;
          const tr = q.trade_id ? tradeById.get(q.trade_id) : undefined;
          const tp = q.topic_id ? topicById.get(q.topic_id) : undefined;
          return (
            <li key={q.id}>
              <Link href={`/ask/${q.id}`} className="card block space-y-1 hover:border-accent">
                <p className="font-bold" dir="auto">{q.title}</p>
                <p className="text-xs text-muted">
                  {tp && `${tp.icon} ${tradeName(tp, lang)} · `}
                  {tr && `${tr.icon} ${tradeName(tr, lang)} · `}
                  {q.author && t.ask.by(q.author.full_name.split(" ")[0], placeLabel(t, community.kind, q.member))} · {formatDate(q.last_activity_at, lang, true)}
                </p>
                <p className={`text-sm font-semibold ${count ? "text-accent" : "text-muted"}`}>💬 {t.ask.answers(count)}</p>
                {q.status === "hidden" && <p className="text-xs font-semibold text-danger">{t.ask.hidden}</p>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

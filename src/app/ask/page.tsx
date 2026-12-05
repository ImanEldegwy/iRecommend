import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { getTrades, tradeName } from "@/lib/data";

type QuestionRow = {
  id: string;
  title: string;
  trade_id: number | null;
  status: string;
  last_activity_at: string;
  author: { full_name: string } | null;
  member: { building: string } | null;
  answers: { count: number }[];
};

export default async function AskPage({ searchParams }: PageProps<"/ask">) {
  const [{ supabase, isLeader }, { t, lang }, params] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const trades = await getTrades(supabase);
  const trade = Number(Array.isArray(params.trade) ? params.trade[0] : params.trade) || null;

  let query = supabase
    .from("questions")
    .select("id, title, trade_id, status, last_activity_at, author:profiles(full_name), member:memberships(building), answers(count)")
    .order("last_activity_at", { ascending: false })
    .limit(50);
  // Hidden questions are only listed for admins; hidden answers are never counted.
  if (!isLeader) query = query.eq("status", "visible");
  query = query.eq("answers.status", "visible");
  if (trade) query = query.eq("trade_id", trade);
  const { data } = await query.returns<QuestionRow[]>();
  const questions = data ?? [];
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{t.ask.title}</h1>
          <p className="text-sm text-muted">{t.ask.intro}</p>
        </div>
        <Link href="/ask/new" className="btn shrink-0">＋ {t.ask.askButton}</Link>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Link href="/ask" className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${!trade ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}>
          {t.search.allTrades}
        </Link>
        {trades.map((tr) => (
          <Link
            key={tr.id}
            href={`/ask?trade=${tr.id}`}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${trade === tr.id ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
          >
            {tr.icon} {tradeName(tr, lang)}
          </Link>
        ))}
      </div>

      {questions.length === 0 && <p className="card text-muted">{t.ask.none}</p>}
      <ul className="space-y-2">
        {questions.map((q) => {
          const count = q.answers[0]?.count ?? 0;
          const tr = q.trade_id ? tradeById.get(q.trade_id) : undefined;
          return (
            <li key={q.id}>
              <Link href={`/ask/${q.id}`} className="card block space-y-1 hover:border-accent">
                <p className="font-bold" dir="auto">{q.title}</p>
                <p className="text-xs text-muted">
                  {tr && `${tr.icon} ${tradeName(tr, lang)} · `}
                  {q.author && t.ask.by(q.author.full_name.split(" ")[0], q.member?.building ?? "")} · {formatDate(q.last_activity_at, lang, true)}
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

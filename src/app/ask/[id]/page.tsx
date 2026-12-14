import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { placeLabel } from "@/lib/places";
import { notFound } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { getTopics, getTrades, tradeName } from "@/lib/data";
import { headers } from "next/headers";
import { getSuggestions } from "@/lib/suggest";
import { AskSuggestions } from "@/components/ask-suggestions";
import { setBestAnswer, setPostHidden, toggleThanks } from "../actions";
import { AnswerForm } from "./answer-form";
import { ReportButton } from "@/components/report-button";
import { reportLabels } from "@/app/report-labels";

type Author = { id: string; full_name: string } | null;
type Member = { building: string; member_type: string | null } | null;
type Question = { id: string; title: string; body: string | null; trade_id: number | null; topic_id: number | null; status: string; best_answer_id: string | null; created_at: string; author: Author; member: Member };
type Answer = { id: string; body: string; status: string; created_at: string; author: Author; member: Member; worker: { id: string; name: string } | null };

/** A round initial, so each post reads like a message from a person. */
function Avatar({ name, small = false }: { name?: string; small?: boolean }) {
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-bold text-accent ${small ? "h-8 w-8 text-sm" : "h-10 w-10"}`}>
      {(name ?? "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

function HideButton({ kind, id, questionId, hidden, label }: { kind: "question" | "answer"; id: string; questionId: string; hidden: boolean; label: string }) {
  return (
    <form action={setPostHidden}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="question_id" value={questionId} />
      <input type="hidden" name="hidden" value={hidden ? "0" : "1"} />
      <button className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs font-semibold text-muted hover:text-danger">
        {hidden ? <Eye aria-hidden className="h-3.5 w-3.5" /> : <EyeOff aria-hidden className="h-3.5 w-3.5" />} {label}
      </button>
    </form>
  );
}

export default async function QuestionPage({ params }: PageProps<"/ask/[id]">) {
  const [{ supabase, isLeader, userId, community }, { t, lang }, { id }] = await Promise.all([requireVerified(), getDict(), params]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const isAdmin = isLeader;

  const [{ data: question }, { data: answerData }, { data: workerData }, trades, topics, { data: thanksData }, hdrs] = await Promise.all([
    supabase
      .from("questions")
      .select("id, title, body, trade_id, topic_id, status, best_answer_id, created_at, author:profiles(id, full_name), member:memberships(building, member_type)")
      .eq("id", id)
      .maybeSingle<Question>(),
    supabase
      .from("answers")
      .select("id, body, status, created_at, author:profiles!answers_author_id_fkey(id, full_name), member:memberships(building, member_type), worker:workers(id, name)")
      .eq("question_id", id)
      .order("created_at", { ascending: true })
      .returns<Answer[]>(),
    supabase.from("workers").select("id, name, phone").is("merged_into", null).order("name").limit(500),
    getTrades(supabase),
    getTopics(supabase, community.kind),
    supabase.from("answer_thanks").select("answer_id, user_id, answer:answers!inner(question_id)").eq("answer.question_id", id)
      .returns<{ answer_id: string; user_id: string }[]>(),
    headers(),
  ]);
  // Hidden posts are only shown to admins, not to their authors or anyone else.
  if (!question || (question.status === "hidden" && !isAdmin)) notFound();
  const isAsker = question.author?.id === userId;
  // Opening the question clears its notifications.
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("question_id", id).is("read_at", null);
  const answers = (answerData ?? []).filter((a) => isAdmin || a.status !== "hidden");
  const tr = question.trade_id ? trades.find((x) => x.id === question.trade_id) : undefined;
  const tp = question.topic_id ? topics.find((x) => x.id === question.topic_id) : undefined;
  const thanks = new Map<string, { n: number; mine: boolean }>();
  for (const r of thanksData ?? []) {
    const x = thanks.get(r.answer_id) ?? { n: 0, mine: false };
    thanks.set(r.answer_id, { n: x.n + 1, mine: x.mine || r.user_id === userId });
  }
  // The best answer comes first; the rest stay in the order they were written.
  const best = answers.find((a) => a.id === question.best_answer_id && a.status === "visible");
  const ordered = best ? [best, ...answers.filter((a) => a !== best)] : answers;
  const visibleCount = answers.filter((a) => a.status === "visible").length;
  const link = `https://${hdrs.get("host")}/ask/${question.id}`;
  const shareHref = `https://wa.me/?text=${encodeURIComponent(t.ask.shareText(question.title, link))}`;
  const suggestions = question.status === "visible"
    ? await getSuggestions(supabase, { title: question.title, body: question.body, tradeId: question.trade_id, topicSlug: tp?.slug, excludeId: question.id, lang, trades })
    : { providers: [], questions: [] };
  const who = (a: Author, m: Member) => (a ? t.ask.by(a.full_name.split(" ")[0], placeLabel(t, community.kind, m)) : "");

  const pill = "inline-flex h-8 items-center gap-1 rounded-full border border-border px-3 text-xs font-semibold transition hover:bg-background";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/ask" className="text-sm font-semibold text-accent">← {t.ask.title}</Link>

      {/* The question */}
      <article className="card p-4 sm:p-5">
        <header className="flex items-center gap-3">
          <Avatar name={question.author?.full_name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{who(question.author, question.member)}</p>
            <p className="text-xs text-muted">
              {formatDate(question.created_at, lang, true)}
              {tp && <> · {tradeName(tp, lang)}</>}
              {tr && <> · {tradeName(tr, lang)}</>}
            </p>
          </div>
          {best && <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent">✓ {t.ask.solved}</span>}
        </header>
        <h1 className="mt-3 text-xl font-bold leading-snug" dir="auto">{question.title}</h1>
        {question.body && <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed" dir="auto">{question.body}</p>}
        {question.status === "hidden" && <p className="mt-2 text-xs font-semibold text-danger">{t.ask.hidden}</p>}
        <footer className="mt-3 flex flex-wrap items-center gap-1 border-t border-border pt-2">
          {question.status === "visible" && (
            <a href={shareHref} target="_blank" rel="noopener noreferrer" className={pill}>{t.ask.shareWhatsapp}</a>
          )}
          <span className="ms-auto flex flex-wrap items-center">
            {!isAsker && <ReportButton kind="question" id={question.id} path={`/ask/${question.id}`} t={reportLabels(t)} />}
            {isAdmin && (
              <HideButton kind="question" id={question.id} questionId={question.id} hidden={question.status === "hidden"}
                label={question.status === "hidden" ? t.ask.unhide : t.ask.hide} />
            )}
          </span>
        </footer>
        {question.status === "visible" && isAsker && !best && answers.length === 0 && <p className="mt-1 text-xs text-muted">{t.ask.shareHint}</p>}
      </article>

      {/* Answers, in one list */}
      <section className="space-y-2">
        <h2 className="px-1 text-sm font-bold text-muted">{t.ask.answers(visibleCount)}</h2>
        {isAsker && !best && visibleCount > 0 && answers.some((a) => a.author?.id !== userId) && (
          <p className="px-1 text-xs text-muted">{t.ask.bestHint}</p>
        )}
        {answers.length === 0 ? (
          <p className="card text-sm text-muted">{t.ask.noAnswersShare}</p>
        ) : (
          <ul className="card divide-y divide-border p-0">
            {ordered.map((a) => {
              const th = thanks.get(a.id) ?? { n: 0, mine: false };
              const isBest = a === best;
              const mineAnswer = a.author?.id === userId;
              return (
                <li key={a.id} className={`p-4 ${a.status === "hidden" ? "opacity-60" : ""} ${isBest ? "rounded-2xl bg-accent-soft/60" : ""}`}>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={a.author?.full_name} small />
                    <p className="min-w-0 flex-1 truncate text-xs text-muted">
                      <span className="font-semibold text-foreground">{who(a.author, a.member)}</span>
                      {a.author && a.author.id === question.author?.id && (
                        <span className="ms-1 rounded-full bg-accent-soft px-1.5 py-0.5 font-semibold text-accent">{t.ask.asker}</span>
                      )}
                      {" · "}{formatDate(a.created_at, lang, true)}
                    </p>
                    {isBest && <span className="shrink-0 text-xs font-bold text-accent">{t.ask.bestAnswer}</span>}
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed" dir="auto">{a.body}</p>
                  {a.worker && (
                    <Link href={`/workers/${a.worker.id}`} className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent-soft px-3 py-1 text-sm font-bold">
                      <span dir="auto">{a.worker.name}</span>
                    </Link>
                  )}
                  {a.status === "hidden" && <p className="mt-1 text-xs font-semibold text-danger">{t.ask.hidden}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    {a.status === "visible" && question.status === "visible" && (
                      <>
                        {!mineAnswer ? (
                          <form action={toggleThanks}>
                            <input type="hidden" name="question_id" value={question.id} />
                            <input type="hidden" name="answer_id" value={a.id} />
                            <button aria-pressed={th.mine} className={`${pill} ${th.mine ? "border-accent bg-accent-soft text-accent" : ""}`}>
                              {th.mine ? t.ask.thanked : t.ask.thank}{th.n > 0 && ` · ${th.n}`}
                            </button>
                          </form>
                        ) : (
                          th.n > 0 && <span className="px-1 text-xs font-semibold text-accent">{t.ask.thanksCount(th.n)}</span>
                        )}
                        {isAsker && !mineAnswer && (
                          <form action={setBestAnswer}>
                            <input type="hidden" name="question_id" value={question.id} />
                            <input type="hidden" name="answer_id" value={isBest ? "" : a.id} />
                            <button className={isBest ? "h-8 px-2 text-xs font-semibold text-muted underline" : `${pill} border-accent text-accent`}>
                              {isBest ? t.ask.unmarkBest : t.ask.markBest}
                            </button>
                          </form>
                        )}
                      </>
                    )}
                    <span className="ms-auto flex flex-wrap items-center">
                      {!mineAnswer && <ReportButton kind="answer" id={a.id} path={`/ask/${question.id}`} t={reportLabels(t)} />}
                      {isAdmin && (
                        <HideButton kind="answer" id={a.id} questionId={question.id} hidden={a.status === "hidden"}
                          label={a.status === "hidden" ? t.ask.unhide : t.ask.hide} />
                      )}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AskSuggestions s={suggestions}
        t={{ title: t.ask.suggestTitle, note: t.ask.suggestNote, providers: t.ask.suggestProviders, questions: t.ask.suggestQuestions, starsSoon: t.ask.starsSoon, solved: t.ask.solved }} />

      {question.status === "visible" && (
        <AnswerForm
          questionId={question.id}
          workers={(workerData ?? []).map((w) => ({ id: w.id, label: w.name }))}
          t={{
            yourAnswer: isAsker ? t.ask.yourReply : t.ask.yourAnswer,
            linkWorker: t.ask.linkWorker,
            noWorker: t.ask.noWorker,
            addWorkerHint: t.ask.addWorkerHint,
            postAnswer: isAsker ? t.ask.sendReply : t.ask.postAnswer,
          }}
          showWorker={!isAsker}
        />
      )}
    </div>
  );
}

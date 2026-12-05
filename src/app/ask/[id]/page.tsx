import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { notFound } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { getTopics, getTrades, tradeName } from "@/lib/data";
import { setPostHidden } from "../actions";
import { AnswerForm } from "./answer-form";
import { ReportButton } from "@/components/report-button";
import { reportLabels } from "@/app/report-labels";

type Author = { id: string; full_name: string } | null;
type Member = { building: string; member_type: string | null } | null;
type Question = { id: string; title: string; body: string | null; trade_id: number | null; topic_id: number | null; status: string; created_at: string; author: Author; member: Member };
type Answer = { id: string; body: string; status: string; created_at: string; author: Author; member: Member; worker: { id: string; name: string } | null };

function HideButton({ kind, id, questionId, hidden, label }: { kind: "question" | "answer"; id: string; questionId: string; hidden: boolean; label: string }) {
  return (
    <form action={setPostHidden}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="question_id" value={questionId} />
      <input type="hidden" name="hidden" value={hidden ? "0" : "1"} />
      <button className="text-xs font-semibold text-danger underline">{label}</button>
    </form>
  );
}

export default async function QuestionPage({ params }: PageProps<"/ask/[id]">) {
  const [{ supabase, isLeader, userId, community }, { t, lang }, { id }] = await Promise.all([requireVerified(), getDict(), params]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const isAdmin = isLeader;

  const [{ data: question }, { data: answerData }, { data: workerData }, trades, topics] = await Promise.all([
    supabase
      .from("questions")
      .select("id, title, body, trade_id, topic_id, status, created_at, author:profiles(id, full_name), member:memberships(building, member_type)")
      .eq("id", id)
      .maybeSingle<Question>(),
    supabase
      .from("answers")
      .select("id, body, status, created_at, author:profiles(id, full_name), member:memberships(building, member_type), worker:workers(id, name)")
      .eq("question_id", id)
      .order("created_at", { ascending: true })
      .returns<Answer[]>(),
    supabase.from("workers").select("id, name, phone").is("merged_into", null).order("name").limit(500),
    getTrades(supabase),
    getTopics(supabase, community.kind),
  ]);
  // Hidden posts are only shown to admins, not to their authors or anyone else.
  if (!question || (question.status === "hidden" && !isAdmin)) notFound();
  const isAsker = question.author?.id === userId;
  // Opening the question clears its notifications.
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("question_id", id).is("read_at", null);
  const answers = (answerData ?? []).filter((a) => isAdmin || a.status !== "hidden");
  const tr = question.trade_id ? trades.find((x) => x.id === question.trade_id) : undefined;
  const tp = question.topic_id ? topics.find((x) => x.id === question.topic_id) : undefined;
  const who = (a: Author, m: Member) => (a ? t.ask.by(a.full_name.split(" ")[0], placeLabel(t, community.kind, m)) : "");

  return (
    <div className="space-y-4">
      <Link href="/ask" className="text-sm font-semibold text-accent">← {t.ask.title}</Link>
      <article className="card space-y-2">
        <h1 className="text-xl font-extrabold" dir="auto">{question.title}</h1>
        {question.body && <p className="whitespace-pre-line" dir="auto">{question.body}</p>}
        <p className="text-xs text-muted">
          {tp && `${tp.icon} ${tradeName(tp, lang)} · `}{tr && `${tr.icon} ${tradeName(tr, lang)} · `}✓ {who(question.author, question.member)} · {formatDate(question.created_at, lang, true)}
        </p>
        {question.status === "hidden" && <p className="text-xs font-semibold text-danger">{t.ask.hidden}</p>}
        {!isAsker && <ReportButton kind="question" id={question.id} path={`/ask/${question.id}`} t={reportLabels(t)} />}
        {isAdmin && (
          <HideButton kind="question" id={question.id} questionId={question.id} hidden={question.status === "hidden"}
            label={question.status === "hidden" ? t.ask.unhide : t.ask.hide} />
        )}
      </article>

      <section className="space-y-2">
        <h2 className="font-bold">💬 {t.ask.answers(answers.filter((a) => a.status === "visible").length)}</h2>
        {answers.length === 0 && <p className="card text-muted">{t.ask.noAnswers}</p>}
        {answers.map((a) => (
          <article key={a.id} className={`card space-y-2 ${a.status === "hidden" ? "opacity-60" : ""}`}>
            <p className="whitespace-pre-line" dir="auto">{a.body}</p>
            {a.worker && (
              <Link href={`/workers/${a.worker.id}`} className="flex items-center gap-2 rounded-xl border border-accent bg-accent-soft px-3 py-2 text-sm font-bold">
                🧰 {a.worker.name} →
              </Link>
            )}
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted">
                ✓ {who(a.author, a.member)}
                {a.author && a.author.id === question.author?.id && (
                  <span className="ms-1 rounded-full bg-accent-soft px-2 py-0.5 font-semibold text-accent">{t.ask.asker}</span>
                )}{" "}
                · {formatDate(a.created_at, lang, true)}
              </p>
              {isAdmin && (
                <HideButton kind="answer" id={a.id} questionId={question.id} hidden={a.status === "hidden"}
                  label={a.status === "hidden" ? t.ask.unhide : t.ask.hide} />
              )}
            </div>
            {a.status === "hidden" && <p className="text-xs font-semibold text-danger">{t.ask.hidden}</p>}
            {a.author?.id !== userId && <ReportButton kind="answer" id={a.id} path={`/ask/${question.id}`} t={reportLabels(t)} />}
          </article>
        ))}
      </section>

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

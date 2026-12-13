import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getTopics, getTrades, tradeName } from "@/lib/data";
import { AskForm } from "./ask-form";

export default async function NewQuestionPage({ searchParams }: PageProps<"/ask/new">) {
  const [{ supabase, community }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const [topics, trades] = await Promise.all([getTopics(supabase, community.kind), getTrades(supabase)]);
  const wanted = typeof sp.topic === "string" ? sp.topic : "";
  // From an empty Trusted category: the question comes pre-written.
  const title = typeof sp.title === "string" ? sp.title.slice(0, 200) : undefined;
  const wantedTrade = Number(typeof sp.trade === "string" ? sp.trade : NaN);
  const trade = trades.find((tr) => tr.id === wantedTrade);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.ask.newTitle}</h1>
      <AskForm
        t={{ questionTitle: t.ask.questionTitle, questionTitlePlaceholder: t.ask.questionTitlePlaceholder, details: t.ask.details, topic: t.ask.topic, trade: t.ask.trade, noTrade: t.ask.noTrade, post: t.ask.post }}
        suggestT={{ title: t.ask.suggestTitle, note: t.ask.suggestNote, providers: t.ask.suggestProviders, questions: t.ask.suggestQuestions, starsSoon: t.ask.starsSoon, solved: t.ask.solved }}
        topics={topics.map((tp) => ({ id: tp.id, label: `${tp.icon} ${tradeName(tp, lang)}` }))}
        homeTopicId={topics.find((tp) => tp.slug === "home")?.id}
        defaultTopic={topics.find((tp) => tp.slug === (trade && (trade.category ?? "home") === "home" ? "home" : wanted))?.id}
        defaultTitle={title}
        defaultTrade={trade?.id}
        trades={trades.map((tr) => ({ id: tr.id, label: `${tr.icon} ${tradeName(tr, lang)}` }))}
      />
    </div>
  );
}

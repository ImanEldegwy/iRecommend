import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getTopics, getTrades, tradeName } from "@/lib/data";
import { aiEnabled } from "@/lib/ai";
import { AskForm } from "./ask-form";

export default async function NewQuestionPage({ searchParams }: PageProps<"/ask/new">) {
  const [{ supabase, community }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const [topics, trades] = await Promise.all([getTopics(supabase, community.kind), getTrades(supabase)]);
  const wanted = typeof sp.topic === "string" ? sp.topic : "";
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.ask.newTitle}</h1>
      <AskForm
        t={{ questionTitle: t.ask.questionTitle, questionTitlePlaceholder: t.ask.questionTitlePlaceholder, details: t.ask.details, topic: t.ask.topic, trade: t.ask.trade, noTrade: t.ask.noTrade, post: t.ask.post,
          checking: t.ask.checking, foundTitle: t.ask.foundTitle, aiNote: t.ask.aiNote, related: t.ask.related,
          askAnyway: t.ask.askAnyway, editAgain: t.ask.editAgain, answers: [0, 1, 2, 3, 4, 5, 6].map((n) => t.ask.answers(n)) }}
        smart={aiEnabled()}
        topics={topics.map((tp) => ({ id: tp.id, label: `${tp.icon} ${tradeName(tp, lang)}` }))}
        homeTopicId={topics.find((tp) => tp.slug === "home")?.id}
        defaultTopic={topics.find((tp) => tp.slug === wanted)?.id}
        trades={trades.map((tr) => ({ id: tr.id, label: `${tr.icon} ${tradeName(tr, lang)}` }))}
      />
    </div>
  );
}

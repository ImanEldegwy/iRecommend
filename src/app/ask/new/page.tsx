import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getTrades, tradeName } from "@/lib/data";
import { AskForm } from "./ask-form";

export default async function NewQuestionPage() {
  const [{ supabase }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const trades = await getTrades(supabase);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.ask.newTitle}</h1>
      <AskForm t={{ questionTitle: t.ask.questionTitle, questionTitlePlaceholder: t.ask.questionTitlePlaceholder, details: t.ask.details, trade: t.ask.trade, noTrade: t.ask.noTrade, post: t.ask.post }} trades={trades.map((tr) => ({ id: tr.id, label: `${tr.icon} ${tradeName(tr, lang)}` }))} />
    </div>
  );
}

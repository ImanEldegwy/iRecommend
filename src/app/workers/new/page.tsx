import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getTrades, tradeName } from "@/lib/data";
import { AddWorkerForm } from "./add-worker-form";

export default async function NewWorkerPage() {
  const [{ supabase }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const trades = await getTrades(supabase);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.addWorker.title}</h1>
      <AddWorkerForm t={t.addWorker} trades={trades.map((tr) => ({ id: tr.id, label: `${tr.icon} ${tradeName(tr, lang)}` }))} />
    </div>
  );
}

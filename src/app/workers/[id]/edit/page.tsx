import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { CATEGORIES, CATEGORY_ICON, getTrades, LEVEL_CATEGORIES, levelLabels, tradeName } from "@/lib/data";
import { displayPhone } from "@/lib/validation";
import { EditWorkerForm } from "./edit-form";
import { mergeWorker, setWorkerLink } from "./actions";

/** The person who added a recommendation, or a leader, fixes its details. Leaders also merge duplicates here. */
export default async function EditWorkerPage({ params }: PageProps<"/workers/[id]/edit">) {
  const [{ supabase, userId, isLeader }, { t, lang }, { id }] = await Promise.all([requireVerified(), getDict(), params]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: worker } = await supabase
    .from("workers")
    .select("id, name, phone, created_by, merged_into, link_provider, grade_levels, curricula, worker_trades(trade_id)")
    .eq("id", id)
    .maybeSingle();
  if (!worker) notFound();
  if (worker.merged_into) redirect(`/workers/${worker.merged_into}`);
  if (!isLeader && worker.created_by !== userId) redirect(`/workers/${id}`);

  const [trades, { data: others }] = await Promise.all([
    getTrades(supabase),
    isLeader
      ? supabase.from("workers").select("id, name, phone").is("merged_into", null).neq("id", id).order("name").limit(1000)
      : Promise.resolve({ data: [] as { id: string; name: string; phone: string }[] }),
  ]);
  const a = t.addWorker;
  const tradeIds = worker.worker_trades.map((wt: { trade_id: number }) => wt.trade_id);
  const teaches =
    worker.grade_levels.length > 0 || worker.curricula.length > 0 ||
    trades.some((tr) => tradeIds.includes(tr.id) && LEVEL_CATEGORIES.includes(tr.category ?? "home"));

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link href={`/workers/${id}`} className="text-sm font-semibold text-accent">← {worker.name}</Link>
      <h1 className="text-2xl font-extrabold">{a.editTitle}</h1>
      <p className="text-sm text-muted">{a.editHint}</p>
      <EditWorkerForm
        t={a}
        worker={{ id, name: worker.name, phone: displayPhone(worker.phone), tradeIds, levels: worker.grade_levels, curricula: worker.curricula }}
        levels={teaches ? levelLabels(t) : undefined}
        groups={CATEGORIES.map((c) => ({
          label: `${CATEGORY_ICON[c]} ${t.categories[c]}`,
          trades: trades.filter((tr) => (tr.category ?? "home") === c).map((tr) => ({ id: tr.id, label: `${tr.icon} ${tradeName(tr, lang)}` })),
        })).filter((g) => g.trades.length > 0)}
      />

      {isLeader && (
        <form action={setWorkerLink} className="card space-y-3">
          <h2 className="font-bold">🤝 {a.linkTitle}</h2>
          <p className="text-sm">{worker.link_provider ? a.linked : a.keptApart}</p>
          <p className="text-sm text-muted">{a.linkHint}</p>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="link" value={worker.link_provider ? "0" : "1"} />
          <button className="btn-ghost w-full">{worker.link_provider ? a.keepApart : a.linkAgain}</button>
        </form>
      )}

      {isLeader && (others ?? []).length > 0 && (
        <form action={mergeWorker} className="card space-y-3 border-danger/30">
          <h2 className="font-bold">🔗 {a.mergeTitle}</h2>
          <p className="text-sm text-muted">{a.mergeHint}</p>
          <input type="hidden" name="id" value={id} />
          <label className="label" htmlFor="into">{a.mergeInto}</label>
          <select id="into" name="into" required className="field" defaultValue="">
            <option value="" disabled>{a.mergeChoose}</option>
            {(others ?? []).map((o) => (
              <option key={o.id} value={o.id}>{o.name} · {displayPhone(o.phone)}</option>
            ))}
          </select>
          <label className="flex items-start gap-2 text-sm font-semibold">
            <input type="checkbox" name="confirm" value="1" required className="mt-1 size-4 shrink-0 accent-accent" />
            <span>{a.mergeConfirm}</span>
          </label>
          <button className="btn-ghost w-full text-danger">{a.mergeButton}</button>
        </form>
      )}
    </div>
  );
}

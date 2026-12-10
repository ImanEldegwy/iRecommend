import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getTrades, MIN_REVIEWERS_FOR_STARS, tradeName, type WorkerStats } from "@/lib/data";
import { displayPhone } from "@/lib/validation";
import { Stars } from "@/components/stars";

/** The member's own trusted list: people they saved, with one tap to call. Only they can see it. */
export default async function SavedPage() {
  const [{ supabase }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const [trades, { data: saved }] = await Promise.all([
    getTrades(supabase),
    supabase.from("saved_workers").select("worker_id, created_at").order("created_at", { ascending: false }),
  ]);
  const ids = (saved ?? []).map((x: { worker_id: string }) => x.worker_id);
  const { data: statsData } = ids.length
    ? await supabase.from("worker_trade_stats").select("*").in("worker_id", ids)
    : { data: [] };
  // One line per person: the service with the most reviews.
  const best = new Map<string, WorkerStats>();
  for (const st of (statsData ?? []) as WorkerStats[]) {
    const cur = best.get(st.worker_id);
    if (!cur || st.review_count > cur.review_count) best.set(st.worker_id, st);
  }
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));
  const rows = ids.map((id) => best.get(id)).filter((x): x is WorkerStats => !!x);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">★ {t.search.myList}</h1>
        <Link href="/workers" className="btn-ghost px-3 py-2 text-sm">{t.search.title}</Link>
      </div>
      {rows.length === 0 ? (
        <p className="card text-muted">{t.search.myListEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((w) => {
            const tr = tradeById.get(w.trade_id);
            const rated = w.reviewer_count >= MIN_REVIEWERS_FOR_STARS && w.overall != null;
            return (
              <li key={w.worker_id} className="card flex items-center justify-between gap-3">
                <Link href={`/workers/${w.worker_id}?trade=${w.trade_id}`} className="min-w-0">
                  <p className="truncate text-lg font-bold">{w.worker_name}</p>
                  <p className="text-sm text-muted">{tr?.icon} {tradeName(tr, lang)}</p>
                  {rated && (
                    <p className="mt-1 flex items-center gap-2 text-sm">
                      <Stars value={Number(w.overall)} /> <span className="font-bold">{Number(w.overall).toFixed(1)}</span>
                    </p>
                  )}
                </Link>
                <a href={`tel:${w.worker_phone}`} className="btn shrink-0 px-3 text-sm" dir="ltr">📞 {displayPhone(w.worker_phone)}</a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

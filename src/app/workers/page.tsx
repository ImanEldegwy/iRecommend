import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, formatNumber } from "@/lib/i18n";
import { CATEGORIES, CATEGORY_ICON, getTrades, MIN_REVIEWERS_FOR_STARS, tradeName, type Category, type WorkerStats } from "@/lib/data";
import { latinDigits } from "@/lib/validation";
import { Stars } from "@/components/stars";

const SORTS = {
  best: [{ col: "overall", asc: false }, { col: "reviewer_count", asc: false }],
  most: [{ col: "review_count", asc: false }],
  recent: [{ col: "last_job_date", asc: false }],
  cheap: [{ col: "price_level", asc: true }, { col: "overall", asc: false }],
} as const;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function WorkersPage({ searchParams }: PageProps<"/workers">) {
  const [{ supabase }, { t, lang }, params] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const trades = await getTrades(supabase);

  const trade = Number(one(params.trade)) || null;
  const catParam = one(params.cat);
  // A chosen service implies its category, so the chips stay in sync.
  const cat: Category | null = trade
    ? (trades.find((tr) => tr.id === trade)?.category ?? null)
    : (CATEGORIES as readonly string[]).includes(catParam ?? "") ? (catParam as Category) : null;
  const shownTrades = cat ? trades.filter((tr) => (tr.category ?? "home") === cat) : trades;
  const min = Number(one(params.min)) || null;
  const price = ["budget", "mid", "premium"].includes(one(params.price) ?? "") ? one(params.price)! : null;
  const sort = (one(params.sort) ?? "best") in SORTS ? ((one(params.sort) ?? "best") as keyof typeof SORTS) : "best";
  // Keep only letters, digits and spaces so the text can't break the filter syntax.
  const q = latinDigits(one(params.q) ?? "").replace(/[^\p{L}\p{N} ]/gu, "").trim().slice(0, 50);

  let query = supabase.from("worker_trade_stats").select("*").limit(60);
  if (trade) query = query.eq("trade_id", trade);
  else if (cat) query = query.in("trade_id", shownTrades.map((tr) => tr.id));
  if (min) query = query.gte("overall", min).gte("reviewer_count", MIN_REVIEWERS_FOR_STARS);
  if (price) query = query.eq("price_level", price);
  if (q) {
    const phoneDigits = q.replace(/\D/g, "").replace(/^0/, "");
    query = phoneDigits.length >= 4
      ? query.or(`worker_name.ilike.%${q}%,worker_phone.ilike.%${phoneDigits}%`)
      : query.ilike("worker_name", `%${q}%`);
  }
  for (const s of SORTS[sort]) query = query.order(s.col, { ascending: s.asc, nullsFirst: false });
  const { data } = await query;
  const results = (data ?? []) as WorkerStats[];
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-extrabold">{t.search.title}</h1>
        <Link href="/workers/new" className="btn shrink-0 px-3 py-2 text-sm">＋ {t.nav.addWorker}</Link>
      </div>

      {/* Categories, then the services in the chosen one */}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {CATEGORIES.map((c) => (
          <li key={c}>
            <Link
              href={cat === c ? "/workers" : `/workers?cat=${c}`}
              aria-current={cat === c ? "true" : undefined}
              className={`flex h-full flex-col items-center gap-1 rounded-2xl border p-2 text-center text-xs font-semibold transition ${
                cat === c ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface hover:border-accent"
              }`}
            >
              <span aria-hidden className="text-2xl">{CATEGORY_ICON[c]}</span>
              {t.categories[c]}
            </Link>
          </li>
        ))}
      </ul>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Link href={cat ? `/workers?cat=${cat}` : "/workers"} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${!trade ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}>
          {t.search.allTrades}
        </Link>
        {shownTrades.map((tr) => (
          <Link
            key={tr.id}
            href={`/workers?trade=${tr.id}`}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${trade === tr.id ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
          >
            {tr.icon} {tradeName(tr, lang)}
          </Link>
        ))}
      </div>

      <form className="card grid grid-cols-2 gap-3 sm:grid-cols-4" action="/workers">
        {cat && <input type="hidden" name="cat" value={cat} />}
        <div className="col-span-2 sm:col-span-4">
          <label className="label" htmlFor="q">{t.search.text}</label>
          <input className="field" id="q" name="q" defaultValue={q} type="search" />
        </div>
        <div>
          <label className="label" htmlFor="trade">{t.search.trade}</label>
          <select className="field" id="trade" name="trade" defaultValue={trade ?? ""}>
            <option value="">{t.search.allTrades}</option>
            {CATEGORIES.map((c) => (
              <optgroup key={c} label={t.categories[c]}>
                {trades.filter((tr) => (tr.category ?? "home") === c).map((tr) => <option key={tr.id} value={tr.id}>{tradeName(tr, lang)}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="min">{t.search.minRating}</label>
          <select className="field" id="min" name="min" defaultValue={min ?? ""}>
            <option value="">{t.search.any}</option>
            {[3, 3.5, 4, 4.5].map((m) => <option key={m} value={m}>{m}★ {t.search.andUp}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="price">{t.search.price}</label>
          <select className="field" id="price" name="price" defaultValue={price ?? ""}>
            <option value="">{t.search.anyPrice}</option>
            <option value="budget">{t.price.budget}</option>
            <option value="mid">{t.price.mid}</option>
            <option value="premium">{t.price.premium}</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="sort">{t.search.sort}</label>
          <select className="field" id="sort" name="sort" defaultValue={sort}>
            <option value="best">{t.search.sortBest}</option>
            <option value="most">{t.search.sortMost}</option>
            <option value="recent">{t.search.sortRecent}</option>
            <option value="cheap">{t.search.sortCheap}</option>
          </select>
        </div>
        <button className="btn col-span-2 sm:col-span-4">{t.search.apply}</button>
      </form>

      {results.length === 0 ? (
        <div className="card space-y-3 text-center">
          <p className="text-muted">{t.search.noResults}</p>
          <Link href="/workers/new" className="btn">{t.search.addOne}</Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {results.map((w) => {
            const tr = tradeById.get(w.trade_id);
            const rated = w.reviewer_count >= MIN_REVIEWERS_FOR_STARS && w.overall != null;
            return (
              <li key={`${w.worker_id}-${w.trade_id}`}>
                <Link href={`/workers/${w.worker_id}?trade=${w.trade_id}`} className="card block transition hover:border-accent">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-lg font-bold">{w.worker_name}</p>
                      <p className="text-sm text-muted">{tr?.icon} {tradeName(tr, lang)}</p>
                    </div>
                    {w.price_level && (
                      <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold">{t.price[w.price_level]}</span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    {rated ? (
                      <>
                        <Stars value={Number(w.overall)} />
                        <span className="font-bold">{Number(w.overall).toFixed(1)}</span>
                        <span className="text-muted">· {t.worker.reviewers(w.reviewer_count)}</span>
                      </>
                    ) : (
                      <span className="text-muted">{t.worker.newWorker(w.review_count)}</span>
                    )}
                    {w.hire_again_pct != null && w.reviewer_count > 0 && (
                      <span className="text-muted">· {t.worker.hireAgain(w.hire_again_pct)}</span>
                    )}
                    {w.typical_amount_egp != null && (
                      <span className="text-muted">· {t.worker.typicalAmount(formatNumber(Number(w.typical_amount_egp), lang))}</span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

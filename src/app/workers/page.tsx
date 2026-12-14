import Link from "next/link";
import { Award, Plus, Search, ShieldCheck } from "lucide-react";
import { CategoryGlyph } from "@/components/icons";
import { requireVerified } from "@/lib/auth";
import { getDict, formatNumber } from "@/lib/i18n";
import { CATEGORIES, getTopByTrade, getTrades, GRADE_LEVELS, LEVEL_CATEGORIES, MIN_REVIEWERS_FOR_STARS, tradeName, TRUSTED_BADGE_REVIEWERS, type Category, type GradeLevel, type WorkerStats } from "@/lib/data";
import { guessTrades } from "@/lib/trade-hints";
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
  const [trades, topByTrade, { data: prices }] = await Promise.all([
    getTrades(supabase),
    getTopByTrade(supabase),
    supabase.rpc("trade_price_ranges"),
  ]);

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

  // Teachers and courses: filter by grade.
  const levelsApply = !!cat && LEVEL_CATEGORIES.includes(cat);
  const levelParam = one(params.level) ?? "";
  const level = levelsApply && (GRADE_LEVELS as readonly string[]).includes(levelParam) ? (levelParam as GradeLevel) : null;
  const levelIds = level
    ? ((await supabase.from("workers").select("id").contains("grade_levels", [level]).is("merged_into", null).limit(500)).data ?? []).map((w) => w.id as string)
    : null;

  let query = supabase.from("worker_trade_stats").select("*").limit(60);
  if (trade) query = query.eq("trade_id", trade);
  else if (cat) query = query.in("trade_id", shownTrades.map((tr) => tr.id));
  if (levelIds) query = query.in("worker_id", levelIds.length ? levelIds : ["00000000-0000-0000-0000-000000000000"]);
  if (min) query = query.gte("overall", min).gte("reviewer_count", MIN_REVIEWERS_FOR_STARS);
  if (price) query = query.eq("price_level", price);
  if (q) {
    // One box: a name, a phone number, or what they do ("سباك", "dentist").
    const phoneDigits = q.replace(/\D/g, "").replace(/^0/, "");
    const slugs = guessTrades(q);
    const qTrades = trades.filter((tr) => slugs.includes(tr.slug) || tr.name_ar.includes(q) || tr.name_en.toLowerCase().includes(q.toLowerCase())).map((tr) => tr.id);
    const parts = [`worker_name.ilike.%${q}%`];
    if (phoneDigits.length >= 4) parts.push(`worker_phone.ilike.%${phoneDigits}%`);
    if (qTrades.length) parts.push(`trade_id.in.(${qTrades.join(",")})`);
    query = query.or(parts.join(","));
  }
  for (const s of SORTS[sort]) query = query.order(s.col, { ascending: s.asc, nullsFirst: false });
  const { data } = await query;
  const results = (data ?? []) as WorkerStats[];
  // Grades shown on teachers' cards.
  const gradesOf = new Map<string, string[]>();
  if (levelsApply && results.length) {
    const { data: lv } = await supabase.from("workers").select("id, grade_levels").in("id", [...new Set(results.map((r) => r.worker_id))]);
    for (const w of (lv ?? []) as { id: string; grade_levels: string[] }[]) gradesOf.set(w.id, w.grade_levels);
  }
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));

  // Nobody yet for a service or category: offer to ask the neighbors, with the question written for them.
  const emptyWhat = trade ? tradeName(tradeById.get(trade), lang) : cat ? t.categories[cat] : q || null;
  const askTopic = { home: "home", health: "health", teachers: "schools", learning: "schools", shops: "shopping", transport: "cars", household: "services", beauty: "services", events: "services" } as const;
  const askQuery = new URLSearchParams({
    title: emptyWhat ? t.search.askTitle(emptyWhat) : "",
    ...(cat ? { topic: askTopic[cat] } : {}),
    ...(trade ? { trade: String(trade) } : {}),
  }).toString();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <h1 className="min-w-0 text-2xl font-bold">{t.search.title}</h1>
        <div className="flex shrink-0 gap-2">
          <Link href="/workers/saved" className="btn-ghost px-3 py-2 text-sm">★ {t.search.myList}</Link>
          <Link href="/workers/new" className="btn px-3 py-2 text-sm"><Plus aria-hidden className="h-4 w-4" /> {t.nav.addWorker}</Link>
        </div>
      </div>

      <form action="/workers" role="search" className="flex gap-2">
        {cat && <input type="hidden" name="cat" value={cat} />}
        <input
          className="field flex-1" name="q" defaultValue={q} type="search" dir="auto"
          placeholder={t.search.searchPlaceholder} aria-label={t.search.searchPlaceholder}
        />
        <button className="btn px-4" aria-label={t.search.title}><Search aria-hidden className="h-4 w-4" /></button>
      </form>

      {/* Categories, then the services in the chosen one */}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-9">
        {CATEGORIES.map((c) => (
          <li key={c}>
            <Link
              href={cat === c ? "/workers" : `/workers?cat=${c}`}
              aria-current={cat === c ? "true" : undefined}
              className={`flex h-full flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-center text-xs font-medium transition ${
                cat === c ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface hover:border-accent"
              }`}
            >
              <CategoryGlyph category={c} className="h-6 w-6 text-accent" />
              {t.categories[c]}
            </Link>
          </li>
        ))}
      </ul>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Link href={cat ? `/workers?cat=${cat}` : "/workers"} className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-medium ${!trade ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}>
          {t.search.allTrades}
        </Link>
        {shownTrades.map((tr) => (
          <Link
            key={tr.id}
            href={`/workers?trade=${tr.id}${level ? `&level=${level}` : ""}`}
            className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-medium ${trade === tr.id ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
          >
            {tradeName(tr, lang)}
          </Link>
        ))}
      </div>

      {levelsApply && (() => {
        const base = trade ? `/workers?trade=${trade}` : `/workers?cat=${cat}`;
        return (
          <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
            <Link href={base} className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-medium ${!level ? "border-sky-500 bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100" : "border-border bg-surface"}`}>
              {t.levels.allGrades}
            </Link>
            {GRADE_LEVELS.map((g) => (
              <Link
                key={g}
                href={`${base}&level=${g}`}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-medium ${level === g ? "border-sky-500 bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100" : "border-border bg-surface"}`}
              >
                {t.levels.grade[g]}
              </Link>
            ))}
          </div>
        );
      })()}

      <form className="card grid grid-cols-2 gap-3 sm:grid-cols-4" action="/workers">
        {cat && <input type="hidden" name="cat" value={cat} />}
        {q && <input type="hidden" name="q" value={q} />}
        {level && <input type="hidden" name="level" value={level} />}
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

      {(() => {
        const pr = trade ? ((prices ?? []) as { trade_id: number; low: number; high: number }[]).find((p) => p.trade_id === trade) : null;
        return pr ? (
          <p className="card text-sm font-semibold">
            {t.worker.priceRange(tradeName(tradeById.get(trade!), lang), formatNumber(pr.low, lang), formatNumber(pr.high, lang))}
          </p>
        ) : null;
      })()}

      {results.length === 0 ? (
        <div className="card space-y-3 text-center">
          <p className="text-muted">{emptyWhat ? t.search.emptyFor(emptyWhat) : t.search.noResults}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {emptyWhat && (
              <Link href={`/ask/new?${askQuery}`} className="btn">{t.search.askNeighbors}</Link>
            )}
            <Link href="/workers/new" className={emptyWhat ? "btn-ghost" : "btn"}>{t.search.addOne}</Link>
          </div>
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
                      <p className="text-sm text-muted">
                        {tradeName(tr, lang)}
                        {(gradesOf.get(w.worker_id) ?? []).length > 0 &&
                          ` · ${GRADE_LEVELS.filter((g) => gradesOf.get(w.worker_id)!.includes(g)).map((g) => t.levels.grade[g]).join(lang === "ar" ? "، " : ", ")}`}
                      </p>
                    </div>
                    {topByTrade.get(w.trade_id) === w.worker_id ? (
                      <Award aria-label={t.worker.topIn(tradeName(tr, lang))} className="h-5 w-5 shrink-0 text-star" strokeWidth={1.8} />
                    ) : null}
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
                      <span className="text-muted">
                        {t.worker.newWorker(w.review_count)}
                        {w.reviewer_count > 0 && ` ${t.worker.from} ${t.worker.reviewers(w.reviewer_count)}`}
                      </span>
                    )}
                    {w.reviewer_count >= TRUSTED_BADGE_REVIEWERS && <ShieldCheck aria-label={t.worker.trustedBy} className="h-4 w-4 text-accent" />}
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

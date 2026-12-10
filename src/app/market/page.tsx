import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { LISTING_FIELDS, signPhotos, type Listing } from "@/lib/data";
import { ListingCard } from "./listing-card";

const FILTERS = ["free", "new", "like_new", "used"] as const;

export default async function MarketPage({ searchParams }: PageProps<"/market">) {
  const [{ supabase, isLeader, community }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const showSold = sp.sold === "1";
  const filter = FILTERS.find((f) => f === sp.f) ?? null;
  const sort = sp.sort === "cheap" ? "cheap" : "new";
  // Keep only letters, digits and spaces so the search can't break the filter syntax.
  const q = (typeof sp.q === "string" ? sp.q : "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);

  let query = supabase.from("listings").select(LISTING_FIELDS);
  query = showSold ? query.eq("status", "sold") : query.in("status", ["available", "reserved", ...(isLeader ? ["hidden"] : [])]);
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  if (filter === "free") query = query.eq("price_egp", 0);
  else if (filter) query = query.eq("condition", filter);
  query =
    sort === "cheap"
      ? query.order("price_egp", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false })
      : query.order("created_at", { ascending: false });
  const { data } = await query.limit(60).returns<Listing[]>();
  const listings = data ?? [];
  const photos = await signPhotos(supabase, listings.flatMap((l) => l.photo_paths.slice(0, 1)), "listing-photos");

  /** A /market link that keeps the current choices and changes one. */
  const href = (change: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const next = { q: q || null, f: filter, sort: sort === "cheap" ? "cheap" : null, sold: showSold ? "1" : null, ...change };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/market?${s}` : "/market";
  };
  const chip = (on: boolean) =>
    `shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${on ? "border-accent bg-accent text-white dark:text-black" : "border-border bg-surface hover:border-accent"}`;
  const filtered = Boolean(q || filter);

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white shadow-sm">
        <div className="relative flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t.market.title}</h1>
            <p className="text-sm opacity-90">{t.market.intro}</p>
          </div>
          <Link href="/market/new" className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 font-bold text-neutral-900 shadow transition hover:opacity-90">
            ＋ {t.market.sellButton}
          </Link>
        </div>
        <form action="/market" className="relative mt-4 flex gap-2">
          {filter && <input type="hidden" name="f" value={filter} />}
          {sort === "cheap" && <input type="hidden" name="sort" value="cheap" />}
          {showSold && <input type="hidden" name="sold" value="1" />}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={`🔍 ${t.market.search}`}
            aria-label={t.market.search}
            className="min-w-0 flex-1 rounded-xl border-0 bg-white/95 px-3 py-2.5 text-neutral-900 outline-none placeholder:text-neutral-500 focus:ring-2 focus:ring-white/60"
          />
          <button className="shrink-0 rounded-xl bg-black/25 px-4 font-semibold transition hover:bg-black/35">{t.market.searchButton}</button>
        </form>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border bg-surface p-1 text-sm font-semibold" role="tablist">
          <Link href={href({ sold: null })} role="tab" aria-selected={!showSold} className={`rounded-lg px-3 py-1.5 ${!showSold ? "bg-accent-soft text-accent" : "text-muted"}`}>
            {t.market.tabAvailable}
          </Link>
          <Link href={href({ sold: "1" })} role="tab" aria-selected={showSold} className={`rounded-lg px-3 py-1.5 ${showSold ? "bg-accent-soft text-accent" : "text-muted"}`}>
            {t.market.tabSold}
          </Link>
        </div>
        <div className="flex items-center gap-1 text-sm">
          <Link href={href({ sort: null })} className={sort === "new" ? "font-bold text-accent" : "text-muted"}>{t.market.sortNew}</Link>
          <span aria-hidden className="text-muted">·</span>
          <Link href={href({ sort: "cheap" })} className={sort === "cheap" ? "font-bold text-accent" : "text-muted"}>{t.market.sortCheap}</Link>
        </div>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <Link href={href({ f: null })} className={chip(!filter)}>{t.market.all}</Link>
        <Link href={href({ f: "free" })} className={chip(filter === "free")}>{t.market.freeOnly}</Link>
        {(["new", "like_new", "used"] as const).map((c) => (
          <Link key={c} href={href({ f: c })} className={chip(filter === c)}>{t.market.conditions[c]}</Link>
        ))}
      </div>

      {listings.length > 0 && <p className="text-sm text-muted">{t.market.count(listings.length)}</p>}

      {listings.length === 0 &&
        (filtered ? (
          <div className="card space-y-3 text-center">
            <p className="text-muted">{t.market.noMatch}</p>
            <Link href={href({ q: null, f: null })} className="btn-ghost">{t.market.clear}</Link>
          </div>
        ) : (
          <div className="card space-y-3 py-8 text-center">
            <p className="text-4xl" aria-hidden>🛍️</p>
            <p className="text-muted">{t.market.none}</p>
            <Link href="/market/new" className="btn">＋ {t.market.sellButton}</Link>
          </div>
        ))}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {listings.map((l) => (
          <li key={l.id}>
            <ListingCard listing={l} photo={photos.get(l.photo_paths[0] ?? "")} t={t} lang={lang} kind={community.kind} />
          </li>
        ))}
      </ul>
    </div>
  );
}

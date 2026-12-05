import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { LISTING_FIELDS, signPhotos, type Listing } from "@/lib/data";
import { ListingCard } from "./listing-card";

export default async function MarketPage({ searchParams }: PageProps<"/market">) {
  const [{ supabase, isLeader, community }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const showSold = sp.sold === "1";

  let query = supabase.from("listings").select(LISTING_FIELDS).order("created_at", { ascending: false }).limit(60);
  query = query.in("status", [...(showSold ? ["sold"] : []), "available", "reserved", ...(isLeader ? ["hidden"] : [])]);
  const { data } = await query.returns<Listing[]>();
  const listings = data ?? [];
  const photos = await signPhotos(supabase, listings.flatMap((l) => l.photo_paths.slice(0, 1)), "listing-photos");

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{t.market.title}</h1>
          <p className="text-sm text-muted">{t.market.intro}</p>
        </div>
        <Link href="/market/new" className="btn shrink-0">＋ {t.market.sellButton}</Link>
      </div>

      <label className="flex w-fit items-center gap-2 text-sm font-semibold">
        <Link href={showSold ? "/market" : "/market?sold=1"} className="flex items-center gap-2">
          <span aria-hidden className={`inline-flex h-5 w-5 items-center justify-center rounded border ${showSold ? "border-accent bg-accent text-white" : "border-border"}`}>
            {showSold ? "✓" : ""}
          </span>
          {t.market.showSold}
        </Link>
      </label>

      {listings.length === 0 && <p className="card text-muted">{t.market.none}</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {listings.map((l) => (
          <li key={l.id}>
            <ListingCard listing={l} photo={photos.get(l.photo_paths[0] ?? "")} t={t} lang={lang} kind={community.kind} />
          </li>
        ))}
      </ul>
    </div>
  );
}

import Link from "next/link";
import { placeLabel } from "@/lib/places";
import type { Listing } from "@/lib/data";
import { formatNumber, type Dict, type Lang } from "@/lib/i18n";
import { coverEmoji, coverGradient } from "@/lib/covers";

export function priceLabel(price: number | null, t: Dict, lang: Lang) {
  if (price === null) return t.market.askPrice;
  if (price === 0) return t.market.free;
  return t.market.egp(formatNumber(price, lang));
}

/** A listing tile with its first photo, used on the marketplace and the home page. */
export function ListingCard({ listing, photo, t, lang, kind }: { listing: Listing; photo?: string; t: Dict; lang: Lang; kind: string }) {
  const faded = listing.status === "sold" || listing.status === "hidden";
  return (
    <Link href={`/market/${listing.id}`} className={`card block h-full overflow-hidden p-0 hover:border-accent ${faded ? "opacity-60" : ""}`}>
      <div className="relative aspect-square bg-background">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-full w-full object-cover" />
        ) : (
          <div aria-hidden className={`flex h-full items-center justify-center bg-gradient-to-br text-5xl opacity-90 ${coverGradient(listing.id)}`}>
            <span className="drop-shadow">{coverEmoji(listing.title, "🛍️")}</span>
          </div>
        )}
        {listing.status !== "available" && (
          <span className={`absolute start-2 top-2 rounded-full px-2 py-0.5 text-xs font-bold text-white ${listing.status === "hidden" ? "bg-danger" : "bg-foreground/80"}`}>
            {t.market.statuses[listing.status]}
          </span>
        )}
      </div>
      <div className="space-y-0.5 p-3">
        <p className="line-clamp-2 text-sm font-bold" dir="auto">{listing.title}</p>
        <p className="text-sm font-extrabold text-accent">{priceLabel(listing.price_egp, t, lang)}</p>
        {listing.member && <p className="text-xs text-muted">{t.market.by(listing.seller?.full_name.split(" ")[0] ?? "", placeLabel(t, kind, listing.member))}</p>}
      </div>
    </Link>
  );
}

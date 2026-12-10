import Link from "next/link";
import { placeLabel } from "@/lib/places";
import type { Listing } from "@/lib/data";
import { formatNumber, timeAgo, type Dict, type Lang } from "@/lib/i18n";
import { coverEmoji, coverGradient } from "@/lib/covers";

export function priceLabel(price: number | null, t: Dict, lang: Lang) {
  if (price === null) return t.market.askPrice;
  if (price === 0) return t.market.free;
  return t.market.egp(formatNumber(price, lang));
}

/** A listing tile with its first photo, used on the marketplace and the home page. */
export function ListingCard({ listing, photo, t, lang, kind }: { listing: Listing; photo?: string; t: Dict; lang: Lang; kind: string }) {
  const faded = listing.status === "sold" || listing.status === "hidden";
  const free = listing.price_egp === 0;
  const name = listing.seller?.full_name.split(" ")[0] ?? "";
  return (
    <Link
      href={`/market/${listing.id}`}
      className={`group card flex h-full flex-col overflow-hidden p-0 shadow-sm transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md ${faded ? "opacity-60" : ""}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-background">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <div aria-hidden className={`flex h-full items-center justify-center bg-gradient-to-br ${coverGradient(listing.id)}`}>
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/25 text-5xl shadow-inner backdrop-blur-sm transition duration-300 group-hover:scale-110">
              {coverEmoji(listing.title, "🛍️")}
            </span>
          </div>
        )}
        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-1">
          {listing.status !== "available" ? (
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold text-white ${listing.status === "hidden" ? "bg-danger" : "bg-black/70"}`}>
              {t.market.statuses[listing.status]}
            </span>
          ) : (
            <span />
          )}
          {listing.condition && (
            <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-neutral-800 shadow-sm">
              {t.market.conditions[listing.condition]}
            </span>
          )}
        </div>
        {free && (
          <span className="absolute bottom-2 start-2 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white shadow">
            🎁 {t.market.free}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 text-sm font-bold leading-snug" dir="auto">{listing.title}</p>
        {!free && <p className="text-base font-extrabold text-accent">{priceLabel(listing.price_egp, t, lang)}</p>}
        <div className="mt-auto flex items-center gap-1.5 pt-1 text-xs text-muted">
          {listing.member && (
            <>
              <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[10px] font-bold text-accent">
                {name.slice(0, 1)}
              </span>
              <span className="truncate" title={t.market.by(name, placeLabel(t, kind, listing.member))}>{name}</span>
              <span aria-hidden>·</span>
            </>
          )}
          <span className="shrink-0">{timeAgo(listing.created_at, lang)}</span>
        </div>
      </div>
    </Link>
  );
}

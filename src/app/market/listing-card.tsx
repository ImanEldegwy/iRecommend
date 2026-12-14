import Link from "next/link";
import { placeLabel } from "@/lib/places";
import type { Listing } from "@/lib/data";
import { formatNumber, timeAgo, type Dict, type Lang } from "@/lib/i18n";
import { ShoppingBag } from "lucide-react";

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
      className={`group card flex h-full flex-col overflow-hidden p-0 transition hover:border-accent ${faded ? "opacity-60" : ""}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden border-b border-border bg-background">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-full w-full object-cover" />
        ) : (
          <div aria-hidden className="flex h-full items-center justify-center bg-background text-muted/60">
            <ShoppingBag className="h-10 w-10" strokeWidth={1.4} />
          </div>
        )}
        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-1">
          {listing.status !== "available" ? (
            <span className={`rounded-md px-2 py-0.5 text-xs font-semibold text-white ${listing.status === "hidden" ? "bg-danger" : "bg-black/70"}`}>
              {t.market.statuses[listing.status]}
            </span>
          ) : (
            <span />
          )}
          {listing.condition && (
            <span className="rounded-md bg-surface px-2 py-0.5 text-xs font-medium text-foreground">
              {t.market.conditions[listing.condition]}
            </span>
          )}
        </div>
        {free && (
          <span className="absolute bottom-2 start-2 rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-white dark:text-black">
            {t.market.free}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 text-sm font-semibold leading-snug" dir="auto">{listing.title}</p>
        {!free && <p className="text-base font-bold tabular-nums">{priceLabel(listing.price_egp, t, lang)}</p>}
        <div className="mt-auto flex items-center gap-1.5 pt-1 text-xs text-muted">
          {listing.member && (
            <>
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

import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { notFound } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { LISTING_FIELDS, signPhotos, type Listing } from "@/lib/data";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { deleteListing, setListingHidden, setListingStatus } from "../actions";
import { priceLabel } from "../listing-card";
import { ReportButton } from "@/components/report-button";
import { reportLabels } from "@/app/report-labels";

export default async function ListingPage({ params, searchParams }: PageProps<"/market/[id]">) {
  const [{ supabase, userId, isLeader, community }, { t, lang }, { id }, sp] = await Promise.all([requireVerified(), getDict(), params, searchParams]);
  const shared = Math.min(Number(sp.shared) || 0, 20);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: listing } = await supabase.from("listings").select(LISTING_FIELDS).eq("id", id).maybeSingle<Listing>();
  if (!listing) notFound();
  const photos = await signPhotos(supabase, listing.photo_paths, "listing-photos");
  const mine = listing.seller_id === userId;
  const m = t.market;
  const wa = `${whatsappLink(listing.contact_phone)}?text=${encodeURIComponent(m.whatsappText(listing.title))}`;

  const statusButton = (status: string, label: string) => (
    <form action={setListingStatus}>
      <input type="hidden" name="id" value={listing.id} />
      <input type="hidden" name="status" value={status} />
      <button className="btn-ghost">{label}</button>
    </form>
  );

  return (
    <div className="space-y-4">
      <Link href="/market" className="text-sm font-semibold text-accent">← {m.title}</Link>
      {shared > 0 && (
        <p role="status" className="card border-accent bg-accent-soft font-semibold">🔁 {t.share.done(shared)}</p>
      )}

      {listing.photo_paths.length > 0 && (
        <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {listing.photo_paths.map((p) => photos.get(p) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p} src={photos.get(p)} alt="" className="aspect-square w-4/5 shrink-0 snap-center rounded-2xl object-cover sm:w-72" />
          ))}
        </div>
      )}

      <article className="card space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-extrabold" dir="auto">{listing.title}</h1>
          {listing.status !== "available" && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold text-white ${listing.status === "hidden" ? "bg-danger" : "bg-foreground/80"}`}>
              {m.statuses[listing.status]}
            </span>
          )}
        </div>
        <p className="text-2xl font-extrabold text-accent">{priceLabel(listing.price_egp, t, lang)}</p>
        {listing.condition && <p className="text-sm font-semibold">{m.condition}: {m.conditions[listing.condition]}</p>}
        {listing.description && <p className="whitespace-pre-line" dir="auto">{listing.description}</p>}
        <p className="text-xs text-muted">
          ✓ {m.by(listing.seller?.full_name.split(" ")[0] ?? "", placeLabel(t, community.kind, listing.member))} · {formatDate(listing.created_at, lang, true)}
        </p>
      </article>

      {!mine && listing.status !== "sold" && listing.status !== "hidden" && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn w-full">
          💬 {m.contact} · <span dir="ltr">{displayPhone(listing.contact_phone)}</span>
        </a>
      )}

      {mine && listing.status !== "hidden" && (
        <section className="card space-y-3">
          <p className="font-bold">{m.yours}</p>
          <div className="flex flex-wrap gap-2">
            {listing.status !== "available" && statusButton("available", m.markAvailable)}
            {listing.status !== "reserved" && statusButton("reserved", m.markReserved)}
            {listing.status !== "sold" && statusButton("sold", m.markSold)}
          </div>
          <form action={deleteListing}>
            <input type="hidden" name="id" value={listing.id} />
            <button className="text-sm font-semibold text-danger underline">{m.delete}</button>
          </form>
        </section>
      )}

      {!mine && <ReportButton kind="listing" id={listing.id} path={`/market/${listing.id}`} t={reportLabels(t)} />}

      {isLeader && (
        <form action={setListingHidden}>
          <input type="hidden" name="id" value={listing.id} />
          <input type="hidden" name="hidden" value={listing.status === "hidden" ? "0" : "1"} />
          <button className="text-xs font-semibold text-danger underline">{listing.status === "hidden" ? m.unhide : m.hide}</button>
        </form>
      )}
    </div>
  );
}

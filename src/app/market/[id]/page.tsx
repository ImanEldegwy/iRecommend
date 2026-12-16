import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { notFound } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { LISTING_FIELDS, signPhotos, type Listing } from "@/lib/data";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { answerBooking, cancelBooking, deleteListing, setListingHidden, setListingStatus } from "../actions";
import { BookingForm } from "./booking-form";
import { priceLabel } from "../listing-card";
import { ReportButton } from "@/components/report-button";
import { reportLabels } from "@/app/report-labels";

export default async function ListingPage({ params, searchParams }: PageProps<"/market/[id]">) {
  const [{ supabase, userId, isLeader, community, profile }, { t, lang }, { id }, sp] = await Promise.all([requireVerified(), getDict(), params, searchParams]);
  const shared = Math.min(Number(sp.shared) || 0, 20);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: listing } = await supabase.from("listings").select(LISTING_FIELDS).eq("id", id).maybeSingle<Listing>();
  if (!listing) notFound();
  const photos = await signPhotos(supabase, listing.photo_paths, "listing-photos");
  const mine = listing.seller_id === userId;
  const m = t.market;
  const wa = `${whatsappLink(listing.contact_phone)}?text=${encodeURIComponent(m.whatsappText(listing.title))}`;
  const b = m.book;

  type Request = { id: string; buyer_id: string; full_name: string; building: string | null; member_type: string | null; buyer_phone: string; note: string | null; status: string };
  const [{ data: myBooking }, { data: requestRows }] = await Promise.all([
    mine
      ? Promise.resolve({ data: null })
      : supabase.from("listing_bookings").select("status").eq("listing_id", id).maybeSingle<{ status: string }>(),
    mine ? supabase.rpc("listing_bookings_list", { p_listing_id: id }) : Promise.resolve({ data: null }),
  ]);
  const requests = (requestRows ?? null) as Request[] | null;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("listing_id", id).is("read_at", null);
  const open = listing.status !== "sold" && listing.status !== "hidden";
  const booking = myBooking?.status;
  const canBook = !mine && listing.status === "available" && booking !== "pending" && booking !== "accepted";

  const contactButtons = (phone: string, waLink: string, label?: string) => (
    <div className="space-y-1">
      <div className="flex gap-2">
        <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn flex-[2]">
          💬 {label ?? "WhatsApp"}
        </a>
        <a href={`tel:${phone}`} className="btn-ghost flex-1 text-center">📞 {m.call}</a>
      </div>
      <p className="text-xs text-muted" dir="ltr">{displayPhone(phone)}</p>
    </div>
  );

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

      {!mine && (booking === "pending" || booking === "accepted" || booking === "declined") && (
        <section role="status" className={`card space-y-3 ${booking === "accepted" ? "border-accent bg-accent-soft" : ""}`}>
          <p className="font-semibold">{booking === "accepted" ? `✓ ${b.accepted}` : booking === "pending" ? `⏳ ${b.pending}` : b.declined}</p>
          {booking !== "declined" && (
            <form action={cancelBooking}>
              <input type="hidden" name="id" value={listing.id} />
              <button className="text-sm font-semibold text-danger underline">{b.cancel}</button>
            </form>
          )}
        </section>
      )}

      {!mine && open && (
        <section className="space-y-2">
          <p className="text-sm font-bold">{b.contactSeller}</p>
          {contactButtons(listing.contact_phone, wa, m.contact)}
        </section>
      )}

      {canBook && (
        <BookingForm
          id={listing.id}
          phone={profile.phone ? displayPhone(profile.phone) : ""}
          t={{ title: b.title, intro: b.intro, note: b.note, notePlaceholder: b.notePlaceholder, phone: b.phone, button: booking === "declined" || booking === "cancelled" ? b.again : b.button, sending: b.sending }}
        />
      )}

      {mine && listing.status !== "hidden" && (
        <section className="card space-y-3">
          <p className="font-bold">{m.yours}</p>
          <div className="flex flex-wrap gap-2">
            {listing.status !== "available" && statusButton("available", m.markAvailable)}
            {listing.status !== "reserved" && statusButton("reserved", m.markReserved)}
            {listing.status !== "sold" && statusButton("sold", m.markSold)}
          </div>
          <div className="space-y-2 border-t border-border pt-3">
            <p className="font-bold">{b.requests((requests ?? []).length)}</p>
            {(requests ?? []).length === 0 && <p className="text-sm text-muted">{b.none}</p>}
            <ul className="space-y-2">
              {(requests ?? []).map((r) => {
                const first = r.full_name.split(" ")[0];
                const place = placeLabel(t, community.kind, { building: r.building ?? "", member_type: r.member_type });
                const buyerWa = `${whatsappLink(r.buyer_phone)}?text=${encodeURIComponent(m.whatsappText(listing.title))}`;
                return (
                  <li key={r.id} className={`space-y-2 rounded-xl border p-3 ${r.status === "accepted" ? "border-accent bg-accent-soft" : "border-border"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{place ? m.by(first, place) : first}</p>
                      <span className="text-xs font-bold text-muted">
                        {r.status === "accepted" ? `✓ ${b.reservedFor(first)}` : r.status === "pending" ? b.waiting : b.declinedTag}
                      </span>
                    </div>
                    {r.note && <p className="text-sm whitespace-pre-line" dir="auto">{r.note}</p>}
                    {r.status !== "declined" && contactButtons(r.buyer_phone, buyerWa)}
                    {r.status !== "declined" && listing.status !== "sold" && (
                      <div className="flex gap-2">
                        {r.status === "pending" && (
                          <form action={answerBooking}>
                            <input type="hidden" name="listing_id" value={listing.id} />
                            <input type="hidden" name="booking_id" value={r.id} />
                            <input type="hidden" name="accept" value="1" />
                            <button className="btn">{b.accept}</button>
                          </form>
                        )}
                        <form action={answerBooking}>
                          <input type="hidden" name="listing_id" value={listing.id} />
                          <input type="hidden" name="booking_id" value={r.id} />
                          <input type="hidden" name="accept" value="0" />
                          <button className="btn-ghost">{r.status === "accepted" ? b.release : b.decline}</button>
                        </form>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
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

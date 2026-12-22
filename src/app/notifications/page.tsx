import { FEATURES } from "@/lib/features";
import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { MarkRead } from "./mark-read";
import { formatEgp } from "@/lib/money";

type Row = {
  id: string;
  kind: "new_question" | "new_answer" | "event_invite" | "best_answer" | "listing_booking" | "booking_accepted" | "booking_declined" | "booking_cancelled" | "offer_redeemed" | "member_approved";
  question_id: string | null;
  event_id: string | null;
  listing_id: string | null;
  created_at: string;
  read_at: string | null;
  actor: { full_name: string } | null;
  question: { title: string } | null;
  event: { title: string } | null;
  listing: { title: string } | null;
  community: { name: string } | null;
  offer_claim: { amount_egp: number | null; offer: { title: string } | null } | null;
};

export default async function NotificationsPage() {
  const [{ supabase }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, question_id, event_id, listing_id, created_at, read_at, actor:profiles!notifications_actor_id_fkey(full_name), question:questions(title), event:events(title), listing:listings(title), community:communities(name), offer_claim:offer_claims(amount_egp, offer:offers(title))")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Row[]>();
  const rows = (data ?? []).filter((n) => n.question || (FEATURES.events && n.event) || (FEATURES.market && n.listing) || n.offer_claim || n.kind === "member_approved");
  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <div className="space-y-4">
      <MarkRead unread={unread} />
      <h1 className="text-2xl font-extrabold">🔔 {t.notifications.title}</h1>
      {rows.length === 0 && <p className="card text-muted">{t.notifications.none}</p>}
      <ul className="space-y-2">
        {rows.map((n) => {
          const name = n.actor?.full_name.split(" ")[0] ?? "";
          const nt = t.notifications;
          const label =
            n.kind === "member_approved" ? `🎉 ${nt.memberApproved}`
            : n.kind === "offer_redeemed" ? `🏷️ ${nt.offerRedeemed(n.offer_claim?.offer?.title ?? "", formatEgp(n.offer_claim?.amount_egp, lang))}`
            : n.kind === "listing_booking" ? `🛒 ${nt.listingBooking(name)}`
            : n.kind === "booking_accepted" ? `✅ ${nt.bookingAccepted(name)}`
            : n.kind === "booking_declined" ? `✕ ${nt.bookingDeclined(name)}`
            : n.kind === "booking_cancelled" ? `↩️ ${nt.bookingCancelled(name)}`
            : n.kind === "best_answer" ? `✅ ${nt.bestAnswer(name)}`
            : n.kind === "event_invite" ? `📨 ${nt.eventInvite(name)}`
            : n.kind === "new_question" ? `💬 ${nt.newQuestion(name)}`
            : `↩️ ${nt.newAnswer(name)}`;
          return (
            <li key={n.id}>
              <Link href={n.kind === "member_approved" ? "/community" : n.offer_claim ? "/offers" : n.listing_id ? `/market/${n.listing_id}` : n.event_id ? `/events/${n.event_id}` : `/ask/${n.question_id}`} className={`card block space-y-1 hover:border-accent ${n.read_at ? "" : "border-accent bg-accent-soft"}`}>
                <p className="text-sm font-semibold">
                  {label}
                </p>
                <p className="font-bold"><span dir="auto">{(n.kind === "member_approved" ? n.community?.name : null) ?? n.offer_claim?.offer?.title ?? n.listing?.title ?? n.event?.title ?? n.question?.title}</span></p>
                <p className="text-xs text-muted">{formatDate(n.created_at, lang, true)}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

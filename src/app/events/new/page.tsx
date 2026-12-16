import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { displayPhone } from "@/lib/validation";
import { FEATURES } from "@/lib/features";
import { EventForm } from "./event-form";
import { otherCommunities } from "@/lib/share";

export default async function NewEventPage({ searchParams }: PageProps<"/events/new">) {
  const [{ supabase, userId, profile, isLeader }, { t }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const others = await otherCommunities(supabase);
  const e = t.events;
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-extrabold">{e.newTitle}</h1>
      {!isLeader && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">⏳ {e.approvalHint}</p>}
      <EventForm
        userId={userId}
        phone={profile?.phone ? displayPhone(profile.phone) : ""}
        defaultKind={FEATURES.campaigns && sp.kind === "campaign" ? "campaign" : "event"}
        share={{ others, title: t.share.title, hint: t.share.hintEvent }}
        t={{
          kind: e.kind, kindEvent: e.kindEvent, kindCampaign: e.kindCampaign, itemTitle: e.itemTitle,
          eventPlaceholder: e.eventPlaceholder, campaignPlaceholder: e.campaignPlaceholder, photo: e.photo,
          starts: e.starts, ends: e.ends, campaignEnds: e.campaignEnds, location: e.location,
          locationPlaceholder: e.locationPlaceholder, description: e.description, howToHelp: e.howToHelp,
          howToHelpPlaceholder: e.howToHelpPlaceholder, phone: e.phone, link: e.link, post: e.post,
          whoTitle: e.whoTitle, kidsQ: e.kidsQ, kidsYes: e.kidsYes, kidsNo: e.kidsNo, capacity: e.capacity,
          capacityHint: e.capacityHint, needsTickets: e.needsTickets, ticketPrice: e.ticketPrice,
          ticketInfo: e.ticketInfo, ticketInfoPlaceholder: e.ticketInfoPlaceholder,
          stepWhat: e.stepWhat, stepWhen: e.stepWhen, stepWho: e.stepWho, stepHelp: e.stepHelp, stepContact: e.stepContact,
          kindEventHint: e.kindEventHint, kindCampaignHint: e.kindCampaignHint, contactHint: e.contactHint,
          photoAdd: t.review.addPhotos, photoUploading: t.review.uploading, photoError: t.errors.generic,
        }}
      />
    </div>
  );
}

import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { displayPhone } from "@/lib/validation";
import { ListingForm } from "./listing-form";
import { otherCommunities } from "@/lib/share";

export default async function NewListingPage() {
  const [{ supabase, userId, profile }, { t }] = await Promise.all([requireVerified(), getDict()]);
  const others = await otherCommunities(supabase);
  const m = t.market;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{m.newTitle}</h1>
      <ListingForm
        userId={userId}
        phone={profile?.phone ? displayPhone(profile.phone) : ""}
        share={{ others, title: t.share.title, hint: t.share.hintListing }}
        t={{
          itemTitle: m.itemTitle, itemTitlePlaceholder: m.itemTitlePlaceholder, description: m.description,
          price: m.price, priceHint: m.priceHint, condition: m.condition, anyCondition: m.anyCondition,
          conditions: m.conditions, phone: m.phone, phoneHint: m.phoneHint, photos: m.photos,
          photoAdd: t.review.addPhotos, photoUploading: t.review.uploading, photoError: t.errors.generic, post: m.post,
        }}
      />
    </div>
  );
}

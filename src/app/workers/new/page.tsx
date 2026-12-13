import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { CATEGORIES, CATEGORY_ICON, getTrades, levelLabels, MAX_PHOTOS, tradeName } from "@/lib/data";
import type { Labels } from "../[id]/review/review-form";
import { AddWorkerForm } from "./add-worker-form";
import { otherCommunities } from "@/lib/share";

export default async function NewWorkerPage() {
  const [{ supabase, userId }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const [trades, others] = await Promise.all([getTrades(supabase), otherCommunities(supabase)]);
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.addWorker.title}</h1>
      <AddWorkerForm
        t={t.addWorker}
        levels={levelLabels(t)}
        share={{ others, title: t.share.title, hint: t.share.hintReview }}
        review={{
          userId,
          thisMonth,
          maxPhotos: MAX_PHOTOS,
          t: {
            // Only plain strings can be passed to a client component.
            review: Object.fromEntries(Object.entries(t.review).filter(([, v]) => typeof v === "string")) as Labels["review"],
            worker: { quality: t.worker.quality, priceFair: t.worker.priceFair, punctuality: t.worker.punctuality, cleanliness: t.worker.cleanliness },
            price: t.price,
            errors: { generic: t.errors.generic },
          },
        }}
        groups={CATEGORIES.map((c) => ({
          key: c,
          label: `${CATEGORY_ICON[c]} ${t.categories[c]}`,
          trades: trades.filter((tr) => (tr.category ?? "home") === c).map((tr) => ({ id: tr.id, slug: tr.slug, label: `${tr.icon} ${tradeName(tr, lang)}` })),
        })).filter((g) => g.trades.length > 0)}
      />
    </div>
  );
}

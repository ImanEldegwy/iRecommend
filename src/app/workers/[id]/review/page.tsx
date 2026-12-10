import { notFound, redirect } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { getTrades, MAX_PHOTOS, tradeName } from "@/lib/data";
import { ReviewForm, type Labels } from "./review-form";
import { otherCommunities } from "@/lib/share";

export default async function ReviewPage({ params, searchParams }: PageProps<"/workers/[id]/review">) {
  const [{ supabase, userId }, { t, lang }, { id }, sp] = await Promise.all([requireVerified(), getDict(), params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const { data: worker } = await supabase.from("workers").select("id, name, merged_into").eq("id", id).maybeSingle();
  if (!worker) notFound();
  if (worker.merged_into) redirect(`/workers/${worker.merged_into}/review`);

  const [trades, others] = await Promise.all([getTrades(supabase), otherCommunities(supabase)]);
  const requested = Number(Array.isArray(sp.trade) ? sp.trade[0] : sp.trade);
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-extrabold">{t.review.forWorker(worker.name)}</h1>
      <ReviewForm
        workerId={worker.id}
        userId={userId}
        trades={trades.map((tr) => ({ id: tr.id, category: tr.category ?? "home", label: `${tr.icon} ${tradeName(tr, lang)}` }))}
        defaultTrade={trades.some((tr) => tr.id === requested) ? requested : undefined}
        thisMonth={thisMonth}
        maxPhotos={MAX_PHOTOS}
        share={{ others, title: t.share.title, hint: t.share.hintReview }}
        t={{
          // Only plain strings can be passed to a client component.
          review: Object.fromEntries(Object.entries(t.review).filter(([, v]) => typeof v === "string")) as Labels["review"],
          worker: { quality: t.worker.quality, priceFair: t.worker.priceFair, punctuality: t.worker.punctuality, cleanliness: t.worker.cleanliness },
          price: t.price,
          errors: { generic: t.errors.generic },
        }}
      />
    </div>
  );
}

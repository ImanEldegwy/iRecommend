import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { cookies } from "next/headers";
import { setTextSize, signOut } from "@/app/actions";
import { displayPhone } from "@/lib/validation";
import { Stars } from "@/components/stars";
import { DeleteAccount } from "@/components/delete-account";
import { LegalLinks } from "@/components/legal-links";

type MyReview = {
  id: string;
  worker_id: string;
  trade_id: number;
  job_date: string;
  rating_overall: number;
  status: string;
  moderation_note: string | null;
  worker: { name: string } | null;
};

export default async function MePage() {
  const [{ supabase, userId, profile, email, community }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const { data } = await supabase
    .from("reviews")
    .select("id, worker_id, trade_id, job_date, rating_overall, status, moderation_note, worker:workers(name)")
    .eq("author_id", userId)
    .order("created_at", { ascending: false })
    .returns<MyReview[]>();
  const reviews = data ?? [];
  const textSize = (await cookies()).get("textsize")?.value ?? "md";
  const sizes = [
    { value: "md", label: t.me.textSizes.md, cls: "text-sm" },
    { value: "lg", label: t.me.textSizes.lg, cls: "text-base" },
    { value: "xl", label: t.me.textSizes.xl, cls: "text-lg" },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{t.me.title}</h1>
      <section className="card space-y-1">
        <p className="text-lg font-bold">{profile.full_name}</p>
        <p className="text-sm text-muted">{email}</p>
        <p className="text-sm text-muted" dir="ltr">{displayPhone(profile.phone)}</p>
        <p className="text-sm text-muted">
          {t.me.community}: <span dir="auto">{community.name}</span> · {placeLabel(t, community.kind, community, true)}
        </p>
        <p className="pt-1 text-sm font-semibold text-accent">
          ✓ {community.role === "leader" ? t.communities.leader : t.me.status[community.status]}
        </p>
        <Link href="/communities" className="inline-block pt-1 text-sm font-semibold text-accent underline">
          {t.communities.title}
        </Link>
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="font-bold">🔠 {t.me.textSize}</h2>
          <p className="text-sm text-muted">{t.me.textSizeHint}</p>
        </div>
        <form action={setTextSize} className="grid grid-cols-3 gap-2">
          {sizes.map((s) => (
            <button
              key={s.value}
              name="size"
              value={s.value}
              aria-pressed={textSize === s.value}
              className={`flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2 font-semibold transition ${
                textSize === s.value ? "border-accent bg-accent-soft text-accent" : "border-border hover:bg-background"
              }`}
            >
              <span aria-hidden className={`font-extrabold ${s.cls}`}>{lang === "ar" ? "أ" : "Aa"}</span>
              <span className="text-xs">{s.label}</span>
            </button>
          ))}
        </form>
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">{t.me.myReviews}</h2>
        {reviews.length === 0 && <p className="card text-muted">{t.me.noReviews}</p>}
        {reviews.map((r) => (
          <Link key={r.id} href={`/workers/${r.worker_id}?trade=${r.trade_id}`} className="card flex items-center justify-between gap-3">
            <div>
              <p className="font-bold">{r.worker?.name}</p>
              <p className="text-xs text-muted">{formatDate(r.job_date, lang)}</p>
              <p className={`text-xs font-semibold ${r.status === "visible" ? "text-accent" : r.status === "rejected" ? "text-danger" : "text-muted"}`}>
                {t.me.reviewStatus[r.status] ?? r.status}
              </p>
              {r.status === "rejected" && r.moderation_note && (
                <p className="text-xs text-muted" dir="auto">{t.me.adminNote}: {r.moderation_note}</p>
              )}
            </div>
            <Stars value={r.rating_overall} />
          </Link>
        ))}
      </section>

      <form action={signOut}>
        <button className="btn-ghost w-full">{t.signOut}</button>
      </form>

      <DeleteAccount t={t} />
      <LegalLinks t={t} />
    </div>
  );
}

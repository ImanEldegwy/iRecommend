import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { cookies } from "next/headers";
import { setTextSize, signOut } from "@/app/actions";
import { displayPhone } from "@/lib/validation";
import { Stars } from "@/components/stars";
import { DeleteAccount } from "@/components/delete-account";
import { FormError } from "@/components/form-error";
import { MEMBER_TYPES } from "@/lib/places";
import { updateMyDetails } from "./actions";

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

export default async function MePage({ searchParams }: PageProps<"/me">) {
  const [{ supabase, userId, profile, email, community }, { t, lang }, sp] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const { data } = await supabase
    .from("reviews")
    .select("id, worker_id, trade_id, job_date, rating_overall, status, moderation_note, worker:workers(name)")
    .eq("author_id", userId)
    .order("created_at", { ascending: false })
    .returns<MyReview[]>();
  const reviews = data ?? [];
  // Freshness: people I last reviewed more than 6 months ago (by my newest review of them for that service).
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const newest = new Map<string, MyReview>();
  for (const r of reviews) {
    if (r.status !== "visible") continue;
    const key = `${r.worker_id}:${r.trade_id}`;
    const cur = newest.get(key);
    if (!cur || r.job_date > cur.job_date) newest.set(key, r);
  }
  const stale = [...newest.values()].filter((r) => new Date(r.job_date) < sixMonthsAgo).slice(0, 5);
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

      <details id="details" className="card" open={Boolean(sp.saved || sp.error)}>
        <summary className="cursor-pointer font-bold">✎ {t.me.editTitle}</summary>
        <form action={updateMyDetails} className="mt-3 space-y-3">
          <p className="text-sm text-muted">{t.me.editHint}</p>
          <div>
            <label className="label" htmlFor="full_name">{t.me.fullName}</label>
            <input className="field" id="full_name" name="full_name" required minLength={2} maxLength={100} defaultValue={profile.full_name} dir="auto" />
          </div>
          <div>
            <label className="label" htmlFor="phone">{t.me.phone}</label>
            <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" defaultValue={displayPhone(profile.phone)} />
          </div>
          <fieldset>
            <legend className="label">{t.me.memberType}</legend>
            <div className="flex flex-wrap gap-2">
              {MEMBER_TYPES[community.kind].map((mt) => (
                <label key={mt} className="cursor-pointer">
                  <input type="radio" name="member_type" value={mt} required defaultChecked={community.member_type === mt} className="peer sr-only" />
                  <span className="inline-block rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                    {t.kinds.memberTypes[mt]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="building">{t.kinds[community.kind].building}</label>
              <input className="field" id="building" name="building" required maxLength={40} defaultValue={community.building} dir="auto" />
            </div>
            <div>
              <label className="label" htmlFor="unit_number">{t.kinds[community.kind].unit}</label>
              <input className="field" id="unit_number" name="unit_number" maxLength={20} required={community.kind === "compound"} defaultValue={community.unit_number ?? ""} dir="auto" />
            </div>
          </div>
          {community.kind === "school" && (
            <>
              <div>
                <label className="label" htmlFor="child_name">{t.kinds.childName}</label>
                <input className="field" id="child_name" name="child_name" maxLength={80} defaultValue={community.child_name ?? ""} dir="auto" />
                <p className="mt-1 text-xs text-muted">{t.kinds.childHint}</p>
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="guardian_consent" value="yes" className="mt-1 size-4 shrink-0 accent-accent" />
                <span>{t.privacy.guardian}</span>
              </label>
            </>
          )}
          {sp.error && (
            <FormError message={sp.error === "phone" ? t.errors.phone : sp.error === "guardian" ? t.privacy.guardianRequired : sp.error === "name" || sp.error === "unit" ? t.errors.required : t.errors.generic} />
          )}
          {sp.saved && <p role="status" className="text-sm font-semibold text-accent">✓ {t.me.saved}</p>}
          <button className="btn w-full">{t.me.save}</button>
        </form>
      </details>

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

      {stale.length > 0 && (
        <section className="card space-y-2 border-amber-300 bg-amber-50 text-amber-950">
          <h2 className="font-bold">🕒 {t.me.stillGood}</h2>
          <p className="text-sm">{t.me.stillGoodHint}</p>
          <ul className="space-y-1.5">
            {stale.map((r) => (
              <li key={r.id}>
                <Link href={`/workers/${r.worker_id}/review?trade=${r.trade_id}`} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold">
                  <span dir="auto">{r.worker?.name}</span>
                  <span className="text-accent">✍️ {t.me.freshReview}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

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
    </div>
  );
}

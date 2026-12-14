import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { COMMUNITY_TZ, formatLongDate, formatNumber, formatTime, getDict } from "@/lib/i18n";

type Row = {
  user_id: string;
  role: string;
  building: string;
  member_type: string | null;
  created_at: string;
  profile: { full_name: string } | null;
};

const DAYS = 30;
const CHART_DAYS = 14;

/** "2026-12-13" for a moment, in the community's time zone, so days split at Cairo midnight. */
function dayKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: COMMUNITY_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** The current moment and the start of the 30-day window. */
function window30() {
  const now = new Date();
  return { now, since: new Date(now.getTime() - DAYS * 24 * 3600 * 1000).toISOString() };
}

/** Who joined the open community in the last 30 days, grouped by day, with a 14-day bar strip on top. */
export default async function NewNeighborsPage() {
  const [{ supabase, community, userId }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const tn = t.home.newNeighbors;
  const { now, since } = window30();
  const { data } = await supabase
    .from("memberships")
    .select("user_id, role, building, member_type, created_at, profile:profiles!memberships_user_id_fkey(full_name)")
    .eq("community_id", community.id)
    .eq("status", "verified")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(500)
    .returns<Row[]>();
  const rows = data ?? [];

  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = dayKey(new Date(r.created_at));
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 24 * 3600 * 1000));
  const chart = Array.from({ length: CHART_DAYS }, (_, i) => {
    const d = new Date(now.getTime() - (CHART_DAYS - 1 - i) * 24 * 3600 * 1000);
    const k = dayKey(d);
    return { k, n: groups.get(k)?.length ?? 0, d };
  });
  const max = Math.max(1, ...chart.map((c) => c.n));
  const dayNum = (d: Date) => new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", timeZone: COMMUNITY_TZ }).format(d);
  const school = community.kind === "school";
  const sub = (r: Row) => {
    const type = r.member_type ? t.kinds.memberTypes[r.member_type as keyof typeof t.kinds.memberTypes] : null;
    const place = `${t.kinds[community.kind].building}: ${r.building}`;
    return school ? [type, place].filter(Boolean).join(" · ") : place;
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/community" className="text-sm font-semibold text-accent hover:underline">
        › {tn.back}
      </Link>
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white shadow-lg">
        <h1 className="text-2xl font-extrabold">👋 {tn.title}</h1>
        <p className="mt-1 text-sm text-white/90">{tn.intro}</p>
        <p className="mt-3 inline-block rounded-full bg-white/20 px-3 py-1 text-sm font-bold">{tn.total(rows.length)}</p>
      </section>

      <section className="card" aria-label={tn.chart}>
        <h2 className="text-sm font-bold text-muted">{tn.chart}</h2>
        <ol className="mt-3 flex h-32 items-end gap-1">
          {chart.map((c) => (
            <li key={c.k} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${formatLongDate(c.d.toISOString(), lang)}: ${tn.perDay(c.n)}`}>
              {c.n > 0 && <span className="text-[11px] font-bold text-accent">{formatNumber(c.n, lang)}</span>}
              <span
                className={`w-full rounded-t-md ${c.n > 0 ? "bg-accent" : "bg-border/60"} ${c.k === today ? "ring-2 ring-accent/40" : ""}`}
                style={{ height: c.n > 0 ? `${Math.max(10, (c.n / max) * 80)}%` : "4px" }}
              />
              <span className={`text-[10px] ${c.k === today ? "font-bold text-accent" : "text-muted"}`}>{dayNum(c.d)}</span>
            </li>
          ))}
        </ol>
      </section>

      {rows.length === 0 ? (
        <p className="card text-center text-muted">{tn.none}</p>
      ) : (
        [...groups.entries()].map(([k, list]) => (
          <section key={k} className="space-y-2">
            <h2 className="flex items-center justify-between gap-2 px-1">
              <span className="font-extrabold">
                {k === today ? tn.today : k === yesterday ? tn.yesterday : formatLongDate(list[0].created_at, lang)}
              </span>
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">{tn.perDay(list.length)}</span>
            </h2>
            <ul className="card divide-y divide-border p-0">
              {list.map((r) => {
                const name = r.profile?.full_name ?? "";
                return (
                  <li key={r.user_id} className="flex items-center gap-3 px-4 py-3">
                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] font-bold text-white">
                      {name.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <span dir="auto" className="truncate">{name}</span>
                        {r.user_id === userId && <span className="rounded-full bg-accent-soft px-2 text-[11px] font-bold text-accent">{tn.you}</span>}
                        {r.role === "leader" && <span className="rounded-full bg-amber-100 px-2 text-[11px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-100">{tn.leader}</span>}
                      </p>
                      {sub(r) && <p className="truncate text-sm text-muted">{sub(r)}</p>}
                    </div>
                    <span className="shrink-0 text-xs text-muted">{formatTime(r.created_at, lang)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

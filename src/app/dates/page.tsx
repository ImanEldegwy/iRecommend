import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, type Lang } from "@/lib/i18n";
import { DateForm, type DateFormLabels } from "./date-form";
import { removeDate } from "./actions";
import { cairoToday, daysUntil, KIND_ICONS, KIND_STYLES, KINDS, type Kind } from "./kinds";

type Row = { id: string; title: string; kind: Kind; starts_on: string; ends_on: string | null; note: string | null };

const fmt = (day: string, lang: Lang, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** "Thu 24 Dec" or "27 Dec – 6 Jan". */
function dayRange(r: Row, lang: Lang) {
  const one = (d: string) => fmt(d, lang, { weekday: "short", day: "numeric", month: "short" });
  return r.ends_on ? `${fmt(r.starts_on, lang, { day: "numeric", month: "short" })} – ${fmt(r.ends_on, lang, { day: "numeric", month: "short" })}` : one(r.starts_on);
}

/** The school (or office) calendar: holidays, breaks, exams, parents' days. Leaders keep it up to date. */
export default async function DatesPage() {
  const [{ supabase, isLeader }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const td = t.dates;
  const { data } = await supabase
    .from("community_dates")
    .select("id, title, kind, starts_on, ends_on, note")
    .order("starts_on")
    .order("title")
    .returns<Row[]>();
  const rows = data ?? [];
  const today = cairoToday();
  const isPast = (r: Row) => (r.ends_on ?? r.starts_on) < today;
  const upcoming = rows.filter((r) => !isPast(r));
  const past = rows.filter(isPast).reverse();
  const next = upcoming[0];

  const months = new Map<string, Row[]>();
  for (const r of upcoming) {
    const key = r.starts_on.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), r]);
  }

  const kindOptions = KINDS.map((k) => ({ value: k, label: `${KIND_ICONS[k]} ${td.kinds[k]}` }));
  const labels: DateFormLabels = {
    fTitle: td.fTitle, fTitlePlaceholder: td.fTitlePlaceholder, fKind: td.fKind, fStart: td.fStart, fEnd: td.fEnd,
    fEndHint: td.fEndHint, fNote: td.fNote, fNotePlaceholder: td.fNotePlaceholder, save: td.save,
  };

  const when = (r: Row) => {
    const n = daysUntil(r.starts_on, today);
    if (n <= 0) return td.now;
    if (n === 1) return td.tomorrow;
    return td.inDays(n);
  };

  const item = (r: Row, showWhen: boolean) => (
    <li key={r.id} className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl ${KIND_STYLES[r.kind]}`}>{KIND_ICONS[r.kind]}</span>
        <div className="min-w-0 flex-1">
          <p className="font-bold" dir="auto">{r.title}</p>
          <p className="text-sm text-muted">
            {dayRange(r, lang)}
            {showWhen && <span className="ms-2 rounded-full bg-background px-2 py-0.5 text-xs font-semibold">{when(r)}</span>}
          </p>
          {r.note && <p className="mt-0.5 text-sm" dir="auto">{r.note}</p>}
        </div>
        <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-bold sm:inline ${KIND_STYLES[r.kind]}`}>{td.kinds[r.kind]}</span>
      </div>
      {isLeader && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold text-accent">✏️ {td.edit}</summary>
          <DateForm kinds={kindOptions} labels={labels} initial={r} />
          <details className="mt-3">
            <summary className="cursor-pointer font-semibold text-danger">🗑️ {td.remove}</summary>
            <form action={removeDate} className="mt-2 flex items-center gap-2">
              <input type="hidden" name="id" value={r.id} />
              <span>{td.removeConfirm}</span>
              <button className="rounded-lg bg-danger px-3 py-1 font-bold text-white">{td.remove}</button>
            </form>
          </details>
        </details>
      )}
    </li>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/community" className="text-sm font-semibold text-accent hover:underline">› {td.back}</Link>
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white shadow-lg">
        <h1 className="text-2xl font-extrabold">📅 {td.title}</h1>
        {next && (
          <p className="mt-2 text-sm font-semibold text-white/90">
            {td.next}: <span dir="auto">{next.title}</span> · {when(next)}
          </p>
        )}
      </section>

      {isLeader && (
        <section className="card border-dashed">
          <details>
            <summary className="cursor-pointer font-bold text-accent">＋ {td.add}</summary>
            <p className="hint mt-1">{td.leaderHint}</p>
            <DateForm kinds={kindOptions} labels={labels} initial={{ title: "", kind: "holiday", starts_on: "", ends_on: null, note: null }} />
          </details>
        </section>
      )}

      {upcoming.length === 0 && <p className="card text-sm text-muted">{td.empty}</p>}

      {[...months.entries()].map(([month, list]) => (
        <section key={month} className="card">
          <h2 className="mb-3 text-lg font-extrabold">{fmt(`${month}-01`, lang, { month: "long", year: "numeric" })}</h2>
          <ul className="divide-y divide-border">{list.map((r) => item(r, true))}</ul>
        </section>
      ))}

      {past.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer font-bold text-muted">{td.past(past.length)}</summary>
          <ul className="mt-3 divide-y divide-border opacity-70">{past.map((r) => item(r, false))}</ul>
        </details>
      )}

      <p className="text-xs text-muted">{td.disclaimer}</p>
    </div>
  );
}

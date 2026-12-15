import Link from "next/link";
import type { ReactNode } from "react";
import { requireVerified } from "@/lib/auth";
import { COMMUNITY_TZ, communityHour, formatTime, getDict, timeAgo, type Dict, type Lang } from "@/lib/i18n";
import { getTrades, MIN_REVIEWERS_FOR_STARS, tradeName, type Trade } from "@/lib/data";
import { guessTrades } from "@/lib/trade-hints";
import { latinDigits } from "@/lib/validation";
import type { CommunityKind } from "@/lib/places";
import { Stars } from "@/components/stars";
import { openInCommunity } from "./my/actions";
import { AskBox } from "./my/ask-box";

type Summary = {
  id: string;
  name: string;
  city: string | null;
  kind: CommunityKind;
  theme: "classic" | "crimson" | "sage";
  role: "member" | "leader";
  is_current: boolean;
  members: number;
  new_members: number;
  new_questions: number;
  unanswered: number;
  upcoming_events: number;
  active_campaigns: number;
  new_listings: number;
  recommendations: number;
  new_recommendations: number;
  pending: number | null;
};

type UpcomingEvent = {
  id: string;
  community_id: string;
  community_name: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
};

type Hit = {
  worker_id: string;
  community_id: string;
  community_name: string;
  provider_id: string | null;
  name: string;
  trade_ids: number[];
  reviewer_count: number;
  review_count: number;
  overall: number | null;
  hire_again_pct: number | null;
  last_job_date: string | null;
};

/** Each community's own accent color (the same as its theme), so the cards are told apart at a glance. */
const THEME_ACCENT = { classic: "#0f766e", crimson: "#d31148", sage: "#4f8a63" } as const;

/** "14 Dec" in Cairo time. */
function dayMonth(date: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", timeZone: COMMUNITY_TZ }).format(new Date(date));
}

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

/**
 * The person's own home: every community they're a verified member of, what's new in each,
 * events coming up in all of them, and one search for recommendations across all of them.
 */
export default async function MyHomePage({ searchParams }: PageProps<"/">) {
  const [{ supabase, profile, community }, { t, lang }, params] = await Promise.all([requireVerified(), getDict(), searchParams]);
  const tm = t.my;
  // Same cleanup as the Trusted search: letters, digits and spaces only.
  const q = latinDigits(one(params.q) ?? "").replace(/[^\p{L}\p{N} ]/gu, "").trim().slice(0, 50);

  const [{ data: summaryData }, { data: eventData }, trades, { data: topicData }, { data: questionData }] = await Promise.all([
    supabase.rpc("my_home_summary"),
    supabase.rpc("my_upcoming_events", { p_limit: 6 }),
    getTrades(supabase),
    supabase.from("topics").select("slug, name_ar, name_en, icon, kinds").order("sort_order"),
    supabase.rpc("my_questions", { p_limit: 30 }),
  ]);
  const myQuestions = groupQuestions((questionData ?? []) as MyQuestion[]).slice(0, 6);
  const communities = (summaryData ?? []) as Summary[];
  const events = (eventData ?? []) as UpcomingEvent[];
  const tradeById = new Map(trades.map((tr) => [tr.id, tr]));
  // Topics offered in any of the member's kinds of community (a school's own topics only reach schools).
  const kinds = new Set(communities.map((c) => c.kind));
  const askTopics = ((topicData ?? []) as { slug: string; name_ar: string; name_en: string; icon: string; kinds: string[] }[])
    .filter((tp) => tp.kinds.some((k) => kinds.has(k as CommunityKind)))
    .map((tp) => ({ slug: tp.slug, label: `${tp.icon} ${lang === "ar" ? tp.name_ar : tp.name_en}` }));

  let hits: Hit[] = [];
  if (q) {
    // Words that point to a service ("سباك", "dentist") find everyone in it, as on /workers.
    const slugs = guessTrades(q);
    const lower = q.toLowerCase();
    const tradeIds = trades
      .filter((tr) => slugs.includes(tr.slug) || (q.length >= 3 && (tr.name_ar.includes(q) || tr.name_en.toLowerCase().includes(lower))))
      .map((tr) => tr.id);
    const { data } = await supabase.rpc("search_my_communities", { p_query: q, p_trade_ids: tradeIds });
    hits = (data ?? []) as Hit[];
  }
  const groups = groupByProvider(hits);

  const hour = communityHour();
  const greet = hour < 12 ? t.home.greet.morning : hour < 17 ? t.home.greet.afternoon : t.home.greet.evening;
  const firstName = profile.full_name.split(" ")[0];

  return (
    <div className="space-y-8">
      <section className="space-y-1">
        <p className="text-sm font-semibold text-muted">{greet}{lang === "ar" ? "،" : ","} {firstName}</p>
        <h1 className="text-3xl font-extrabold leading-tight">{tm.title}</h1>
        <p className="text-sm text-muted">{tm.intro(communities.length)}</p>
      </section>

      {/* One search across every community */}
      <section className="card space-y-3 border-accent/40 bg-accent-soft/40">
        <h2 className="font-bold">⭐ {tm.searchTitle}</h2>
        <form action="/" role="search" className="flex gap-2">
          <input
            className="field flex-1" name="q" defaultValue={q} type="search" dir="auto"
            placeholder={tm.searchPlaceholder} aria-label={tm.searchPlaceholder}
          />
          <button className="btn px-4">🔍 <span className="hidden sm:inline">{tm.searchButton}</span></button>
        </form>
        {communities.length > 0 && (
          <p className="flex flex-wrap gap-1.5 text-xs text-muted">
            {communities.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 ring-1 ring-border">
                <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: THEME_ACCENT[c.theme] }} />
                <bdi>{c.name}</bdi>
              </span>
            ))}
          </p>
        )}
      </section>

      {communities.length > 0 && askTopics.length > 0 && (
        <AskBox
          t={{ title: tm.askTitle, placeholder: tm.askPlaceholder, details: tm.askDetails, topic: tm.askTopic, askIn: tm.askIn, button: tm.askButton }}
          topics={askTopics}
          communities={communities.map((c) => ({ id: c.id, name: c.name, color: THEME_ACCENT[c.theme] }))}
        />
      )}

      {myQuestions.length > 0 && (
        <section id="my-questions" className="scroll-mt-20 space-y-3">
          <h2 className="text-lg font-extrabold">💬 {tm.myQuestions}</h2>
          <ul className="card divide-y divide-border p-0">
            {myQuestions.map((g) => (
              <li key={g.key} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-semibold"><bdi>{g.title}</bdi></p>
                  <span className="shrink-0 text-xs text-muted">{timeAgo(g.lastActivity, lang)}</span>
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {g.rows.map((r) => {
                    const theme = communities.find((c) => c.id === r.community_id)?.theme ?? "classic";
                    return (
                      <li key={r.id}>
                        <OpenIn
                          communityId={r.community_id} current={community.id} href={`/ask/${r.id}`}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition hover:ring-accent ${r.new_answers > 0 ? "bg-accent-soft ring-accent" : "bg-background ring-border"}`}
                        >
                          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: THEME_ACCENT[theme] }} />
                          <bdi>{r.community_name}</bdi>
                          <span className="text-muted">·</span>
                          {r.solved ? <span className="text-accent">✓ {tm.solved}</span> : <span>{tm.answers(r.answers)}</span>}
                          {r.new_answers > 0 && <span className="rounded-full bg-accent px-1.5 text-[10px] font-bold text-white dark:text-black">{tm.newAnswers(r.new_answers)}</span>}
                        </OpenIn>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      {q && (
        <section className="space-y-3" aria-live="polite">
          {groups.length > 0 && <h2 className="text-lg font-extrabold">{tm.results(groups.length)}</h2>}
          {groups.length === 0 ? (
            <div className="card flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">{tm.noResults(q)}</p>
              <Link href={`/ask/new?${new URLSearchParams({ title: t.search.askTitle(q) })}`} className="btn px-3 py-1.5 text-sm">
                💬 {tm.askNeighbors}
              </Link>
            </div>
          ) : (
            <ul className="space-y-3">
              {groups.map((g) => (
                <li key={g.key}>
                  <ResultCard group={g} tradeById={tradeById} current={community.id} themes={communities} t={t} lang={lang} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* A card for each community */}
      <section className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {communities.map((c) => (
            <CommunityCard key={c.id} c={c} t={t} lang={lang} />
          ))}
        </div>
        <Link href="/communities" className="btn-ghost block w-full text-center text-sm">{tm.manage}</Link>
      </section>

      {/* Events from every community, soonest first */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">🎪 {tm.comingUp}</h2>
        {events.length === 0 ? (
          <p className="card text-sm text-muted">{tm.noEvents}</p>
        ) : (
          <ul className="card divide-y divide-border p-0">
            {events.map((e) => {
              const theme = communities.find((c) => c.id === e.community_id)?.theme ?? "classic";
              return (
                <li key={e.id}>
                  <OpenIn communityId={e.community_id} current={community.id} href={`/events/${e.id}`} className="flex w-full items-center gap-3 p-4 text-start transition hover:bg-background">
                    <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-background py-1 text-center leading-tight">
                      <span className="text-[11px] font-semibold text-muted">{dayMonth(e.starts_at, lang)}</span>
                      <span className="text-xs font-bold">{formatTime(e.starts_at, lang)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold"><bdi>{e.title}</bdi></span>
                      <span className="flex items-center gap-1 truncate text-xs text-muted">
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: THEME_ACCENT[theme] }} />
                        <bdi>{e.community_name}</bdi>
                        {e.location && <> · <bdi>{e.location}</bdi></>}
                      </span>
                    </span>
                  </OpenIn>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** A link inside the open community; for another community, a button that opens it first and then goes there. */
function OpenIn({ communityId, current, href, className, children }: { communityId: string; current: string; href: string; className: string; children: ReactNode }) {
  if (communityId === current) return <Link href={href} className={className}>{children}</Link>;
  return (
    <form action={openInCommunity}>
      <input type="hidden" name="community_id" value={communityId} />
      <input type="hidden" name="next" value={href} />
      <button className={className}>{children}</button>
    </form>
  );
}

function CommunityCard({ c, t, lang }: { c: Summary; t: Dict; lang: Lang }) {
  const tm = t.my;
  const num = (n: number) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB");
  const news = [
    c.new_members > 0 && { icon: "👋", text: tm.stat.newMembers(c.new_members), href: "/neighbors" },
    c.new_questions > 0 && { icon: "💬", text: tm.stat.questions(c.new_questions), href: "/ask" },
    c.unanswered > 0 && { icon: "⏳", text: tm.stat.unanswered(c.unanswered), href: "/ask?filter=open" },
    c.upcoming_events > 0 && { icon: "🎪", text: tm.stat.events(c.upcoming_events), href: "/events" },
    c.active_campaigns > 0 && { icon: "🤝", text: tm.stat.campaigns(c.active_campaigns), href: "/events" },
    c.new_listings > 0 && { icon: "🛍️", text: tm.stat.listings(c.new_listings), href: "/market" },
  ].filter(Boolean) as { icon: string; text: string; href: string }[];
  const accent = THEME_ACCENT[c.theme];

  return (
    <article className={`card relative space-y-3 overflow-hidden ${c.is_current ? "ring-2 ring-accent/40" : ""}`}>
      <span aria-hidden className="absolute inset-y-0 start-0 w-1.5" style={{ background: accent }} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold">
            {t.kinds[c.kind]?.icon} <bdi>{c.name}</bdi>
          </p>
          <p className="text-xs text-muted">
            {c.city && <><bdi>{c.city}</bdi> · </>}
            {num(c.members)} {tm.members}
            {c.role === "leader" && (
              <span className="ms-2 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: accent }}>{tm.leader}</span>
            )}
          </p>
        </div>
        <OpenIn communityId={c.id} current={c.is_current ? c.id : ""} href="/community" className="btn shrink-0 px-3 py-1.5 text-sm">
          {c.is_current ? tm.openNow : tm.open}
        </OpenIn>
      </div>

      {c.pending != null && c.pending > 0 && (
        <OpenIn communityId={c.id} current={c.is_current ? c.id : ""} href="/admin" className="inline-flex items-center gap-1.5 rounded-full bg-danger/10 px-3 py-1 text-sm font-bold text-danger">
          🛡️ {tm.pending(c.pending)}
        </OpenIn>
      )}

      <div className="space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{tm.week}</p>
        {news.length === 0 ? (
          <p className="text-sm text-muted">{tm.quiet}</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {news.map((n) => (
              <li key={n.text}>
                <OpenIn communityId={c.id} current={c.is_current ? c.id : ""} href={n.href} className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 text-xs font-semibold ring-1 ring-border transition hover:ring-accent">
                  <span aria-hidden>{n.icon}</span> {n.text}
                </OpenIn>
              </li>
            ))}
          </ul>
        )}
      </div>

      <OpenIn communityId={c.id} current={c.is_current ? c.id : ""} href="/workers" className="flex w-full items-center justify-between gap-2 rounded-xl bg-background px-3 py-2 text-sm font-semibold transition hover:bg-accent-soft">
        <span>⭐ {tm.stat.recommendations(c.recommendations)}</span>
        {c.new_recommendations > 0 && <span className="text-xs font-bold text-accent">{tm.stat.newRecommendations(c.new_recommendations)}</span>}
      </OpenIn>
    </article>
  );
}

type MyQuestion = {
  id: string;
  community_id: string;
  community_name: string;
  title: string;
  created_at: string;
  last_activity_at: string;
  answers: number;
  new_answers: number;
  solved: boolean;
};

type QuestionGroup = { key: string; title: string; lastActivity: string; rows: MyQuestion[] };

/** A question asked in several communities at once shows as one line, with each community's answers. */
function groupQuestions(rows: MyQuestion[]): QuestionGroup[] {
  const groups = new Map<string, QuestionGroup>();
  for (const r of rows) {
    // Same words asked within the same hour = one question sent to several communities.
    const key = `${r.title.trim()}|${r.created_at.slice(0, 13)}`;
    const g = groups.get(key) ?? { key, title: r.title, lastActivity: r.last_activity_at, rows: [] };
    g.rows.push(r);
    if (r.last_activity_at > g.lastActivity) g.lastActivity = r.last_activity_at;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
}

type Group = { key: string; name: string; tradeIds: number[]; rows: Hit[] };

/** The same provider listed in two communities (same phone) is one card with a line per community. */
function groupByProvider(hits: Hit[]): Group[] {
  const groups = new Map<string, Group>();
  for (const h of hits) {
    const key = h.provider_id ?? h.worker_id;
    const g = groups.get(key) ?? { key, name: h.name, tradeIds: [], rows: [] };
    g.rows.push(h);
    for (const id of h.trade_ids) if (!g.tradeIds.includes(id)) g.tradeIds.push(id);
    groups.set(key, g);
  }
  // Most-reviewed first (the database already sorted the rows that way).
  return [...groups.values()];
}

function ResultCard({ group, tradeById, current, themes, t, lang }: {
  group: Group; tradeById: Map<number, Trade>; current: string; themes: Summary[]; t: Dict; lang: Lang;
}) {
  const tm = t.my;
  const services = group.tradeIds.map((id) => tradeById.get(id)).filter(Boolean) as Trade[];
  return (
    <article className="card space-y-2">
      <div className="min-w-0">
        <p className="truncate text-lg font-bold"><bdi>{group.name}</bdi></p>
        {services.length > 0 && (
          <p className="truncate text-sm text-muted">{services.map((tr) => `${tr.icon} ${tradeName(tr, lang)}`).join(" · ")}</p>
        )}
        {group.rows.length > 1 && <p className="mt-0.5 text-xs font-semibold text-accent">{tm.inCommunities(group.rows.length)}</p>}
      </div>
      <ul className="space-y-1.5">
        {group.rows.map((r) => {
          const theme = themes.find((c) => c.id === r.community_id)?.theme ?? "classic";
          const rated = r.overall != null && r.reviewer_count >= MIN_REVIEWERS_FOR_STARS;
          return (
            <li key={r.worker_id}>
              <OpenIn communityId={r.community_id} current={current} href={`/workers/${r.worker_id}`} className="flex w-full items-center gap-2 rounded-xl bg-background px-3 py-2 text-start text-sm transition hover:bg-accent-soft">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: THEME_ACCENT[theme] }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold"><bdi>{r.community_name}</bdi></span>
                  <span className="block text-xs text-muted">
                    {rated ? (
                      <>
                        <Stars value={Number(r.overall)} size="text-xs" /> {Number(r.overall).toFixed(1)} · {tm.reviews(r.review_count)}
                        {r.hire_again_pct != null && <> · {tm.hireAgain(r.hire_again_pct)}</>}
                      </>
                    ) : r.review_count > 0 ? (
                      <>{tm.reviews(r.review_count)} · {tm.starsSoon(r.reviewer_count)}</>
                    ) : (
                      tm.noReviews
                    )}
                  </span>
                </span>
                <span aria-hidden className="shrink-0 text-accent rtl:rotate-180">→</span>
              </OpenIn>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

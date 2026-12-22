import Link from "next/link";
import { FEATURES } from "@/lib/features";
import { requireVerified } from "@/lib/auth";
import { communityHour, dateParts, getDict, formatDate, type Dict, type Lang } from "@/lib/i18n";
import { getActiveEvents, getEventCounts, getTopics, LISTING_FIELDS, signPhotos, tradeName, type CommunityEvent, type Listing } from "@/lib/data";
import { ListingCard, priceLabel } from "../market/listing-card";
import { NewsTicker, type TickerItem } from "@/components/news-ticker";
import { eventBadges, whenLabel } from "../events/event-card";
import { coverEmoji, coverGradient } from "@/lib/covers";
import { cairoToday, daysUntil } from "../dates/kinds";

type QuestionRow = {
  id: string;
  title: string;
  last_activity_at: string;
  topic: { icon: string } | null;
  author: { full_name: string } | null;
  answers: { count: number }[];
};

/** The moment `days` days ago, for "this week" counts. */
function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
}

/** Soft colors for the topic chips. */
// One column per stat so the tiles always fill the row (some stats are behind feature flags).
const PULSE_COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };

const CHIP_TINTS = [
  "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100",
  "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100",
  "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-100",
  "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-100",
];

/** The community's home: what's happening and the main things people come to do. */
export default async function HomePage() {
  const [{ supabase, community, isLeader, profile }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const weekAgo = daysAgoIso(7);
  // Platform admins: requests from providers waiting for an answer (they were promised one within 2 working days).
  const openProviderRequests =
    profile.role === "admin"
      ? (((await supabase.rpc("list_provider_requests")).data ?? []) as { status: string }[]).filter((r) => r.status === "open").length
      : 0;

  const [{ data: details }, { data: questionData }, { data: listingData }, active, topics, members, weekQuestions, newMembers, pending, { data: recentQuestions }] = await Promise.all([
    supabase.from("communities").select("name, city, description").eq("id", community.id).maybeSingle(),
    supabase
      .from("questions")
      .select("id, title, last_activity_at, topic:topics(icon), author:profiles(full_name), answers!answers_question_id_fkey(count)")
      .eq("status", "visible")
      .eq("answers.status", "visible")
      .order("last_activity_at", { ascending: false })
      .limit(5)
      .returns<QuestionRow[]>(),
    supabase
      .from("listings")
      .select(LISTING_FIELDS)
      .in("status", ["available", "reserved"])
      .order("created_at", { ascending: false })
      .limit(8)
      .returns<Listing[]>(),
    getActiveEvents(supabase, false),
    getTopics(supabase, community.kind),
    supabase.from("memberships").select("user_id", { count: "exact", head: true }).eq("community_id", community.id).eq("status", "verified"),
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("status", "visible").gte("created_at", weekAgo),
    supabase
      .from("memberships")
      .select("user_id", { count: "exact", head: true })
      .eq("community_id", community.id)
      .eq("status", "verified")
      .gte("created_at", weekAgo),
    isLeader
      ? Promise.all([supabase.rpc("list_pending_owners"), supabase.rpc("list_pending_reviews")]).then(
          ([o, r]) => (o.data?.length ?? 0) + (r.data?.length ?? 0),
        )
      : Promise.resolve(0),
    // Neighbors' questions from the last two weeks, to count the ones still waiting for an answer.
    supabase
      .from("questions")
      .select("id, author_id, answers!answers_question_id_fkey(count)")
      .eq("status", "visible")
      .eq("answers.status", "visible")
      .neq("author_id", profile.id)
      .gte("created_at", daysAgoIso(14))
      .limit(100)
      .returns<{ id: string; author_id: string; answers: { count: number }[] }[]>(),
  ]);
  // Important numbers: the newest notice from the office, and for leaders how many numbers members reported.
  // Separate queries that simply return nothing until the important-numbers migration runs.
  const today = cairoToday();
  const [{ data: noticeRows }, { data: flagRows }, { data: dateRows }, { count: guideCount }] = await Promise.all([
    supabase
      .from("community_notices")
      .select("id, body")
      .or(`ends_on.is.null,ends_on.gte.${new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date())}`)
      .order("created_at", { ascending: false }).limit(1).returns<{ id: string; body: string }[]>(),
    isLeader ? supabase.from("contact_flags").select("contact_id").returns<{ contact_id: string }[]>() : Promise.resolve({ data: [] as { contact_id: string }[] }),
    // Important dates: the next one still running or coming (nothing until the important-dates migration runs).
    supabase
      .from("community_dates")
      .select("id, title, starts_on, ends_on")
      .or(`ends_on.gte.${today},and(ends_on.is.null,starts_on.gte.${today})`)
      .order("starts_on")
      .limit(1)
      .returns<{ id: string; title: string; starts_on: string; ends_on: string | null }[]>(),
    // The guide (handbook questions): shown as a tile once there is something in it.
    supabase.from("community_guide").select("id", { count: "exact", head: true }),
  ]);
  const nextDate = dateRows?.[0];
  const nextDateIn = nextDate ? daysUntil(nextDate.starts_on, today) : 0;
  const notice = noticeRows?.[0];
  const flaggedNumbers = new Set((flagRows ?? []).map((f) => f.contact_id)).size;
  const waiting = (recentQuestions ?? []).filter((q) => (q.answers[0]?.count ?? 0) === 0).length;
  const questions = questionData ?? [];
  const listings = FEATURES.market ? listingData ?? [] : [];
  const upcoming = !FEATURES.events ? [] : active.events.filter((e) => e.status === "visible");
  const campaigns = FEATURES.events && FEATURES.campaigns ? active.campaigns.filter((e) => e.status === "visible") : [];
  const happening = [...upcoming.slice(0, 6), ...campaigns.slice(0, 3)];
  const [listingPhotos, eventPhotos, eventCounts] = await Promise.all([
    signPhotos(supabase, listings.flatMap((l) => l.photo_paths.slice(0, 1)), "listing-photos"),
    signPhotos(supabase, happening.flatMap((e) => (e.photo_path ? [e.photo_path] : [])), "event-photos"),
    getEventCounts(supabase, happening.filter((e) => e.kind === "event").map((e) => e.id)),
  ]);

  const actions = [
    ...(FEATURES.events ? [{ href: "/events/new", icon: "🎪", label: t.home.short.event, tint: "from-rose-400 to-pink-500" }] : []),
    { href: "/ask/new", icon: "💬", label: t.home.short.ask, tint: "from-sky-400 to-blue-500" },
    ...(FEATURES.market ? [{ href: "/market/new", icon: "🛍️", label: t.home.short.sell, tint: "from-amber-400 to-orange-500" }] : []),
    { href: "/workers", icon: "⭐", label: t.home.short.find, tint: "from-emerald-400 to-teal-500" },
    { href: "/contacts", icon: "📞", label: t.contacts.short, tint: "from-red-400 to-rose-600" },
    ...(FEATURES.offers ? [{ href: "/offers", icon: "🏷️", label: t.offers.short, tint: "from-fuchsia-400 to-purple-600" }] : []),
    ...(community.kind === "school" || nextDate ? [{ href: "/dates", icon: "📅", label: t.dates.short, tint: "from-violet-400 to-indigo-600" }] : []),
    ...((guideCount ?? 0) > 0 || (isLeader && community.kind === "school") ? [{ href: "/guide", icon: "📖", label: t.guide.short, tint: "from-teal-400 to-emerald-600" }] : []),
  ];
  const pulse = [
    { n: members.count ?? 0, label: t.home.pulse.members, icon: "👥", href: "/neighbors" },
    ...(FEATURES.events ? [{ n: upcoming.length, label: t.home.pulse.events, icon: "🎪", href: "/events" }] : []),
    ...(FEATURES.market ? [{ n: listings.length, label: t.home.pulse.listings, icon: "🛍️", href: "/market" }] : []),
    { n: weekQuestions.count ?? 0, label: t.home.pulse.questions, icon: "💬", href: "/ask" },
  ];
  const hour = communityHour();
  const greet = hour < 12 ? t.home.greet.morning : hour < 17 ? t.home.greet.afternoon : t.home.greet.evening;
  const greetIcon = hour >= 5 && hour < 12 ? "☀️" : hour < 17 && hour >= 12 ? "🌤️" : "🌙";
  const ticker = tickerItems({
    t,
    lang,
    communityName: details?.name ?? community.name,
    newMembers: newMembers.count ?? 0,
    events: upcoming.slice(0, 3).map((e) => ({ e, going: eventCounts.get(e.id)?.people })),
    campaigns: campaigns.slice(0, 2),
    listings: listings.slice(0, 3),
    questions: questions.slice(0, 3),
  });
  const firstName = profile.full_name.split(" ")[0];
  const num = (n: number) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB");

  return (
    <div className="space-y-8">
      {openProviderRequests > 0 && (
        <Link href="/communities" className="card flex items-center gap-2 border-danger/40 font-semibold text-danger">
          🧰 {t.communities.providerRequests(openProviderRequests)} →
        </Link>
      )}
      {/* Welcome banner: who you are and where (start side), the community's pulse (end side on desktop, a strip below on phones) */}
      <section className="overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] text-white shadow-md">
        <div className="flex flex-col gap-5 p-5 sm:p-7 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          {/* Text runs keep their own direction (dir=auto on inline spans), but the blocks
              follow the page direction so everything lines up on one edge. */}
          <div className="min-w-0">
            <p className="text-sm text-white/80">
              <span aria-hidden>{greetIcon}</span> {greet}{lang === "ar" ? "،" : ","} <span dir="auto" className="font-semibold text-white">{firstName}</span>
            </p>
            <h1 className="mt-1.5 text-3xl font-extrabold leading-tight sm:text-4xl">
              <span dir="auto">{details?.name ?? community.name}</span>
            </h1>
            {(details?.description || details?.city) && (
              <p className="mt-1.5 line-clamp-2 max-w-xl text-sm text-white/85">
                {details?.description && <span dir="auto">{details.description}</span>}
                {details?.description && details?.city && <span aria-hidden> · </span>}
                {details?.city && <span dir="auto">📍 {details.city}</span>}
              </p>
            )}
            {pending > 0 && (
              <Link href="/admin" className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-bold text-accent shadow-sm">
                🛡️ {t.home.waiting(pending)}
              </Link>
            )}
          </div>
          <ul className={`grid shrink-0 overflow-hidden [&>li+li]:border-s [&>li+li]:border-white/20 rounded-2xl bg-black/15 ring-1 ring-white/15 lg:w-auto ${PULSE_COLS[pulse.length] ?? "grid-cols-4"}`}>
            {pulse.map((p) => {
              const inner = (
                <>
                  <span className="text-2xl font-extrabold leading-none tabular-nums sm:text-3xl">{num(p.n)}</span>
                  <span className="mt-1.5 flex items-center gap-1 text-xs text-white/80">
                    <span aria-hidden className="text-[0.8rem] leading-none">{p.icon}</span>
                    {p.label}
                  </span>
                </>
              );
              const cls = "flex h-full flex-col items-center justify-center px-3 py-3 text-center transition sm:px-6 sm:py-4";
              return (
                <li key={p.label}>
                  {p.href ? <Link href={p.href} className={`${cls} hover:bg-white/10`}>{inner}</Link> : <div className={cls}>{inner}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <NewsTicker items={ticker} label={t.home.ticker} />

      {FEATURES.notices && notice && (
        <Link href="/contacts" className="card flex items-start gap-2 border-amber-300 bg-amber-50 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <span aria-hidden>📢</span>
          <span className="min-w-0">
            <span className="font-bold">{t.contacts.notices}: </span>
            <span className="line-clamp-2 whitespace-pre-line" dir="auto">{notice.body}</span>
          </span>
        </Link>
      )}
      {nextDate && (
        <Link href="/dates" className="card flex items-center gap-2 border-violet-300 bg-violet-50 text-sm dark:border-violet-800 dark:bg-violet-950/40">
          <span className="min-w-0 truncate font-semibold" dir="auto">
            {t.dates.homeNext(nextDate.title, nextDateIn <= 0 ? t.dates.now : nextDateIn === 1 ? t.dates.tomorrow : t.dates.inDays(nextDateIn))}
          </span>
          <span className="ms-auto shrink-0 text-accent">→</span>
        </Link>
      )}
      {flaggedNumbers > 0 && (
        <Link href="/contacts" className="card flex items-center gap-2 border-danger/40 text-sm font-semibold text-danger">
          ⚠️ {t.contacts.flagsTotal(flaggedNumbers)} →
        </Link>
      )}

      {/* Shortcuts */}
      <nav aria-label={t.home.actions} className={`grid gap-2 sm:gap-4 ${actions.length > 5 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-5"}`}>
        {actions.map((a) => (
          <Link key={a.href} href={a.href} className="group flex flex-col items-center gap-1.5 text-center">
            <span
              aria-hidden
              className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-xl shadow-md ring-4 ring-surface transition group-hover:-translate-y-0.5 group-hover:shadow-lg sm:h-16 sm:w-16 ${a.tint}`}
            >
              {a.icon}
            </span>
            <span className="text-xs font-semibold sm:text-sm">{a.label}</span>
          </Link>
        ))}
      </nav>

      {/* Events and campaigns */}
      {FEATURES.events && <section className="space-y-3">
        <SectionHeader title={`🎪 ${t.home.happening}`} href="/events" more={t.home.seeAll} />
        {happening.length === 0 ? (
          <div className="card relative overflow-hidden border-dashed">
            <div aria-hidden className="pointer-events-none absolute -end-6 -top-6 text-7xl opacity-20">🎉</div>
            <p className="relative max-w-md text-sm text-muted">{t.home.noEvents}</p>
            <div className="relative mt-3 flex flex-wrap gap-2">
              <Link href="/events/new" className="btn px-3 py-1.5 text-sm">＋ {t.home.postEvent}</Link>
              {FEATURES.campaigns && <Link href="/events/new?kind=campaign" className="btn-ghost px-3 py-1.5 text-sm">🤝 {t.home.startCampaign}</Link>}
            </div>
          </div>
        ) : (
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {happening.map((e) => (
              <li key={e.id} className="w-64 shrink-0 snap-start sm:w-auto">
                <EventTile event={e} photo={e.photo_path ? eventPhotos.get(e.photo_path) : undefined} going={eventCounts.get(e.id)?.people} t={t} lang={lang} />
              </li>
            ))}
          </ul>
        )}
      </section>}

      {/* Marketplace */}
      {FEATURES.market && <section className="space-y-3">
        <SectionHeader title={`🛍️ ${t.home.latestListings}`} href="/market" more={t.home.seeAll} />
        {listings.length === 0 ? (
          <EmptyCard text={t.home.noListings} href="/market/new" action={t.home.sell} />
        ) : (
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
            {listings.map((l, i) => (
              <li key={l.id} className={`w-40 shrink-0 snap-start sm:w-auto ${i >= 4 ? "sm:hidden" : ""}`}>
                <ListingCard listing={l} photo={listingPhotos.get(l.photo_paths[0] ?? "")} t={t} lang={lang} kind={community.kind} />
              </li>
            ))}
          </ul>
        )}
      </section>}

      {/* Questions, with topics to start from */}
      <section className="space-y-3">
        <SectionHeader title={`💬 ${t.home.asking}`} href="/ask" more={t.home.seeAll} />
        {topics.length > 0 && (
          <ul aria-label={t.home.topics} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {topics.map((tp, i) => (
              <li key={tp.id} className="shrink-0">
                <Link
                  href={`/ask?topic=${tp.slug}`}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition hover:opacity-80 ${CHIP_TINTS[i % CHIP_TINTS.length]}`}
                >
                  <span aria-hidden>{tp.icon}</span>
                  {tradeName(tp, lang)}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {waiting > 0 && (
          <Link href="/ask?filter=open" className="card flex items-center justify-between gap-3 border-accent bg-accent-soft font-semibold transition hover:opacity-90">
            <span>⏳ {t.ask.waiting(waiting)}</span>
            <span className="shrink-0 text-accent">{t.ask.waitingCta}</span>
          </Link>
        )}
        {questions.length === 0 ? (
          <EmptyCard text={t.home.noQuestions} href="/ask/new" action={t.home.ask} />
        ) : (
          <ul className="card divide-y divide-border p-0">
            {questions.map((q) => {
              const count = q.answers[0]?.count ?? 0;
              return (
                <li key={q.id}>
                  <Link href={`/ask/${q.id}`} className="flex items-center gap-3 p-4 transition hover:bg-background">
                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg">
                      {q.topic?.icon ?? "💬"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold" dir="auto">{q.title}</span>
                      <span className="block text-xs text-muted">
                        {q.author?.full_name.split(" ")[0]} · {formatDate(q.last_activity_at, lang, true)}
                      </span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${count ? "bg-accent text-white dark:text-black" : "bg-background text-muted"}`}>
                      💬 {count}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** The running news strip: a mix of what's on, what's for sale, what neighbors ask, and who just joined. */
function tickerItems(p: {
  t: Dict;
  lang: Lang;
  communityName: string;
  newMembers: number;
  events: { e: CommunityEvent; going?: number }[];
  campaigns: CommunityEvent[];
  listings: Listing[];
  questions: QuestionRow[];
}): TickerItem[] {
  const { t, lang } = p;
  const lanes: TickerItem[][] = [
    p.events.map(({ e, going }) => ({
      icon: "🎪",
      text: t.home.tickerEvent(e.title, [whenLabel(e, t, lang), FEATURES.eventBooking && going ? t.events.goingCount(going) : ""].filter(Boolean).join(" · ")),
      href: `/events/${e.id}`,
    })),
    p.listings.map((l) => ({ icon: "🛍️", text: t.home.tickerSale(l.title, priceLabel(l.price_egp, t, lang)), href: `/market/${l.id}` })),
    p.questions.map((q) => ({
      icon: q.topic?.icon ?? "💬",
      text: t.home.tickerAsks(q.author?.full_name.split(" ")[0] ?? "", q.title),
      href: `/ask/${q.id}`,
    })),
    p.campaigns.map((e) => ({ icon: "🤝", text: t.home.tickerCampaign(e.title), href: `/events/${e.id}` })),
  ];
  const items: TickerItem[] = p.newMembers > 0 ? [{ icon: "👋", text: t.home.tickerNeighbors(p.newMembers), href: "/neighbors" }] : [];
  // Take one from each lane in turn so the strip doesn't show three listings in a row.
  for (let i = 0; lanes.some((l) => i < l.length); i++) {
    for (const lane of lanes) if (lane[i]) items.push(lane[i]);
  }
  if (items.length < 2) items.unshift({ icon: "🏡", text: t.home.tickerWelcome(p.communityName) });
  return items;
}

/** A picture-first card for the events carousel: cover photo (or a colorful cover), date badge, title, when and where. */
function EventTile({ event, photo, going, t, lang }: { event: CommunityEvent; photo?: string; going?: number; t: Dict; lang: Lang }) {
  const badges = eventBadges(event, going, t, lang);
  const parts = event.kind === "event" && event.starts_at ? dateParts(event.starts_at, lang) : null;
  return (
    <Link href={`/events/${event.id}`} className="card group flex h-full flex-col overflow-hidden p-0 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className={`relative h-32 bg-gradient-to-br ${coverGradient(event.id)}`}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
        ) : (
          <span aria-hidden className="absolute inset-0 flex items-center justify-center text-5xl drop-shadow">
            {coverEmoji(event.title, event.kind === "campaign" ? "🤝" : "🎪")}
          </span>
        )}
        {parts ? (
          <span className="absolute start-2 top-2 flex min-w-12 flex-col items-center rounded-xl bg-white px-2 py-1 text-center text-stone-900 shadow">
            <span className="text-[10px] font-bold uppercase text-accent">{parts.weekday}</span>
            <span className="text-lg font-extrabold leading-none">{parts.day}</span>
            <span className="text-[10px] font-bold">{parts.month}</span>
          </span>
        ) : (
          <span className="absolute start-2 top-2 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-stone-900 shadow">
            🤝 {t.home.campaignTag}
          </span>
        )}
      </div>
      <div className="flex-1 space-y-0.5 p-3">
        <p className="line-clamp-2 font-bold leading-snug" dir="auto">{event.title}</p>
        <p className="truncate text-xs text-muted">{whenLabel(event, t, lang)}</p>
        {event.location && <p className="truncate text-xs text-muted" dir="auto">📍 {event.location}</p>}
        {badges.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {badges.map((b) => (
              <span key={b} className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent">{b}</span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}

function SectionHeader({ title, href, more }: { title: string; href: string; more: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <Link href={href} className="shrink-0 rounded-full px-3 py-1 text-sm font-semibold text-accent hover:bg-accent-soft">
        {more}
      </Link>
    </div>
  );
}

function EmptyCard({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 border-dashed">
      <p className="text-sm text-muted">{text}</p>
      <Link href={href} className="btn-ghost px-3 py-1.5 text-sm">＋ {action}</Link>
    </div>
  );
}

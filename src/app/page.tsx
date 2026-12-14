import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { communityHour, dateParts, getDict, formatDate, type Dict, type Lang } from "@/lib/i18n";
import { getActiveEvents, getEventCounts, getTopics, LISTING_FIELDS, signPhotos, tradeName, type CommunityEvent, type Listing } from "@/lib/data";
import { ListingCard, priceLabel } from "./market/listing-card";
import { NewsTicker, type TickerItem } from "@/components/news-ticker";
import { eventBadges, whenLabel } from "./events/event-card";
import { CalendarDays, HandHeart, MapPin, MessageCircle, Plus } from "lucide-react";
import { SectionGlyph, type SectionIcon } from "@/components/icons";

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
  const [{ data: noticeRows }, { data: flagRows }] = await Promise.all([
    supabase
      .from("community_notices")
      .select("id, body")
      .or(`ends_on.is.null,ends_on.gte.${new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date())}`)
      .order("created_at", { ascending: false }).limit(1).returns<{ id: string; body: string }[]>(),
    isLeader ? supabase.from("contact_flags").select("contact_id").returns<{ contact_id: string }[]>() : Promise.resolve({ data: [] as { contact_id: string }[] }),
  ]);
  const notice = noticeRows?.[0];
  const flaggedNumbers = new Set((flagRows ?? []).map((f) => f.contact_id)).size;
  const waiting = (recentQuestions ?? []).filter((q) => (q.answers[0]?.count ?? 0) === 0).length;
  const questions = questionData ?? [];
  const listings = listingData ?? [];
  const upcoming = active.events.filter((e) => e.status === "visible");
  const campaigns = active.campaigns.filter((e) => e.status === "visible");
  const happening = [...upcoming.slice(0, 6), ...campaigns.slice(0, 3)];
  const [listingPhotos, eventPhotos, eventCounts] = await Promise.all([
    signPhotos(supabase, listings.flatMap((l) => l.photo_paths.slice(0, 1)), "listing-photos"),
    signPhotos(supabase, happening.flatMap((e) => (e.photo_path ? [e.photo_path] : [])), "event-photos"),
    getEventCounts(supabase, happening.filter((e) => e.kind === "event").map((e) => e.id)),
  ]);

  const actions: { href: string; icon: SectionIcon; label: string }[] = [
    { href: "/events/new", icon: "events", label: t.home.short.event },
    { href: "/ask/new", icon: "ask", label: t.home.short.ask },
    { href: "/market/new", icon: "market", label: t.home.short.sell },
    { href: "/workers", icon: "workers", label: t.home.short.find },
    { href: "/contacts", icon: "contacts", label: t.contacts.short },
  ];
  const pulse = [
    { n: members.count ?? 0, label: t.home.pulse.members, href: "/neighbors" },
    { n: upcoming.length, label: t.home.pulse.events, href: "/events" },
    { n: listings.length, label: t.home.pulse.listings, href: "/market" },
    { n: weekQuestions.count ?? 0, label: t.home.pulse.questions, href: "/ask" },
  ];
  const hour = communityHour();
  const greet = hour < 12 ? t.home.greet.morning : hour < 17 ? t.home.greet.afternoon : t.home.greet.evening;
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
          {t.communities.providerRequests(openProviderRequests)} →
        </Link>
      )}
      {/* Community heading and its numbers */}
      <section className="space-y-4">
        <div>
          <p className="text-sm text-muted">{greet}, {firstName}</p>
          <h1 className="mt-0.5 text-2xl font-bold leading-tight sm:text-3xl" dir="auto">{details?.name ?? community.name}</h1>
          {details?.city && <p className="text-sm text-muted" dir="auto">{details.city}</p>}
          {details?.description && (
            <p className="mt-2 line-clamp-2 max-w-xl whitespace-pre-line text-sm text-foreground/80" dir="auto">{details.description}</p>
          )}
        </div>
        <ul className="grid grid-cols-4 divide-x divide-border overflow-hidden rounded-xl border border-border bg-surface rtl:divide-x-reverse">
          {pulse.map((p) => (
            <li key={p.label}>
              <Link href={p.href} className="flex h-full flex-col px-2 py-3 text-center transition hover:bg-background sm:px-4 sm:text-start">
                <span className="text-xl font-bold tabular-nums leading-tight sm:text-2xl">{num(p.n)}</span>
                <span className="text-[11px] leading-tight text-muted sm:text-xs">{p.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        {pending > 0 && (
          <Link href="/admin" className="flex items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent-soft px-4 py-2.5 text-sm font-semibold text-accent">
            {t.home.waiting(pending)}
            <span aria-hidden className="rtl:rotate-180">→</span>
          </Link>
        )}
      </section>

      <NewsTicker items={ticker} label={t.home.ticker} />

      {notice && (
        <Link href="/contacts" className="card flex items-start gap-2 border-amber-300 bg-amber-50 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <span className="min-w-0">
            <span className="font-bold">{t.contacts.notices}: </span>
            <span className="line-clamp-2 whitespace-pre-line" dir="auto">{notice.body}</span>
          </span>
        </Link>
      )}
      {flaggedNumbers > 0 && (
        <Link href="/contacts" className="card flex items-center gap-2 border-danger/40 text-sm font-semibold text-danger">
          {t.contacts.flagsTotal(flaggedNumbers)} →
        </Link>
      )}

      {/* Shortcuts */}
      <nav aria-label={t.home.actions} className="grid grid-cols-5 gap-2">
        {actions.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-border bg-surface px-1 py-3 text-center transition hover:border-accent"
          >
            <SectionGlyph name={a.icon} className="h-5 w-5 text-accent" />
            <span className="text-xs font-medium leading-tight sm:text-sm">{a.label}</span>
          </Link>
        ))}
      </nav>

      {/* Events and campaigns */}
      <section className="space-y-3">
        <SectionHeader title={`${t.home.happening}`} href="/events" more={t.home.seeAll} />
        {happening.length === 0 ? (
          <div className="card relative overflow-hidden border-dashed">
            <p className="relative max-w-md text-sm text-muted">{t.home.noEvents}</p>
            <div className="relative mt-3 flex flex-wrap gap-2">
              <Link href="/events/new" className="btn px-3 py-1.5 text-sm"><Plus aria-hidden className="h-4 w-4" /> {t.home.postEvent}</Link>
              <Link href="/events/new?kind=campaign" className="btn-ghost px-3 py-1.5 text-sm">{t.home.startCampaign}</Link>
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
      </section>

      {/* Marketplace */}
      <section className="space-y-3">
        <SectionHeader title={`${t.home.latestListings}`} href="/market" more={t.home.seeAll} />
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
      </section>

      {/* Questions, with topics to start from */}
      <section className="space-y-3">
        <SectionHeader title={`${t.home.asking}`} href="/ask" more={t.home.seeAll} />
        {topics.length > 0 && (
          <ul aria-label={t.home.topics} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {topics.map((tp) => (
              <li key={tp.id} className="shrink-0">
                <Link
                  href={`/ask?topic=${tp.slug}`}
                  className="inline-flex items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-sm transition hover:border-accent hover:text-accent"
                >
                  {tradeName(tp, lang)}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {waiting > 0 && (
          <Link href="/ask?filter=open" className="card flex items-center justify-between gap-3 border-accent/40 bg-accent-soft text-sm font-semibold transition hover:opacity-90">
            <span>{t.ask.waiting(waiting)}</span>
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
                  <Link href={`/ask/${q.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-background">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold" dir="auto">{q.title}</span>
                      <span className="block text-xs text-muted">
                        {q.author?.full_name.split(" ")[0]} · {formatDate(q.last_activity_at, lang, true)}
                      </span>
                    </span>
                    <span className={`flex shrink-0 items-center gap-1 text-xs tabular-nums ${count ? "font-semibold text-accent" : "text-muted"}`}>
                      <MessageCircle aria-hidden className="h-3.5 w-3.5" /> {count}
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
      text: t.home.tickerEvent(e.title, [whenLabel(e, t, lang), going ? t.events.goingCount(going) : ""].filter(Boolean).join(" · ")),
      href: `/events/${e.id}`,
    })),
    p.listings.map((l) => ({ text: t.home.tickerSale(l.title, priceLabel(l.price_egp, t, lang)), href: `/market/${l.id}` })),
    p.questions.map((q) => ({
      text: t.home.tickerAsks(q.author?.full_name.split(" ")[0] ?? "", q.title),
      href: `/ask/${q.id}`,
    })),
    p.campaigns.map((e) => ({ text: t.home.tickerCampaign(e.title), href: `/events/${e.id}` })),
  ];
  const items: TickerItem[] = p.newMembers > 0 ? [{ text: t.home.tickerNeighbors(p.newMembers), href: "/neighbors" }] : [];
  // Take one from each lane in turn so the strip doesn't show three listings in a row.
  for (let i = 0; lanes.some((l) => i < l.length); i++) {
    for (const lane of lanes) if (lane[i]) items.push(lane[i]);
  }
  if (items.length < 2) items.unshift({ text: t.home.tickerWelcome(p.communityName) });
  return items;
}

/** A card for the events row: cover photo (or a plain panel), date, title, when and where. */
function EventTile({ event, photo, going, t, lang }: { event: CommunityEvent; photo?: string; going?: number; t: Dict; lang: Lang }) {
  const badges = eventBadges(event, going, t, lang);
  const parts = event.kind === "event" && event.starts_at ? dateParts(event.starts_at, lang) : null;
  const Fallback = event.kind === "campaign" ? HandHeart : CalendarDays;
  return (
    <Link href={`/events/${event.id}`} className="card group flex h-full flex-col overflow-hidden p-0 transition hover:border-accent">
      <div className="relative h-28 border-b border-border bg-background">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-full w-full object-cover" />
        ) : (
          <span aria-hidden className="absolute inset-0 flex items-center justify-center text-muted/60">
            <Fallback className="h-10 w-10" strokeWidth={1.4} />
          </span>
        )}
        {parts ? (
          <span className="absolute start-2 top-2 flex min-w-11 flex-col items-center rounded-md bg-surface px-2 py-1 text-center text-foreground">
            <span className="text-[10px] font-semibold uppercase text-accent">{parts.weekday}</span>
            <span className="text-lg font-bold leading-none">{parts.day}</span>
            <span className="text-[10px] font-medium text-muted">{parts.month}</span>
          </span>
        ) : (
          <span className="absolute start-2 top-2 rounded-md bg-surface px-2 py-1 text-xs font-semibold text-foreground">
            {t.home.campaignTag}
          </span>
        )}
      </div>
      <div className="flex-1 space-y-0.5 p-3">
        <p className="line-clamp-2 font-semibold leading-snug" dir="auto">{event.title}</p>
        <p className="truncate text-xs text-muted">{whenLabel(event, t, lang)}</p>
        {event.location && (
          <p className="flex items-center gap-1 truncate text-xs text-muted" dir="auto">
            <MapPin aria-hidden className="h-3 w-3 shrink-0" /> {event.location}
          </p>
        )}
        {badges.length > 0 && <p className="pt-1 text-xs font-medium text-accent">{badges.join(" · ")}</p>}
      </div>
    </Link>
  );
}

function SectionHeader({ title, href, more }: { title: string; href: string; more: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      <Link href={href} className="shrink-0 text-sm font-medium text-accent hover:underline">
        {more}
      </Link>
    </div>
  );
}

function EmptyCard({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 border-dashed">
      <p className="text-sm text-muted">{text}</p>
      <Link href={href} className="btn-ghost px-3 py-1.5 text-sm"><Plus aria-hidden className="h-4 w-4" /> {action}</Link>
    </div>
  );
}

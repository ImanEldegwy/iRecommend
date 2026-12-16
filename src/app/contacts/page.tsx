import { FEATURES } from "@/lib/features";
import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { formatDate, getDict } from "@/lib/i18n";
import { displayPhone, isMobile, whatsappLink } from "@/lib/validation";
import { ContactForm, type ContactFormLabels } from "./contact-form";
import { clearFlags, flagContact, removeContact, removeNotice } from "./actions";
import { NATIONAL, SECTION_ICONS, SECTION_WORDS, sectionsFor, type Section } from "./sections";
import { ContactSearch } from "./contact-search";
import { NoticeForm } from "./notice-form";
import { SaveOffline } from "./save-offline";

type Contact = {
  id: string;
  section: Section;
  name: string;
  note: string | null;
  phone: string | null;
  email: string | null;
  hours: string | null;
  pinned: boolean;
  sort: number;
  updated_at: string;
};

type Notice = { id: string; body: string; ends_on: string | null; created_at: string };

/** Today in Cairo as yyyy-mm-dd, to tell ended notices apart. */
function cairoToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
}

/** Shown as typed for hotlines (122, 19xxx); Egyptian numbers in the usual spaced form. */
function showPhone(phone: string) {
  return phone.startsWith("+20") ? displayPhone(phone) : phone;
}

/** The community's official numbers: management, security, maintenance, school office ... Leaders keep them up to date. */
export default async function ContactsPage() {
  const [{ supabase, community, isLeader, userId }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const tc = t.contacts;
  const [{ data }, { data: noticeData }, { data: flagData }] = await Promise.all([
    supabase
      .from("community_contacts")
      .select("id, section, name, note, phone, email, hours, pinned, sort, updated_at")
      .order("sort")
      .order("name")
      .returns<Contact[]>(),
    supabase.from("community_notices").select("id, body, ends_on, created_at").order("created_at", { ascending: false }).limit(20).returns<Notice[]>(),
    // Leaders see every flag in the community; members only their own.
    supabase.from("contact_flags").select("contact_id, user_id").returns<{ contact_id: string; user_id: string }[]>(),
  ]);
  const contacts = data ?? [];
  const notices = noticeData ?? [];
  const today = cairoToday();
  const flagCount = new Map<string, number>();
  const myFlags = new Set<string>();
  for (const f of flagData ?? []) {
    flagCount.set(f.contact_id, (flagCount.get(f.contact_id) ?? 0) + 1);
    if (f.user_id === userId) myFlags.add(f.contact_id);
  }
  const flaggedTotal = isLeader ? contacts.filter((c) => flagCount.has(c.id)).length : 0;
  const order = sectionsFor(community.kind);
  // A section used once but no longer offered for this kind still shows, at the end.
  const used = [...new Set(contacts.map((c) => c.section))];
  const sections = [...order, ...used.filter((s) => !order.includes(s))];
  // With the emergency box hidden, pinned and emergency numbers show in their own sections like any other.
  const inTop = (c: Contact) => FEATURES.emergencyBox && (c.pinned || c.section === "emergency");
  const top = contacts.filter(inTop);
  const bySection = new Map<Section, Contact[]>();
  for (const c of contacts) {
    if (inTop(c)) continue;
    bySection.set(c.section, [...(bySection.get(c.section) ?? []), c]);
  }
  const sectionOptions = order.map((s) => ({ value: s, label: `${SECTION_ICONS[s]} ${tc.sections[s]}` }));
  const labels: ContactFormLabels = {
    fSection: tc.fSection, fName: tc.fName, fNamePlaceholder: tc.fNamePlaceholder, fPhone: tc.fPhone, fPhoneHint: tc.fPhoneHint, fEmail: tc.fEmail,
    fNote: tc.fNote, fNotePlaceholder: tc.fNotePlaceholder, fHours: tc.fHours, fHoursPlaceholder: tc.fHoursPlaceholder,
    fPinned: tc.fPinned, save: tc.save,
  };
  const btn = "flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-sm font-bold transition";

  const card = (c: Contact) => (
    <li key={c.id} className="py-3 first:pt-0 last:pb-0" data-search={`${c.name} ${c.note ?? ""} ${c.hours ?? ""} ${c.phone ?? ""} ${c.email ?? ""} ${tc.sections[c.section]} ${SECTION_WORDS[c.section]}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold" dir="auto">{c.name}</p>
          {c.phone && <p className="text-sm text-muted" dir="ltr">{showPhone(c.phone)}</p>}
          {c.email && <p className="break-all text-sm text-muted" dir="ltr">{c.email}</p>}
          {c.note && <p className="mt-0.5 text-sm" dir="auto">{c.note}</p>}
          {c.hours && <p className="mt-0.5 text-xs text-muted" dir="auto">🕘 {tc.hours}: {c.hours}</p>}
          <p className="mt-0.5 text-xs text-muted">{tc.updated(formatDate(c.updated_at, lang, true))}</p>
          {isLeader && flagCount.has(c.id) && (
            <form action={clearFlags} className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-danger">
              <input type="hidden" name="id" value={c.id} />
              ⚠️ {tc.flags(flagCount.get(c.id) ?? 0)}
              <button className="rounded-full border border-border px-2 py-0.5 text-muted hover:bg-background">{tc.flagsOk}</button>
            </form>
          )}
          {!isLeader &&
            (myFlags.has(c.id) ? (
              <p className="mt-1 text-xs text-muted">✓ {tc.flagged}</p>
            ) : (
              <form action={flagContact} className="mt-1">
                <input type="hidden" name="id" value={c.id} />
                <button className="text-xs font-semibold text-muted underline-offset-2 hover:underline">⚠️ {c.phone ? tc.flag : tc.flagEmail}</button>
              </form>
            ))}
        </div>
        <div className="flex shrink-0 gap-2">
          {c.phone && <a href={`tel:${c.phone}`} className={`${btn} border-accent bg-accent text-white hover:opacity-90 dark:text-black`}>📞 {tc.call}</a>}
          {c.email && (
            <a href={`mailto:${c.email}`} className={`${btn} ${c.phone ? "border-border hover:bg-background" : "border-accent bg-accent text-white hover:opacity-90 dark:text-black"}`}>✉️ {tc.email}</a>
          )}
          {c.phone && isMobile(c.phone) && (
            <a href={whatsappLink(c.phone)} target="_blank" rel="noopener noreferrer" className={`${btn} border-border hover:bg-background`}>💬 {tc.whatsapp}</a>
          )}
        </div>
      </div>
      {isLeader && (
        <div className="mt-2 flex flex-wrap gap-3 text-sm">
          <details className="w-full">
            <summary className="cursor-pointer font-semibold text-accent">✏️ {tc.edit}</summary>
            <ContactForm sections={sectionOptions} labels={labels} initial={c} />
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold text-danger">🗑️ {tc.remove}</summary>
              <form action={removeContact} className="mt-2 flex items-center gap-2">
                <input type="hidden" name="id" value={c.id} />
                <span>{tc.removeConfirm}</span>
                <button className="rounded-lg bg-danger px-3 py-1 font-bold text-white">{tc.remove}</button>
              </form>
            </details>
          </details>
        </div>
      )}
    </li>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/community" className="text-sm font-semibold text-accent hover:underline">› {tc.back}</Link>
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] p-5 text-white shadow-lg">
        <h1 className="text-2xl font-extrabold">📞 {tc.title}</h1>
      </section>
      <SaveOffline />

      {isLeader && flaggedTotal > 0 && <p className="card border-danger/40 text-sm font-semibold text-danger">⚠️ {tc.flagsTotal(flaggedTotal)}</p>}

      {FEATURES.notices && (notices.length > 0 || isLeader) && (
        <section className="card border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40" aria-labelledby="notices">
          <h2 id="notices" className="text-lg font-extrabold">📢 {tc.notices}</h2>
          {notices.length > 0 && (
            <ul className="mt-2 space-y-2">
              {notices.map((n) => {
                const ended = n.ends_on != null && n.ends_on < today;
                return (
                  <li key={n.id} className={`rounded-xl bg-surface p-3 ${ended ? "opacity-60" : ""}`}>
                    <p className="whitespace-pre-line text-sm" dir="auto">{n.body}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{formatDate(n.created_at, lang, true)}</span>
                      {n.ends_on && <span>· {ended ? tc.noticeEnded : tc.noticeUntil(formatDate(n.ends_on, lang, true))}</span>}
                      {isLeader && (
                        <form action={removeNotice} className="ms-auto">
                          <input type="hidden" name="id" value={n.id} />
                          <button className="font-semibold text-danger hover:underline">🗑️ {tc.remove}</button>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {isLeader && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-bold text-accent">＋ {tc.addNotice}</summary>
              <NoticeForm labels={{ noticeBody: tc.noticeBody, noticePlaceholder: tc.noticePlaceholder, noticeEnds: tc.noticeEnds, noticePost: tc.noticePost }} />
            </details>
          )}
        </section>
      )}

      {contacts.length > 0 && <ContactSearch label={tc.search} placeholder={tc.searchPlaceholder} noMatch={tc.noMatch} />}

      {/* Emergency first: the community's own emergency and pinned numbers, then the national ones. */}
      {FEATURES.emergencyBox && <section className="card border-danger/40 bg-danger/5" aria-labelledby="emergency" data-block>
        <h2 id="emergency" className="text-lg font-extrabold text-danger">🚨 {tc.emergency}</h2>
        {top.length > 0 && <ul className="mt-3 divide-y divide-border">{top.map(card)}</ul>}
        <h3 className="mt-4 text-sm font-bold text-muted">{tc.national}</h3>
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {NATIONAL.map((n) => (
            <li key={n.key} data-search={`${tc.nationalList[n.key]} ${n.phone} ${SECTION_WORDS.emergency}`}>
              <a href={`tel:${n.phone}`} className="flex h-full flex-col items-center gap-0.5 rounded-2xl bg-surface px-1 py-2 text-center shadow-sm hover:shadow">
                <span aria-hidden className="text-xl">{n.icon}</span>
                <span className="text-lg font-extrabold text-danger">{n.phone}</span>
                <span className="text-[11px] leading-tight text-muted">{tc.nationalList[n.key]}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>}

      {isLeader && (
        <section className="card border-dashed">
          <details>
            <summary className="cursor-pointer font-bold text-accent">＋ {tc.add}</summary>
            <p className="hint mt-1">{tc.leaderHint}</p>
            <ContactForm sections={sectionOptions} labels={labels} initial={{ section: order[1] ?? "other", name: "", phone: null, email: null, note: null, hours: null, pinned: false }} />
          </details>
        </section>
      )}

      {contacts.length === 0 && !isLeader && <p className="card text-sm text-muted">{tc.empty}</p>}

      {sections
        .filter((s) => !FEATURES.emergencyBox || s !== "emergency")
        .map((s) => {
          const list = bySection.get(s) ?? [];
          // Empty sections stay hidden for everyone; leaders add numbers from the one "Add a number" box above.
          if (list.length === 0) return null;
          return (
            <section key={s} className="card" data-block>
              <h2 className="mb-3 text-lg font-extrabold">{SECTION_ICONS[s]} {tc.sections[s]}</h2>
              <ul className="divide-y divide-border">{list.map(card)}</ul>
            </section>
          );
        })}
    </div>
  );
}

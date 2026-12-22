import Link from "next/link";
import { notFound } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { FEATURES } from "@/lib/features";
import { formatNumber, getDict } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { removeTeamMember } from "../../actions";
import { TicketList, type TicketRow } from "./ticket-list";
import { TeamAdd } from "./team-add";
import { InviteBox } from "./invite-box";

type Guest = {
  user_id: string; full_name: string; phone: string | null; building: string | null; member_type: string | null;
  status: "going" | "not_going"; adults: number; children: number; ticket_code: string | null; paid: boolean;
  checked_in_at: string | null; note: string | null;
};
type InviteRow = { user_id: string; full_name: string; building: string | null; member_type: string | null; invited_by_name: string | null; answer: string };
type TeamRow = { user_id: string; full_name: string; building: string | null; member_type: string | null; is_organizer: boolean };

/** The organizer team's page: every booking with its code, payments, check-in at the door, and the team itself. */
export default async function TicketsPage({ params }: PageProps<"/events/[id]/tickets">) {
  const [{ supabase, userId, isLeader, community }, { t, lang }, { id }] = await Promise.all([requireVerified(), getDict(), params]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const e = t.events;
  const [{ data: ev }, { data: guestData, error }, { data: teamData }, { data: inviteData }] = await Promise.all([
    supabase.from("events").select("id, title, author_id, kind, status, requires_ticket, ticket_price_egp").eq("id", id).maybeSingle<{
      id: string; title: string; author_id: string; kind: string; status: string; requires_ticket: boolean; ticket_price_egp: number | null;
    }>(),
    supabase.rpc("event_guests", { p_event_id: id }),
    supabase.rpc("event_team_list", { p_event_id: id }),
    supabase.rpc("event_invites_list", { p_event_id: id }),
  ]);
  const invites = (inviteData ?? []) as InviteRow[];
  if (!ev || error) notFound();
  const isEvent = ev.kind === "event";
  if (isEvent && !FEATURES.eventBooking) notFound();
  const canManage = ev.author_id === userId || isLeader;
  const guests = (guestData ?? []) as Guest[];
  const team = (teamData ?? []) as TeamRow[];
  const going = guests.filter((g) => g.status === "going");
  const notGoing = guests.filter((g) => g.status === "not_going");
  const people = going.reduce((n, g) => n + g.adults + g.children, 0);
  const priced = ev.requires_ticket && (ev.ticket_price_egp ?? 0) > 0;
  const paid = going.filter((g) => g.paid).length;
  const arrived = going.filter((g) => g.checked_in_at).reduce((n, g) => n + g.adults + g.children, 0);

  const rows: TicketRow[] = going.map((g) => ({
    userId: g.user_id,
    name: g.full_name,
    place: placeLabel(t, community.kind, g),
    party: e.guestParty(g.adults, g.children),
    code: g.ticket_code,
    paid: g.paid,
    checkedIn: !!g.checked_in_at,
    phone: g.phone,
    note: g.note,
  }));

  const stat = (label: string, value: string, tone: string) => (
    <div className={`rounded-2xl px-3 py-3 text-center ${tone}`}>
      <p className="text-2xl font-extrabold leading-none">{value}</p>
      <p className="mt-1 text-xs font-bold">{label}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <Link href={`/events/${ev.id}`} className="text-sm font-semibold text-accent">← <span dir="auto">{ev.title}</span></Link>
      <div>
        <h1 className="text-2xl font-extrabold">{isEvent ? e.ticketsTitle : e.helpersTitle}</h1>
        <p className="text-sm text-muted">{isEvent ? e.ticketsSummary(people, going.length) : e.helpersSummary(going.length)}</p>
      </div>

      {isEvent && <div className={`grid gap-2 ${priced ? "grid-cols-3" : "grid-cols-2"}`}>
        {stat(e.statGoing, formatNumber(people, lang), "bg-accent-soft text-accent")}
        {priced && stat(e.statPaid, `${formatNumber(paid, lang)}/${formatNumber(going.length, lang)}`, "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100")}
        {stat(e.statIn, `${formatNumber(arrived, lang)}/${formatNumber(people, lang)}`, "bg-background")}
      </div>}

      {ev.status === "visible" && (
        <InviteBox
          eventId={ev.id}
          t={{
            title: e.inviteTitle, hint: e.inviteHint, placeholder: e.inviteSearch, noMatch: e.inviteNoMatch,
            sendOne: e.inviteSend(1), send: e.inviteSend(1000).replace("1000", "{n}"),
            doneOne: e.inviteDone(1), done: e.inviteDone(1000).replace("1000", "{n}"),
          }}
        />
      )}
      {invites.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer font-bold">📨 {e.invitedList(invites.length)}</summary>
          <ul className="mt-2 divide-y divide-border">
            {invites.map((i) => (
              <li key={i.user_id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{i.full_name}</span>
                  <span className="block truncate text-xs text-muted">
                    {[placeLabel(t, community.kind, i), i.invited_by_name ? e.invitedBy(i.invited_by_name.split(" ")[0]) : ""].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                  i.answer === "going" ? "bg-accent-soft text-accent" : i.answer === "not_going" ? "bg-danger/10 text-danger" : "bg-background text-muted"
                }`}>
                  {i.answer === "going" ? (isEvent ? e.answerGoing : e.answerHelping) : i.answer === "not_going" ? e.answerNot : e.answerNone}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <TicketList
        eventId={ev.id}
        rows={rows}
        priced={priced}
        campaign={!isEvent}
        t={{ search: isEvent ? e.searchTickets : e.teamSearch, noMatch: e.noTicketMatch, noGuests: isEvent ? e.noGuests : e.noHelpers, paid: e.paid, markPaid: e.markPaid, checkIn: e.checkIn, checkedIn: e.checkedIn, ticketCode: e.ticketCode }}
      />

      {notGoing.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer font-bold">{e.notGoingList(notGoing.length)}</summary>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {notGoing.map((g) => <li key={g.user_id}>{g.full_name} · {placeLabel(t, community.kind, g)}</li>)}
          </ul>
        </details>
      )}

      <details className="card space-y-3" open={team.length > 1}>
        <summary className="cursor-pointer text-lg font-extrabold">🤝 {e.teamOptional}</summary>
        <div className="mt-3">
          <p className="text-sm text-muted">{isEvent ? e.teamHint : e.teamHintCampaign}</p>
        </div>
        <ul className="divide-y divide-border">
          {team.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-2.5">
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft font-extrabold text-accent">
                {m.full_name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{m.full_name}</span>
                <span className="block truncate text-xs text-muted">
                  {m.is_organizer ? e.teamOrganizer : placeLabel(t, community.kind, m)}
                </span>
              </span>
              {!m.is_organizer && (canManage || m.user_id === userId) && (
                <form action={removeTeamMember}>
                  <input type="hidden" name="id" value={ev.id} />
                  <input type="hidden" name="user_id" value={m.user_id} />
                  <button className="rounded-full border border-border px-3 py-1 text-xs font-bold text-danger hover:border-danger">
                    {m.user_id === userId ? e.teamLeave : e.teamRemove}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {canManage && team.length < 11 && (
          <TeamAdd eventId={ev.id} t={{ title: e.teamAdd, placeholder: e.teamSearch, noMatch: e.teamNoMatch, add: e.teamAddBtn }} />
        )}
      </details>
    </div>
  );
}

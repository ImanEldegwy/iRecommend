import Link from "next/link";
import { placeLabel } from "@/lib/places";
import { notFound } from "next/navigation";
import { requireVerified } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { EVENT_FIELDS, signPhotos, type CommunityEvent } from "@/lib/data";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { deleteEvent, setEventCancelled, setEventHidden } from "../actions";
import { whenLabel } from "../event-card";

export default async function EventPage({ params }: PageProps<"/events/[id]">) {
  const [{ supabase, userId, isLeader, community }, { t, lang }, { id }] = await Promise.all([requireVerified(), getDict(), params]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: ev } = await supabase.from("events").select(EVENT_FIELDS).eq("id", id).maybeSingle<CommunityEvent>();
  if (!ev) notFound();
  const photos = await signPhotos(supabase, ev.photo_path ? [ev.photo_path] : [], "event-photos");
  const photo = ev.photo_path ? photos.get(ev.photo_path) : undefined;
  const mine = ev.author_id === userId;
  const e = t.events;
  const isEvent = ev.kind === "event";

  return (
    <div className="space-y-4">
      <Link href={isEvent ? "/events" : "/events?tab=campaigns"} className="text-sm font-semibold text-accent">← {e.title}</Link>

      <article className="card overflow-hidden p-0">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="max-h-80 w-full object-cover" />
        ) : (
          <div className={`flex h-28 items-center justify-center text-5xl ${isEvent ? "bg-amber-100 dark:bg-amber-950" : "bg-rose-100 dark:bg-rose-950"}`}>
            {isEvent ? "🎪" : "🤝"}
          </div>
        )}
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-background px-2 py-0.5 text-xs font-bold">{isEvent ? e.badgeEvent : e.badgeCampaign}</span>
            {ev.status !== "visible" && (
              <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">{ev.status === "hidden" ? e.hidden : e.cancelled}</span>
            )}
          </div>
          <h1 className="text-2xl font-extrabold" dir="auto">{ev.title}</h1>
          <p className="font-semibold">🗓️ {whenLabel(ev, t, lang)}</p>
          {ev.location && <p className="font-semibold" dir="auto">📍 {ev.location}</p>}
          {ev.description && <p className="whitespace-pre-line" dir="auto">{ev.description}</p>}
          {ev.how_to_help && (
            <div className="rounded-xl bg-accent-soft/60 p-3">
              <p className="text-sm font-bold">{e.howToHelp.replace(/ \(.*\)$/, "")}</p>
              <p className="whitespace-pre-line" dir="auto">{ev.how_to_help}</p>
            </div>
          )}
          <p className="text-xs text-muted">✓ {e.by(ev.author?.full_name.split(" ")[0] ?? "", placeLabel(t, community.kind, ev.member))}</p>
        </div>
      </article>

      {(ev.contact_phone || ev.link_url) && ev.status === "visible" && (
        <div className="flex flex-wrap gap-2">
          {ev.contact_phone && !mine && (
            <a href={`${whatsappLink(ev.contact_phone)}?text=${encodeURIComponent(ev.title)}`} target="_blank" rel="noopener noreferrer" className="btn flex-1">
              💬 {e.contact} · <span dir="ltr">{displayPhone(ev.contact_phone)}</span>
            </a>
          )}
          {ev.link_url && (
            <a href={ev.link_url} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost flex-1">🔗 {e.openLink}</a>
          )}
        </div>
      )}

      {mine && ev.status !== "hidden" && (
        <section className="card flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold">{e.yours}</p>
          <div className="flex flex-wrap gap-2">
            <form action={setEventCancelled}>
              <input type="hidden" name="id" value={ev.id} />
              <input type="hidden" name="cancelled" value={ev.status === "cancelled" ? "0" : "1"} />
              <button className="btn-ghost">{ev.status === "cancelled" ? e.restore : e.cancel}</button>
            </form>
            <form action={deleteEvent}>
              <input type="hidden" name="id" value={ev.id} />
              <button className="btn-ghost text-danger">{e.delete}</button>
            </form>
          </div>
        </section>
      )}

      {isLeader && (
        <form action={setEventHidden}>
          <input type="hidden" name="id" value={ev.id} />
          <input type="hidden" name="hidden" value={ev.status === "hidden" ? "0" : "1"} />
          <button className="text-xs font-semibold text-danger underline">{ev.status === "hidden" ? e.unhide : e.hide}</button>
        </form>
      )}
    </div>
  );
}

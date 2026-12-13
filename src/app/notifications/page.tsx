import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { MarkRead } from "./mark-read";

type Row = {
  id: string;
  kind: "new_question" | "new_answer" | "event_invite" | "best_answer";
  question_id: string | null;
  event_id: string | null;
  created_at: string;
  read_at: string | null;
  actor: { full_name: string } | null;
  question: { title: string } | null;
  event: { title: string } | null;
};

export default async function NotificationsPage() {
  const [{ supabase }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, question_id, event_id, created_at, read_at, actor:profiles!notifications_actor_id_fkey(full_name), question:questions(title), event:events(title)")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Row[]>();
  const rows = (data ?? []).filter((n) => n.question || n.event);
  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <div className="space-y-4">
      <MarkRead unread={unread} />
      <h1 className="text-2xl font-extrabold">🔔 {t.notifications.title}</h1>
      {rows.length === 0 && <p className="card text-muted">{t.notifications.none}</p>}
      <ul className="space-y-2">
        {rows.map((n) => {
          const name = n.actor?.full_name.split(" ")[0] ?? "";
          return (
            <li key={n.id}>
              <Link href={n.event_id ? `/events/${n.event_id}` : `/ask/${n.question_id}`} className={`card block space-y-1 hover:border-accent ${n.read_at ? "" : "border-accent bg-accent-soft"}`}>
                <p className="text-sm font-semibold">
                  {n.kind === "best_answer" ? `✅ ${t.notifications.bestAnswer(name)}` : n.kind === "event_invite" ? `📨 ${t.notifications.eventInvite(name)}` : n.kind === "new_question" ? `💬 ${t.notifications.newQuestion(name)}` : `↩️ ${t.notifications.newAnswer(name)}`}
                </p>
                <p className="font-bold" dir="auto">{n.event?.title ?? n.question?.title}</p>
                <p className="text-xs text-muted">{formatDate(n.created_at, lang, true)}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

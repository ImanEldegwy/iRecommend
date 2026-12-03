import Link from "next/link";
import { requireVerified } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";

type Row = {
  id: string;
  kind: "new_question" | "new_answer";
  question_id: string;
  created_at: string;
  read_at: string | null;
  actor: { full_name: string } | null;
  question: { title: string } | null;
};

export default async function NotificationsPage() {
  const [{ supabase }, { t, lang }] = await Promise.all([requireVerified(), getDict()]);
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, question_id, created_at, read_at, actor:profiles!notifications_actor_id_fkey(full_name), question:questions(title)")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Row[]>();
  const rows = (data ?? []).filter((n) => n.question);
  // Seeing the list counts as reading it.
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">🔔 {t.notifications.title}</h1>
      {rows.length === 0 && <p className="card text-muted">{t.notifications.none}</p>}
      <ul className="space-y-2">
        {rows.map((n) => {
          const name = n.actor?.full_name.split(" ")[0] ?? "";
          return (
            <li key={n.id}>
              <Link href={`/ask/${n.question_id}`} className={`card block space-y-1 hover:border-accent ${n.read_at ? "" : "border-accent bg-accent-soft"}`}>
                <p className="text-sm font-semibold">
                  {n.kind === "new_question" ? `💬 ${t.notifications.newQuestion(name)}` : `↩️ ${t.notifications.newAnswer(name)}`}
                </p>
                <p className="font-bold" dir="auto">{n.question?.title}</p>
                <p className="text-xs text-muted">{formatDate(n.created_at, lang, true)}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addTeamMember, findTeamCandidates, type TeamCandidate } from "../../actions";
import { FormError } from "@/components/form-error";

type Labels = { title: string; placeholder: string; noMatch: string; add: string };

/** The organizer searches neighbors by name and adds them to the team. */
export function TeamAdd({ eventId, t }: { eventId: string; t: Labels }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<TeamCandidate[] | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      const list = await findTeamCandidates(eventId, query);
      if (live) setFound(list);
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [q, eventId]);

  const add = (userId: string) =>
    start(async () => {
      const res = await addTeamMember(eventId, userId);
      setError(res?.error);
      if (!res?.error) {
        setQ("");
        setFound(null);
        router.refresh();
      }
    });

  return (
    <div className="space-y-2 rounded-2xl bg-background p-3">
      <label className="label" htmlFor="team-q">➕ {t.title}</label>
      <input
        id="team-q" className="field" value={q} placeholder={t.placeholder} autoComplete="off"
        onChange={(ev) => { setQ(ev.target.value); if (ev.target.value.trim().length < 2) setFound(null); }}
      />
      {found && q.trim().length >= 2 && (
        found.length === 0 ? (
          <p className="text-sm text-muted">{t.noMatch}</p>
        ) : (
          <ul className="divide-y divide-border">
            {found.map((c) => (
              <li key={c.user_id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.full_name}</span>
                  {c.building && <span className="block truncate text-xs text-muted">{c.building}</span>}
                </span>
                <button type="button" className="rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-white dark:text-black" disabled={pending} onClick={() => add(c.user_id)}>
                  {t.add}
                </button>
              </li>
            ))}
          </ul>
        )
      )}
      <FormError message={error} />
    </div>
  );
}

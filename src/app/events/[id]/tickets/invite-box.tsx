"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { findInviteCandidates, inviteNeighbors, type TeamCandidate } from "../../actions";
import { FormError } from "@/components/form-error";

type Labels = { title: string; hint: string; placeholder: string; noMatch: string; sendOne: string; send: string; doneOne: string; done: string };

/** Search neighbors by name, pick several, and send them invitations. `send` and `done` hold "{n}". */
export function InviteBox({ eventId, t }: { eventId: string; t: Labels }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<TeamCandidate[] | null>(null);
  const [picked, setPicked] = useState<TeamCandidate[]>([]);
  const [msg, setMsg] = useState<{ error?: string; done?: string }>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      const list = await findInviteCandidates(eventId, query);
      if (live) setFound(list);
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [q, eventId]);

  const toggle = (c: TeamCandidate) =>
    setPicked((p) => (p.some((x) => x.user_id === c.user_id) ? p.filter((x) => x.user_id !== c.user_id) : [...p, c]));

  const send = () =>
    start(async () => {
      const res = await inviteNeighbors(eventId, picked.map((p) => p.user_id));
      if (res.error) return setMsg({ error: res.error });
      setMsg({ done: res.count === 1 ? t.doneOne : t.done.replace("{n}", String(res.count ?? 0)) });
      setPicked([]);
      setQ("");
      setFound(null);
      router.refresh();
    });

  return (
    <section id="invite" className="card space-y-3 border-accent">
      <div>
        <h2 className="text-lg font-extrabold">📨 {t.title}</h2>
        <p className="text-sm text-muted">{t.hint}</p>
      </div>
      <input
        className="field" value={q} placeholder={t.placeholder} autoComplete="off" aria-label={t.placeholder}
        onChange={(ev) => { setQ(ev.target.value); setMsg({}); if (ev.target.value.trim().length < 2) setFound(null); }}
      />
      {found && q.trim().length >= 2 && (
        found.length === 0 ? (
          <p className="text-sm text-muted">{t.noMatch}</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl bg-background px-3">
            {found.map((c) => {
              const on = picked.some((x) => x.user_id === c.user_id);
              return (
                <li key={c.user_id}>
                  <button type="button" onClick={() => toggle(c)} className="flex w-full items-center gap-3 py-2.5 text-start">
                    <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${on ? "border-accent bg-accent text-white dark:text-black" : "border-border"}`}>
                      {on ? "✓" : ""}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.full_name}</span>
                      {c.building && <span className="block truncate text-xs text-muted">{c.building}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )
      )}
      {picked.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {picked.map((p) => (
            <button key={p.user_id} type="button" onClick={() => toggle(p)} className="rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-accent">
              {p.full_name} ✕
            </button>
          ))}
        </div>
      )}
      {picked.length > 0 && (
        <button type="button" className="btn w-full" disabled={pending} onClick={send}>{picked.length === 1 ? t.sendOne : t.send.replace("{n}", String(picked.length))}</button>
      )}
      {msg.done && <p role="status" className="text-sm font-bold text-accent">{msg.done}</p>}
      <FormError message={msg.error} />
    </section>
  );
}

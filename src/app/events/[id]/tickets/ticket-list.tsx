"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { setTicketCheckedIn, setTicketPaid } from "../../actions";
import { whatsappLink } from "@/lib/validation";

export type TicketRow = {
  userId: string; name: string; place: string; party: string; code: string | null;
  paid: boolean; checkedIn: boolean; phone: string | null; note: string | null;
};

type Labels = { search: string; noMatch: string; noGuests: string; paid: string; markPaid: string; checkIn: string; checkedIn: string; ticketCode: string };

/** Bookings with their codes; search by code or name, mark paid and check people in. */
export function TicketList({ eventId, rows, priced, campaign = false, t }: { eventId: string; rows: TicketRow[]; priced: boolean; campaign?: boolean; t: Labels }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((r) => r.name.toLowerCase().includes(needle) || (r.code ?? "").toLowerCase().includes(needle.replace(/\s/g, "")))
    : rows;

  if (rows.length === 0) return <p className="card text-center text-muted">{t.noGuests}</p>;

  return (
    <section className="space-y-3">
      <input
        type="search" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder={`${t.search}`}
        className="field" autoComplete="off" autoCapitalize="characters" aria-label={t.search}
      />
      {shown.length === 0 && <p className="card text-center text-muted">{t.noMatch}</p>}
      <ul className="space-y-2">
        {shown.map((r) => (
          <li key={r.userId} className={`card space-y-3 p-3 ${r.checkedIn ? "border-accent bg-accent-soft/40" : ""}`}>
            <div className="flex items-center gap-3">
              {r.code && (
                <span className="flex shrink-0 flex-col items-center rounded-xl border-2 border-dashed border-accent px-2.5 py-1">
                  <span className="text-[10px] font-bold text-muted">{t.ticketCode}</span>
                  <span className="font-mono text-lg font-bold tracking-widest" dir="ltr">{r.code}</span>
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{r.name}</span>
                <span className="block text-xs text-muted">{(campaign ? [r.place] : [r.place, r.party]).filter(Boolean).join(" · ")}</span>
                {r.note && <span className="mt-1 block rounded-lg bg-background px-2 py-1 text-sm" dir="auto">“{r.note}”</span>}
              </span>
              {r.phone && (
                <a
                  href={whatsappLink(r.phone)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-base text-white"
                ><MessageCircle aria-hidden className="h-4 w-4" /></a>
              )}
            </div>
            {!campaign && <div className={`grid gap-2 ${priced ? "grid-cols-2" : "grid-cols-1"}`}>
              {priced && (
                <form action={setTicketPaid}>
                  <input type="hidden" name="id" value={eventId} />
                  <input type="hidden" name="user_id" value={r.userId} />
                  <input type="hidden" name="paid" value={r.paid ? "0" : "1"} />
                  <button className={`w-full rounded-full px-3 py-2 text-sm font-bold ${r.paid ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "border border-border bg-surface"}`}>
                    {r.paid ? t.paid : `${t.markPaid}`}
                  </button>
                </form>
              )}
              <form action={setTicketCheckedIn}>
                <input type="hidden" name="id" value={eventId} />
                <input type="hidden" name="user_id" value={r.userId} />
                <input type="hidden" name="in" value={r.checkedIn ? "0" : "1"} />
                <button className={`w-full rounded-full px-3 py-2 text-sm font-bold ${r.checkedIn ? "bg-accent text-white dark:text-black" : "border border-accent bg-surface text-accent"}`}>
                  {r.checkedIn ? t.checkedIn : `${t.checkIn}`}
                </button>
              </form>
            </div>}
          </li>
        ))}
      </ul>
    </section>
  );
}

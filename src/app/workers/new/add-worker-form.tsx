"use client";

import { ShareChoice, type ShareProps } from "@/components/share-choice";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { guessTrades } from "@/lib/trade-hints";
import { LEVEL_CATEGORIES, type Category } from "@/lib/data";
import { LevelChips, type LevelLabels } from "@/components/level-chips";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import type { Dict } from "@/lib/i18n";
import { addWorker, findSimilar, lookupPhone, type PhoneLookup, type Similar } from "./actions";
import { displayPhone } from "@/lib/validation";
import { RatingFields, StoryFields, type Labels } from "../[id]/review/review-form";

type TradeGroup = { key: Category; label: string; trades: { id: number; slug: string; label: string }[] };

export function AddWorkerForm({ t, groups, review, share, levels }: {
  t: Dict["addWorker"];
  levels: LevelLabels;
  groups: TradeGroup[];
  review: { userId: string; thisMonth: string; maxPhotos: number; t: Labels };
  share?: ShareProps;
}) {
  const [state, action, pending] = useActionState(addWorker, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const lastLookup = useRef("");
  const [lookup, setLookup] = useState<PhoneLookup>({ here: null, elsewhere: null });
  const { here, elsewhere } = lookup;
  const [step, setStep] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [similar, setSimilar] = useState<Similar[]>([]);
  const [checking, setChecking] = useState(false);
  const similarFor = useRef("");
  // Categories the member chose by hand are never overwritten by a guess from the name.
  const pickedByHand = useRef(false);
  const [guessed, setGuessed] = useState(false);
  const [canPickContact, setCanPickContact] = useState(false);
  useEffect(() => {
    // Contact Picker API: Chrome on Android. Elsewhere the button stays hidden.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanPickContact("contacts" in navigator && "ContactsManager" in window);
  }, []);

  function setTrades(ids: number[]) {
    const boxes = formRef.current?.querySelectorAll<HTMLInputElement>('input[name="trades"]') ?? [];
    for (const b of boxes) b.checked = ids.includes(Number(b.value));
    setPicked(ids);
    const first = groups.findIndex((g) => g.trades.some((x) => ids.includes(x.id)));
    if (first >= 0) setGroup(first);
  }

  function guessFromName(name: string) {
    if (pickedByHand.current) return;
    const slugs = guessTrades(name);
    const ids = allTrades.filter((x) => slugs.includes(x.slug)).map((x) => x.id).slice(0, 3);
    setTrades(ids);
    setGuessed(ids.length > 0);
  }

  async function pickContact() {
    type Contact = { name?: string[]; tel?: string[] };
    const nav = navigator as Navigator & { contacts: { select: (p: string[], o: object) => Promise<Contact[]> } };
    try {
      const [c] = await nav.contacts.select(["name", "tel"], { multiple: false });
      const form = formRef.current;
      if (!c || !form) return;
      const phone = form.elements.namedItem("phone") as HTMLInputElement;
      const name = form.elements.namedItem("name") as HTMLInputElement;
      if (c.tel?.[0]) phone.value = c.tel[0];
      if (c.name?.[0]) {
        name.value = c.name[0];
        guessFromName(name.value);
      }
      if (phone.value) await checkElsewhere(phone.value);
    } catch {
      // The member closed the picker.
    }
  }
  const stepNames = t.steps.split("|");
  const allTrades = groups.flatMap((g) => g.trades);
  const q = query.trim().toLowerCase();
  const visible = (id: number, gi: number) =>
    q ? allTrades.find((x) => x.id === id)!.label.toLowerCase().includes(q) : gi === group;
  const showLevels = groups.some((g) => LEVEL_CATEGORIES.includes(g.key) && g.trades.some((x) => picked.includes(x.id)));
  const anyMatch = !q || allTrades.some((x) => x.label.toLowerCase().includes(q));

  function syncPicked() {
    const boxes = formRef.current?.querySelectorAll<HTMLInputElement>('input[name="trades"]') ?? [];
    setPicked(Array.from(boxes).filter((b) => b.checked).map((b) => Number(b.value)));
    setHint(null);
    pickedByHand.current = true;
    setGuessed(false);
  }

  /** Checks one step's fields; shows the first problem and returns false. */
  function checkStep(n: number): boolean {
    const form = formRef.current!;
    const box = form.querySelector<HTMLElement>(`[data-step="${n}"]`)!;
    setHint(null);
    if (n === 0 && here) return false;
    if (n === 0 && !box.querySelector('input[name="trades"]:checked')) {
      for (const f of box.querySelectorAll<HTMLInputElement>("input.field")) if (!f.checkValidity()) return f.reportValidity();
      setHint(t.pickTrade);
      return false;
    }
    if (n === 1 && !box.querySelector('input[name="rating_overall"]:checked')) {
      setHint(t.rateOverall);
      return false;
    }
    for (const f of box.querySelectorAll<HTMLInputElement>("input, textarea, select")) {
      if (!f.checkValidity()) {
        f.reportValidity();
        return false;
      }
    }
    return true;
  }

  function go(n: number) {
    setHint(null);
    setStep(n);
    formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  // Before the review part: is this maybe someone already recommended here under another number?
  async function leaveFirstStep(form: HTMLFormElement) {
    const name = (form.elements.namedItem("name") as HTMLInputElement).value;
    const phone = (form.elements.namedItem("phone") as HTMLInputElement).value;
    const key = `${name.trim()}|${phone.replace(/\D/g, "")}`;
    if (key !== similarFor.current) {
      setChecking(true);
      const found = await findSimilar(name, phone).catch(() => []);
      setChecking(false);
      similarFor.current = key;
      setSimilar(found);
      if (found.length > 0) return;
    }
    const confirm = form.elements.namedItem("confirm_new") as HTMLInputElement | null;
    if (confirm && !confirm.checked) {
      confirm.reportValidity();
      return;
    }
    go(1);
  }

  const submit = keepFormOnSubmit(action);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    if (step < 2) {
      e.preventDefault();
      if (!checkStep(step)) return;
      if (step === 0) void leaveFirstStep(e.currentTarget);
      else go(step + 1);
      return;
    }
    for (const n of [0, 1, 2]) {
      if (!checkStep(n)) {
        e.preventDefault();
        if (n !== step) go(n);
        return;
      }
    }
    if (!e.currentTarget.checkValidity()) {
      e.preventDefault();
      e.currentTarget.reportValidity();
      return;
    }
    submit(e);
  }

  // The number may already be recommended in other communities: offer the name and categories they use,
  // filling only what the member hasn't typed or chosen yet.
  async function checkElsewhere(phone: string) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 8 || digits === lastLookup.current) return;
    lastLookup.current = digits;
    const result = await lookupPhone(phone);
    setLookup(result);
    const found = result.here ? null : result.elsewhere;
    const form = formRef.current;
    if (!found || !form) return;
    const name = form.elements.namedItem("name") as HTMLInputElement | null;
    if (name && !name.value.trim()) name.value = found.name;
    // What other communities chose beats a guess from the name, but never the member's own choice.
    if (!pickedByHand.current && found.tradeIds.length > 0) {
      setTrades(found.tradeIds);
      setGuessed(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="card scroll-mt-20 space-y-4">
      <div>
        <p className="hint">{t.stepOf.replace("{n}", String(step + 1)).replace("{total}", "3")}</p>
        <ol className="mt-1.5 grid grid-cols-3 gap-1.5">
          {stepNames.map((name, i) => (
            <li key={name}>
              <button
                type="button"
                disabled={i > step}
                onClick={() => go(i)}
                aria-current={i === step ? "step" : undefined}
                className="w-full text-start disabled:cursor-default"
              >
                <span className={`block h-1.5 rounded-full ${i <= step ? "bg-accent" : "bg-border"}`} />
                <span className={`mt-1 block text-xs font-bold ${i === step ? "" : "text-muted"}`}>{name}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div data-step="0" hidden={step !== 0} className="space-y-4">
        {canPickContact && (
          <button type="button" className="btn-ghost w-full" onClick={pickContact}>{t.fromContacts}</button>
        )}
        <div>
          <label className="label" htmlFor="phone">{t.phone}</label>
          <input
            className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" autoComplete="off"
            onBlur={(e) => checkElsewhere(e.currentTarget.value)}
            onInput={(e) => { if (e.currentTarget.value.replace(/\D/g, "").length >= 11) checkElsewhere(e.currentTarget.value); }}
          />
        </div>
        {here && (
          <div role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950">
            <p className="font-bold">{t.duplicate}</p>
            <Link href={`/workers/${here.id}/review`} className="btn w-full">✍️ {t.reviewExisting}: {here.name}</Link>
          </div>
        )}
        {!here && elsewhere && (
          <p role="status" className="rounded-xl border border-accent bg-accent-soft p-3 text-sm font-semibold">
            🤝 {elsewhere.message}
          </p>
        )}
        <div>
          <label className="label" htmlFor="name">{t.name}</label>
          <input className="field" id="name" name="name" required minLength={2} dir="auto" onInput={(e) => guessFromName(e.currentTarget.value)} />
        </div>
        <fieldset onChange={syncPicked} className="min-w-0">
          <legend className="label">{t.trades}</legend>
          {picked.length > 0 && (
            <p className="mb-2 text-sm">
              <span className="font-bold">{t.chosen}: </span>
              {picked.map((id) => allTrades.find((x) => x.id === id)?.label).join(" · ")}
            </p>
          )}
          {guessed && <p className="mb-2 text-sm font-semibold text-accent">✨ {t.guessed}</p>}
          <input
            className="field mb-2" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchTrades} aria-label={t.searchTrades} dir="auto"
          />
          {!q && (
            <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {groups.map((g, gi) => {
                const count = g.trades.filter((x) => picked.includes(x.id)).length;
                return (
                  <button
                    key={g.label} type="button" onClick={() => setGroup(gi)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${gi === group ? "bg-foreground text-background" : "bg-background text-foreground"}`}
                  >
                    {g.label}{count > 0 ? ` · ${count}` : ""}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {groups.map((g, gi) => g.trades.map((tr) => (
              <label key={tr.id} className={`cursor-pointer ${visible(tr.id, gi) ? "" : "hidden"}`}>
                <input type="checkbox" name="trades" value={tr.id} className="peer sr-only" />
                <span className="inline-block rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                  {tr.label}
                </span>
              </label>
            )))}
          </div>
          {!anyMatch && <p className="hint mt-2">{t.noMatch}</p>}
        </fieldset>
        {/* Teachers and courses: which grades and school systems. Kept in the form even when hidden. */}
        <div hidden={!showLevels}>
          <LevelChips t={levels} />
        </div>
        {similar.length > 0 && (
          <div role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950">
            <p className="font-bold">{t.similarTitle}</p>
            <ul className="space-y-1.5">
              {similar.map((w) => (
                <li key={w.id}>
                  <Link href={`/workers/${w.id}/review`} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 font-semibold">
                    <span dir="auto">✍️ {w.name}</span>
                    <span className="text-xs text-muted" dir="ltr">{displayPhone(w.phone)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-sm">{t.similarHint}</p>
            <label className="flex items-start gap-2 text-sm font-semibold">
              <input type="checkbox" name="confirm_new" value="1" required className="mt-1 size-4 shrink-0 accent-accent" />
              <span>{t.notTheSame}</span>
            </label>
          </div>
        )}
      </div>

      <div data-step="1" hidden={step !== 1} className="space-y-5">
        <div>
          <h2 className="text-lg font-extrabold">{t.experienceTitle}</h2>
          <p className="hint mt-1">{t.experienceHint}</p>
        </div>
        <RatingFields t={review.t} />
      </div>

      <div data-step="2" hidden={step !== 2} className="space-y-5">
        <StoryFields category={groups.find((g) => g.trades.some((x) => x.id === picked[0]))?.key} userId={review.userId} thisMonth={review.thisMonth} maxPhotos={review.maxPhotos} t={review.t} counter={t.chars} />
        <ShareChoice share={share} />
      </div>

      {hint && <p role="alert" className="text-sm font-semibold text-danger">{hint}</p>}
      <FormError message={state?.error} />
      {state?.similar && state.similar.length > 0 && similar.length === 0 && (
        <div role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950">
          <p className="font-bold">{t.similarTitle}</p>
          <ul className="space-y-1.5">
            {state.similar.map((w) => (
              <li key={w.id}>
                <Link href={`/workers/${w.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 font-semibold">
                  <span dir="auto">{w.name}</span>
                  <span className="text-xs text-muted" dir="ltr">{displayPhone(w.phone)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-sm">{t.similarHint}</p>
          <label className="flex items-start gap-2 text-sm font-semibold">
            <input type="checkbox" name="confirm_new" value="1" required className="mt-1 size-4 shrink-0 accent-accent" />
            <span>{t.notTheSame}</span>
          </label>
        </div>
      )}
      {state?.existingId && (
        <Link href={`/workers/${state.existingId}`} className="btn-ghost w-full">
          {t.openExisting}: {state.existingName}
        </Link>
      )}
      <div className="flex gap-2">
        {step > 0 && <button type="button" className="btn-ghost" onClick={() => go(step - 1)}>{t.back}</button>}
        <button className="btn flex-1" disabled={pending || checking || (step === 0 && !!here)}>{step < 2 ? t.next : t.submit}</button>
      </div>
    </form>
  );
}

"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { keepFormOnSubmit } from "@/lib/use-keep-form";
import { FormError } from "@/components/form-error";
import { COMMUNITY_KINDS, MEMBER_TYPES, type CommunityKind, type MemberType } from "@/lib/places";
import { saveMembership } from "./actions";

type KindLabels = { name: string; icon: string; hint: string; yourPlace: string; building: string; unit: string; proofHint: string };

export type MemberFormLabels = {
  aboutYou: string;
  fullName: string;
  phone: string;
  phoneHint: string;
  name: string;
  namePlaceholder: string;
  city: string;
  description: string;
  submit: string;
  kindTitle: string;
  kinds: Record<CommunityKind, KindLabels>;
  youAre: string;
  memberTypes: Record<MemberType, string>;
  childName: string;
  childHint: string;
  gradePlaceholder: string;
  subject: string;
  department: string;
  proof: string;
  agree: string;
  and: string;
  policy: string;
  terms: string;
  guardian: string;
};

/**
 * Join a community (mode "join", its kind is fixed) or ask for a new one (mode "create", the person picks the kind).
 * The questions follow the kind: building and unit for a compound, street and number for a neighborhood,
 * and for a school: parent (child, grade, class), teacher (grade or subject) or staff (department).
 */
export function MemberForm({
  mode,
  code,
  kind: fixedKind,
  needsProfile,
  t,
}: {
  mode: "join" | "create";
  code?: string;
  kind?: CommunityKind;
  needsProfile: boolean;
  t: MemberFormLabels;
}) {
  const [state, action, pending] = useActionState(saveMembership, undefined);
  const [kind, setKind] = useState<CommunityKind>(fixedKind ?? "compound");
  const [memberType, setMemberType] = useState<MemberType>(MEMBER_TYPES[fixedKind ?? "compound"][0]);
  const k = t.kinds[kind];

  function pickKind(next: CommunityKind) {
    setKind(next);
    setMemberType(MEMBER_TYPES[next][0]);
  }

  const school = kind === "school";
  const firstLabel = !school ? k.building : memberType === "teacher" ? t.subject : memberType === "staff" ? t.department : k.building;
  const showUnit = !school || memberType === "parent";

  return (
    <form onSubmit={keepFormOnSubmit(action)} className="card space-y-4">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="kind" value={kind} />
      {code && <input type="hidden" name="code" value={code} />}

      {mode === "create" && (
        <>
          <fieldset>
            <legend className="label">{t.kindTitle}</legend>
            <div className="grid gap-2">
              {COMMUNITY_KINDS.map((option) => (
                <label
                  key={option}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3 has-[:checked]:border-accent has-[:checked]:bg-accent-soft/40 has-[:checked]:ring-2 has-[:checked]:ring-accent/30"
                >
                  <input type="radio" name="kind_choice" value={option} checked={kind === option} onChange={() => pickKind(option)} className="sr-only" />
                  <span aria-hidden className="text-3xl">{t.kinds[option].icon}</span>
                  <span>
                    <span className="block font-bold">{t.kinds[option].name}</span>
                    <span className="block text-xs text-muted">{t.kinds[option].hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="label" htmlFor="name">{t.name}</label>
            <input className="field" id="name" name="name" required minLength={2} maxLength={80} placeholder={t.namePlaceholder} />
          </div>
          <div>
            <label className="label" htmlFor="city">{t.city}</label>
            <input className="field" id="city" name="city" maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="description">{t.description}</label>
            <textarea className="field" id="description" name="description" rows={3} maxLength={1000} />
          </div>
        </>
      )}

      {needsProfile && (
        <fieldset className="space-y-4">
          <legend className="font-bold">{t.aboutYou}</legend>
          <div>
            <label className="label" htmlFor="full_name">{t.fullName}</label>
            <input className="field" id="full_name" name="full_name" required autoComplete="name" />
          </div>
          <div>
            <label className="label" htmlFor="phone">{t.phone}</label>
            <input className="field" id="phone" name="phone" required inputMode="tel" dir="ltr" autoComplete="tel" />
            <p className="hint">{t.phoneHint}</p>
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-4">
        <legend className="font-bold">{k.yourPlace}</legend>
        <div>
          <p className="label">{t.youAre}</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.youAre}>
            {MEMBER_TYPES[kind].map((type) => (
              <label
                key={type}
                className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-sm font-semibold has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-white dark:has-[:checked]:text-black"
              >
                <input type="radio" name="member_type" value={type} checked={memberType === type} onChange={() => setMemberType(type)} className="sr-only" />
                {t.memberTypes[type]}
              </label>
            ))}
          </div>
        </div>

        {school && memberType === "parent" && (
          <div>
            <label className="label" htmlFor="child_name">{t.childName}</label>
            <input className="field" id="child_name" name="child_name" required maxLength={80} />
            <p className="hint">{t.childHint}</p>
          </div>
        )}

        <div className={showUnit ? "grid grid-cols-2 gap-3" : ""}>
          <div>
            <label className="label" htmlFor="building">{firstLabel}</label>
            <input
              className="field"
              id="building"
              name="building"
              required
              maxLength={40}
              placeholder={school && memberType === "parent" ? t.gradePlaceholder : undefined}
            />
          </div>
          {showUnit && (
            <div>
              <label className="label" htmlFor="unit_number">{k.unit}</label>
              <input className="field" id="unit_number" name="unit_number" required={!school} maxLength={20} />
            </div>
          )}
        </div>

        {mode === "join" && (
          <div>
            <label className="label" htmlFor="proof">{t.proof}</label>
            <input className="field" id="proof" name="proof" type="file" accept="image/*,application/pdf" />
            <p className="hint">{k.proofHint}</p>
          </div>
        )}
      </fieldset>

      {school && memberType === "parent" && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="guardian_consent" value="yes" required className="mt-1 size-4 shrink-0 accent-accent" />
          <span>{t.guardian}</span>
        </label>
      )}

      {needsProfile && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="consent" value="yes" required className="mt-1 size-4 shrink-0 accent-accent" />
          <span>
            {t.agree}{" "}
            <Link href="/privacy" target="_blank" className="font-semibold text-accent underline">{t.policy}</Link>{" "}
            {t.and}{" "}
            <Link href="/terms" target="_blank" className="font-semibold text-accent underline">{t.terms}</Link>
          </span>
        </label>
      )}

      <FormError message={state?.error} />
      <button className="btn w-full" disabled={pending}>{t.submit}</button>
    </form>
  );
}

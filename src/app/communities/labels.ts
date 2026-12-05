import type { Dict } from "@/lib/i18n";
import type { MemberFormLabels } from "./member-form";

/** Plain-string labels for the client form (dictionary entries that are functions can't be passed). */
export function memberFormLabels(t: Dict, submit: string): MemberFormLabels {
  return {
    aboutYou: t.communities.aboutYou,
    fullName: t.onboarding.fullName,
    phone: t.onboarding.phone,
    phoneHint: t.onboarding.phoneHint,
    yourHome: t.communities.yourHome,
    building: t.onboarding.building,
    unit: t.onboarding.unit,
    proof: t.onboarding.proof,
    proofHint: t.onboarding.proofHint,
    name: t.communities.name,
    namePlaceholder: t.communities.namePlaceholder,
    city: t.communities.city,
    description: t.communities.description,
    submit,
  };
}

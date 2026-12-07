import type { Dict } from "@/lib/i18n";
import type { MemberFormLabels } from "./member-form";

/** Plain-string labels for the client form (dictionary entries that are functions can't be passed). */
export function memberFormLabels(t: Dict, submit: string): MemberFormLabels {
  return {
    aboutYou: t.communities.aboutYou,
    fullName: t.onboarding.fullName,
    phone: t.onboarding.phone,
    phoneHint: t.onboarding.phoneHint,
    name: t.communities.name,
    namePlaceholder: t.communities.namePlaceholder,
    city: t.communities.city,
    description: t.communities.description,
    submit,
    kindTitle: t.kinds.title,
    kinds: { compound: t.kinds.compound, neighborhood: t.kinds.neighborhood, school: t.kinds.school },
    youAre: t.kinds.youAre,
    memberTypes: t.kinds.memberTypes,
    childName: t.kinds.childName,
    childHint: t.kinds.childHint,
    gradePlaceholder: t.kinds.gradePlaceholder,
    subject: t.kinds.subject,
    department: t.kinds.department,
    proof: t.kinds.proof,
    agree: t.privacy.agree,
    and: t.privacy.and,
    policy: t.privacy.policy,
    terms: t.privacy.terms,
    guardian: t.privacy.guardian,
    beta: t.privacy.beta,
    betaAgree: t.privacy.betaAgree,
  };
}

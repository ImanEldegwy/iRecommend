import type { Lang } from "@/lib/i18n";

/**
 * Ready-made questions shown when Ask is empty, so the first question is one tap away.
 * Keyed by topic slug; "default" is used for "All topics" and for topics without their own list.
 */
const STARTERS: Record<string, Record<Lang, string[]>> = {
  default: {
    en: ["Can anyone recommend a good plumber?", "Who is a good pediatrician near the compound?", "Any good home-cooked food nearby?"],
    ar: ["حد يعرف سباك شاطر؟", "مين دكتور أطفال كويس قريب من الكمبوند؟", "حد يعرف حد بيعمل أكل بيتي حلو؟"],
  },
  school_default: {
    en: ["Can anyone recommend a good math tutor?", "Is there a carpool to school from our area?", "When do the mid-year exams start?"],
    ar: ["حد يعرف مدرس رياضيات كويس؟", "فيه حد بيعمل كاربول للمدرسة من منطقتنا؟", "امتحانات نص السنة هتبدأ إمتى؟"],
  },
  home: { en: ["Can anyone recommend a good plumber?", "Who fixes air conditioners well?", "Any honest electrician?"], ar: ["حد يعرف سباك شاطر؟", "مين بيصلح تكييفات كويس؟", "حد يعرف كهربائي أمين؟"] },
  health: { en: ["Who is a good pediatrician near the compound?", "Any recommended dentist?", "Which pharmacy delivers at night?"], ar: ["مين دكتور أطفال كويس قريب؟", "حد يرشح دكتور أسنان؟", "أنهي صيدلية بتوصّل بالليل؟"] },
  schools: { en: ["Which nursery do you recommend?", "Can anyone recommend an English tutor?"], ar: ["حد يرشح حضانة كويسة؟", "حد يعرف مدرس إنجليزي كويس؟"] },
  shopping: { en: ["Which supermarket delivers fastest?", "Where can I find a good butcher?"], ar: ["أنهي سوبر ماركت بيوصّل أسرع؟", "فين ألاقي جزار كويس؟"] },
  food: { en: ["Any good home-cooked food nearby?", "Who makes birthday cakes?"], ar: ["حد يعرف حد بيعمل أكل بيتي حلو؟", "مين بيعمل تورت أعياد ميلاد؟"] },
  cars: { en: ["Can anyone recommend an honest mechanic?", "Who washes cars inside the compound?"], ar: ["حد يعرف ميكانيكي أمين؟", "مين بيغسل عربيات جوه الكمبوند؟"] },
  services: { en: ["Can anyone recommend a housekeeper?", "Who does pest control?"], ar: ["حد يرشح عاملة نظافة؟", "مين بيعمل مكافحة حشرات؟"] },
  pets: { en: ["Can anyone recommend a good vet?", "Who can look after my cat while I travel?"], ar: ["حد يعرف دكتور بيطري كويس؟", "مين ممكن ياخد باله من قطتي وأنا مسافر؟"] },
  sports: { en: ["Is anyone up for a padel match this weekend?", "Can anyone recommend a swimming coach for kids?"], ar: ["حد عايز يلعب بادل آخر الأسبوع؟", "حد يعرف مدرب سباحة للأطفال؟"] },
  ladies: { en: ["Can anyone recommend a good hairdresser?", "Any ladies' fitness classes nearby?"], ar: ["حد يرشح كوافيرة كويسة؟", "فيه كلاسات رياضة للستات قريب؟"] },
  school_tutors: { en: ["Can anyone recommend a good math tutor?", "Any Arabic teacher for grade 4?"], ar: ["حد يعرف مدرس رياضيات كويس؟", "فيه مدرس عربي لرابعة ابتدائي؟"] },
  school_transport: { en: ["Is there a carpool to school from our area?", "How do I subscribe to the school bus?"], ar: ["فيه كاربول للمدرسة من منطقتنا؟", "إزاي أشترك في باص المدرسة؟"] },
  school_exams: { en: ["When do the mid-year exams start?", "Where can we find past exam papers?"], ar: ["امتحانات نص السنة هتبدأ إمتى؟", "نلاقي امتحانات السنين اللي فاتت فين؟"] },
};

/** The topic of each question in the mixed lists, so the form opens with it picked. */
const MIXED_TOPICS: Record<string, string[]> = {
  default: ["home", "health", "food"],
  school_default: ["school_tutors", "school_transport", "school_exams"],
};

export function getStarters(topicSlug: string | undefined, kind: string, lang: Lang): { text: string; topic: string | undefined }[] {
  if (topicSlug && STARTERS[topicSlug]) return STARTERS[topicSlug][lang].map((text) => ({ text, topic: topicSlug }));
  const key = kind === "school" ? "school_default" : "default";
  return STARTERS[key][lang].map((text, i) => ({ text, topic: topicSlug ?? MIXED_TOPICS[key][i] }));
}

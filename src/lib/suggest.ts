import type { SupabaseClient } from "@supabase/supabase-js";
import { latinDigits } from "@/lib/validation";
import { getTrades, MIN_REVIEWERS_FOR_STARS, type Trade, type WorkerStats } from "@/lib/data";

/**
 * Automatic suggestions for Ask: no AI, just words.
 *
 * A question is matched to Trusted services by keywords (Egyptian Arabic and English), by the service the asker
 * picked and by its topic. The best-rated providers of those services in the open community are suggested, next to
 * earlier questions with answers that share the most words with it.
 */

/** Words that point to a service, by trade slug. Arabic words are written normalized (ا not أ, ه not ة, ي not ى). */
const KEYWORDS: Record<string, string[]> = {
  plumbing: ["سباك", "سباكه", "حنفي", "تسريب", "تسرب", "مواسير", "ماسوره", "صرف", "بلاعه", "سخان", "خلاط", "شطاف", "مرحاض", "تواليت", "plumb", "leak", "pipe", "tap", "faucet", "drain", "heater", "toilet"],
  electrical: ["كهربا", "كهربائي", "فيشه", "سلك", "اسلاك", "لمبه", "نجف", "قاطع", "تابلوه", "electric", "wiring", "socket", "breaker", "lamp", "light"],
  carpentry: ["نجار", "نجاره", "خشب", "باب", "ابواب", "دولاب", "مطبخ خشب", "شباك خشب", "carpent", "wood", "door", "wardrobe", "cupboard"],
  painting: ["نقاش", "نقاشه", "دهان", "دهانات", "بويه", "ورق حائط", "paint", "wallpaper"],
  tiling: ["سيراميك", "بورسلين", "رخام", "بلاط", "جرانيت", "tile", "tiling", "marble", "granite", "porcelain"],
  gypsum: ["جبس", "بورد", "اسقف", "gypsum", "ceiling", "drywall"],
  ac: ["تكييف", "تكيف", "مكيف", "فريون", "ac", "aircon", "air conditioner", "conditioning"],
  aluminum: ["الوميتال", "الومنيوم", "زجاج", "شبابيك", "سلك ناموس", "aluminum", "aluminium", "glass", "window", "mosquito"],
  plastering: ["محاره", "مبيض", "plaster"],
  ironwork: ["حداد", "حداده", "حديد", "شيش", "سور", "iron", "welding", "railing"],
  kitchens: ["مطبخ", "مطابخ", "kitchen"],
  landscaping: ["جنينه", "حديقه", "زرع", "نجيل", "جنايني", "garden", "landscap", "grass", "lawn", "plants"],
  doctor: ["دكتور", "دكتوره", "طبيب", "كشف", "عياده", "doctor", "gp", "clinic", "physician"],
  pediatrician: ["اطفال", "طفل", "رضيع", "بيبي", "تطعيم", "pediatric", "paediatric", "baby", "vaccin"],
  dentist: ["اسنان", "سنان", "ضرس", "تقويم", "dentist", "dental", "teeth", "tooth", "braces"],
  specialist: ["استشاري", "specialist"],
  med_internal: ["باطنه", "باطني", "معده", "قولون", "هضم", "internal medicine", "stomach", "gastro"],
  med_ortho: ["عظام", "مفاصل", "ركبه", "ضهر", "كسور", "ortho", "knee", "back pain", "fracture"],
  med_derma: ["جلديه", "بشره", "حب شباب", "اكزيما", "بهاق", "derma", "skin", "acne", "eczema"],
  med_eyes: ["عيون", "نظر", "رمد", "eye", "ophthalm", "vision"],
  med_ent: ["انف واذن", "اذن", "لوز", "جيوب انفيه", "ent", "tonsil", "sinus"],
  med_chest: ["صدر", "حساسيه", "ربو", "كحه", "chest", "allergy", "asthma", "cough"],
  med_cardio: ["قلب", "ضغط الدم", "cardio", "heart", "blood pressure"],
  med_endo: ["غدد", "سكري", "غده درقيه", "endocrin", "diabet", "thyroid"],
  med_gyn: ["نسا", "نساء", "توليد", "حامل", "gyn", "obstet", "pregnan"],
  med_neuro: ["اعصاب", "مخ", "صداع", "neuro", "migraine"],
  med_uro: ["مسالك", "كلي", "uro", "kidney"],
  med_surgery: ["جراحه", "جراح", "عمليه", "surgeon", "surgery"],
  med_gastro: ["جهاز هضمي", "مناظير", "منظار", "معده", "gastro", "endoscopy"],
  med_hand: ["جراحه اليد", "جراحه يد", "hand surgeon", "hand surgery"],
  ambulance: ["اسعاف", "ambulance"],
  fish: ["سمك", "اسماك", "جمبري", "fish", "seafood"],
  recycling: ["روبابيكيا", "تدوير", "بيكيا", "recycl"],
  toys: ["لعب", "العاب اطفال", "toys"],
  driving_instructor: ["تعليم سواقه", "مدرب سواقه", "مدربه سواقه", "driving"],
  physio: ["علاج طبيعي", "طبيعي", "مساج", "physio", "physiotherap", "massage", "rehab"],
  nursing: ["تمريض", "ممرض", "ممرضه", "حقن", "محاليل", "nurse", "nursing", "injection"],
  pharmacy: ["صيدليه", "صيدلي", "دوا", "دواء", "ادويه", "pharmac", "medicine", "drugstore"],
  vet: ["بيطري", "قطه", "قطط", "كلب", "كلاب", "حيوان", "vet", "cat", "dog", "pet"],
  tutor: ["مدرس", "مدرسه خصوصي", "درس", "دروس", "خصوصي", "رياضيات", "ماث", "فيزيا", "كيميا", "tutor", "teacher", "lesson", "math", "physics", "chemistry", "homework"],
  languages: ["انجليزي", "فرنساوي", "الماني", "لغه", "لغات", "english", "french", "german", "language", "ielts", "toefl"],
  quran: ["قران", "تحفيظ", "تجويد", "شيخ", "quran", "koran", "tajweed"],
  music_art: ["فنون", "arts"],
  art_drawing: ["رسم", "اشغال", "drawing", "crafts", "art"],
  art_music: ["بيانو", "جيتار", "مزيكا", "موسيقي", "كمان", "piano", "guitar", "music", "violin"],
  art_ballet: ["باليه", "رقص", "ballet", "dance"],
  art_theatre: ["تمثيل", "مسرح", "drama", "theatre", "acting"],
  sports_coach: ["مدرب", "تمرين", "رياضه", "coach", "trainer", "sport"],
  sport_swimming: ["سباحه", "swim"],
  sport_football: ["كوره", "football", "soccer"],
  sport_racket: ["تنس", "اسكواش", "بادل", "tennis", "squash", "padel"],
  sport_martial: ["كاراتيه", "تايكوندو", "كونغ فو", "جودو", "karate", "taekwondo", "judo"],
  sport_gymnastics: ["جمباز", "gymnastic"],
  sport_ball: ["باسكت", "فولي", "basketball", "volleyball"],
  sport_horse: ["خيل", "فروسيه", "horse", "riding"],
  nursery: ["حضانه", "nursery", "daycare", "kindergarten", "kg"],
  supermarket: ["سوبر ماركت", "ماركت", "بقاله", "supermarket", "grocery", "market"],
  bakery: ["مخبز", "عيش", "حلويات", "تورته", "كيك", "bakery", "bread", "cake", "sweets", "dessert"],
  butcher: ["جزار", "لحمه", "فراخ", "دواجن", "butcher", "meat", "chicken", "poultry"],
  home_food: ["اكل بيتي", "بيتي", "طبيخ", "home food", "homemade", "home cooked", "catering"],
  laundry: ["مغسله", "مكوجي", "كي", "غسيل هدوم", "دراي", "laundry", "ironing", "dry clean"],
  driver: ["سواق", "سائق", "توصيله", "مشوار", "اوبر", "driver", "chauffeur", "ride", "carpool"],
  delivery: ["توصيل", "دليفري", "delivery", "courier"],
  mechanic: ["ميكانيكي", "عربيه", "عربيتي", "سياره", "توكيل", "كهربائي عربيات", "mechanic", "car", "garage", "service center"],
  car_wash: ["غسيل عربيات", "غسيل سيارات", "تلميع", "car wash", "detailing"],
  nanny: ["مربيه", "جليسه", "بيبي سيتر", "nanny", "babysit", "sitter"],
  housekeeper: ["عامله نظافه", "نظافه", "تنظيف", "شغاله", "خدامه", "housekeep", "cleaner", "cleaning", "maid"],
  cook: ["طباخ", "طباخه", "شيف", "cook", "chef"],
  pest_control: ["حشرات", "صراصير", "نمل", "فيران", "ابادة", "رش", "pest", "cockroach", "ants", "mice", "termite"],
  movers: ["نقل عفش", "عفش", "نقل", "ونش", "movers", "moving", "relocat"],
};

/** Services that fit each Ask topic when the words alone don't say. */
const TOPIC_TRADES: Record<string, string[]> = {
  health: ["doctor", "pediatrician", "dentist", "med_internal", "pharmacy"],
  schools: ["tutor", "nursery", "languages"],
  shopping: ["supermarket", "bakery", "butcher"],
  food: ["home_food", "bakery", "cook"],
  cars: ["mechanic", "car_wash", "driver"],
  services: ["housekeeper", "laundry", "pest_control", "movers"],
  pets: ["vet"],
  sports: ["sport_football", "sport_swimming", "sport_racket", "sports_coach"],
  school_tutors: ["tutor", "languages", "quran"],
  school_transport: ["driver"],
  school_activities: ["sport_swimming", "art_drawing", "art_music", "sports_coach"],
  school_health: ["pediatrician", "doctor"],
};

/** Common words that say nothing about what is asked. */
const STOPWORDS = new Set([
  "حد", "يعرف", "تعرف", "تعرفوا", "يعرفوا", "عايز", "عايزه", "محتاج", "محتاجه", "كويس", "كويسه", "شاطر", "شاطره", "ممكن", "فيه", "في", "من", "علي", "عن", "الي",
  "مين", "ايه", "اي", "حاجه", "ده", "دي", "انا", "احنا", "هنا", "عند", "عندنا", "او", "و", "يا", "جماعه", "لو", "سمحتم", "بليز", "رشحولي", "ترشيح", "ترشحولي",
  "حلو", "حلوه", "قريب", "قريبه", "الكمبوند", "كمبوند", "المدرسه", "ولا", "مع", "بس", "كل", "اللي", "هل",
  "a", "an", "the", "any", "anyone", "someone", "good", "best", "recommend", "recommendation", "please", "need", "know", "for", "in", "of", "to", "and",
  "or", "is", "are", "who", "can", "does", "do", "i", "we", "my", "our", "near", "here", "compound", "school", "nice", "great", "with", "on", "at",
]);

/** Arabic and English text in one comparable form: no diacritics, one alef, ه for ة, ي for ى, Latin digits, lowercase. */
export function normalizeText(s: string) {
  return latinDigits(s)
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Words of a text, with the Arabic article and its common prefixes taken off. */
export function words(s: string) {
  return normalizeText(s)
    .split(" ")
    .map((w) => (w.length > 4 ? w.replace(/^(وال|بال|فال|كال|لل|ال)/, "") : w))
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

function hits(text: string, tokens: string[], keyword: string) {
  if (keyword.includes(" ")) return ` ${text} `.includes(` ${keyword}`);
  // Short keywords must match a whole word ("ac", "cats"); longer ones may be the start of one ("plumb" → "plumber").
  return tokens.some((tk) => (keyword.length <= 3 ? tk === keyword || tk === `${keyword}s` : tk.startsWith(keyword)));
}

/** The keyword lists, normalized the same way as the text they are compared with. */
const NORMALIZED = Object.entries(KEYWORDS).map(([slug, list]) => [slug, list.map(normalizeText)] as const);

/** The services a question is about, best match first. */
export function matchTrades(text: string, topicSlug?: string | null) {
  const norm = normalizeText(text);
  const tokens = words(text);
  const scores = new Map<string, number>();
  for (const [slug, keywords] of NORMALIZED) {
    const n = keywords.filter((k) => hits(norm, tokens, k)).length;
    if (n) scores.set(slug, n * 2);
  }
  for (const slug of (topicSlug && TOPIC_TRADES[topicSlug]) || []) scores.set(slug, (scores.get(slug) ?? 0) + 1);
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([slug]) => slug);
}

export type SuggestedProvider = {
  worker_id: string;
  trade_id: number;
  name: string;
  trade: string;
  icon: string;
  rating: number | null;
  reviewers: number;
  reviews: number;
};
export type SimilarQuestion = { id: string; title: string; answers: number; solved: boolean };
export type Suggestions = { providers: SuggestedProvider[]; questions: SimilarQuestion[] };

type QuestionRow = { id: string; title: string; body: string | null; trade_id: number | null; best_answer_id: string | null; answers: { count: number }[] };

/**
 * Suggestions for a question in the open community (row-level security keeps everything to it): up to three
 * providers of the matching services, rated ones first, and up to three answered questions that share its words.
 */
export async function getSuggestions(
  supabase: SupabaseClient,
  input: { title: string; body?: string | null; tradeId?: number | null; topicSlug?: string | null; excludeId?: string; lang: "ar" | "en"; trades?: Trade[] },
): Promise<Suggestions> {
  const text = `${input.title} ${input.body ?? ""}`.slice(0, 2000);
  const trades = input.trades ?? (await getTrades(supabase));
  const bySlug = new Map(trades.map((tr) => [tr.slug, tr]));
  const byId = new Map(trades.map((tr) => [tr.id, tr]));
  const picked = input.tradeId ? byId.get(input.tradeId) : undefined;
  const slugs = [...new Set([...(picked ? [picked.slug] : []), ...matchTrades(text, input.topicSlug)])].slice(0, 4);
  const tradeIds = slugs.map((s) => bySlug.get(s)?.id).filter((id): id is number => id !== undefined);
  const myWords = new Set(words(text));

  const [{ data: stats }, { data: qs }] = await Promise.all([
    tradeIds.length
      ? supabase.from("worker_trade_stats").select("*").in("trade_id", tradeIds).limit(100)
      : Promise.resolve({ data: [] as WorkerStats[] }),
    myWords.size || picked
      ? supabase
          .from("questions")
          .select("id, title, body, trade_id, best_answer_id, answers!answers_question_id_fkey(count)")
          .eq("status", "visible")
          .eq("answers.status", "visible")
          .order("last_activity_at", { ascending: false })
          .limit(300)
          .returns<QuestionRow[]>()
      : Promise.resolve({ data: [] as QuestionRow[] }),
  ]);

  const rank = (w: WorkerStats) => {
    const rated = w.reviewer_count >= MIN_REVIEWERS_FOR_STARS && w.overall != null;
    // Services matched first count more; rated providers come before new ones.
    const tradeBonus = (tradeIds.length - tradeIds.indexOf(w.trade_id)) * 10;
    return tradeBonus + (rated ? 100 + Number(w.overall) * 10 : 0) + Math.min(w.review_count, 9);
  };
  const seen = new Set<string>();
  const providers = ((stats ?? []) as WorkerStats[])
    .filter((w) => w.review_count > 0)
    .sort((a, b) => rank(b) - rank(a))
    .filter((w) => (seen.has(w.worker_id) ? false : (seen.add(w.worker_id), true)))
    .slice(0, 3)
    .map((w) => {
      const tr = byId.get(w.trade_id);
      const rated = w.reviewer_count >= MIN_REVIEWERS_FOR_STARS && w.overall != null;
      return {
        worker_id: w.worker_id,
        trade_id: w.trade_id,
        name: w.worker_name,
        trade: tr ? (input.lang === "ar" ? tr.name_ar : tr.name_en) : "",
        icon: tr?.icon ?? "🧰",
        rating: rated ? Number(w.overall) : null,
        reviewers: w.reviewer_count,
        reviews: w.review_count,
      };
    });

  const questions = (qs ?? [])
    .filter((q) => q.id !== input.excludeId && (q.answers[0]?.count ?? 0) > 0)
    .map((q) => {
      const theirs = new Set(words(`${q.title} ${q.body ?? ""}`));
      let shared = 0;
      for (const w of myWords) if (theirs.has(w)) shared++;
      const sameTrade = picked && q.trade_id === picked.id ? 1 : 0;
      return { q, score: shared + sameTrade };
    })
    .filter((x) => x.score >= 2 || (x.score >= 1 && myWords.size <= 2))
    .sort((a, b) => b.score - a.score || (b.q.best_answer_id ? 1 : 0) - (a.q.best_answer_id ? 1 : 0))
    .slice(0, 3)
    .map(({ q }) => ({ id: q.id, title: q.title, answers: q.answers[0]?.count ?? 0, solved: !!q.best_answer_id }));

  return { providers, questions };
}

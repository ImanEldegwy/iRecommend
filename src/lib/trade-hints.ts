/**
 * Words people use in a recommendation's name ("محمد السباك", "Dr. Hany dentist") that point to a category.
 * Used only to pre-select categories while adding; the member can always change them.
 */
const HINTS: Record<string, string[]> = {
  plumbing: ["سباك", "سباكه", "plumb"],
  electrical: ["كهربا", "كهربائي", "electric"],
  carpentry: ["نجار", "carpent", "wood"],
  painting: ["نقاش", "دهان", "paint"],
  tiling: ["سيراميك", "رخام", "بلاط", "tile", "tiling", "marble", "ceramic"],
  gypsum: ["جبس", "gypsum", "drywall"],
  ac: ["تكييف", "تكيف", "تبريد", "اير كونديشن", "air con", "ac ", "hvac"],
  exhaust_fans: ["شفاط", "شفاطات", "داكت", "exhaust", "duct", "ventilation"],
  aluminum: ["الوميتال", "زجاج", "شبابيك", "alumin", "glass", "window"],
  plastering: ["محاره", "محارة", "plaster"],
  ironwork: ["حداد", "ironwork", "welder", "welding"],
  kitchens: ["مطابخ", "مطبخ", "kitchen"],
  landscaping: ["جناين", "جنايني", "حدائق", "زراعه", "landscap", "garden"],
  doctor: ["طبيب عام", "family doctor", "gp "],
  pediatrician: ["دكتور اطفال", "طبيب اطفال", "دكتوره اطفال", "pediatric", "paediatric"],
  dentist: ["اسنان", "dentist", "dental"],
  specialist: ["specialist", "استشاري"],
  med_internal: ["باطنه", "باطني", "جهاز هضمي", "internal medicine", "internist", "gastro"],
  med_ortho: ["عظام", "مفاصل", "ortho"],
  med_derma: ["جلديه", "جلدية", "بشره", "derma", "skin"],
  med_eyes: ["عيون", "رمد", "eye", "ophthalm"],
  med_ent: ["انف", "اذن", "حنجره", "ent "],
  med_chest: ["صدر", "حساسيه", "ربو", "chest", "allerg", "asthma"],
  med_cardio: ["قلب", "cardio", "heart"],
  med_endo: ["غدد", "endocrin", "diabet"],
  med_gyn: ["نسا", "توليد", "gyn", "obstet"],
  med_neuro: ["اعصاب", "neuro"],
  med_uro: ["مسالك", "uro"],
  med_surgery: ["جراحه", "جراح", "surgeon", "surgery"],
  physio: ["علاج طبيعي", "physio"],
  nursing: ["تمريض", "ممرض", "nurse ", "nursing"],
  pharmacy: ["صيدليه", "صيدلية", "pharmac"],
  vet: ["بيطري", "vet "],
  tutor: ["مدرس", "مدرسه خصوصي", "استاذ", "مستر", "ميس", "tutor", "teacher"],
  languages: ["لغات", "كورس لغه", "language"],
  teach_math: ["رياضيات", "ماث", "جبر", "هندسه", "math", "algebra"],
  teach_arabic: ["لغه عربيه", "مدرس عربي", "مستر عربي", "ميس عربي", "arabic"],
  teach_english: ["انجليزي", "انجلش", "english"],
  teach_french: ["فرنساوي", "فرنسي", "french"],
  teach_german: ["الماني", "german"],
  teach_science: ["علوم", "ساينس", "science"],
  teach_physics: ["فيزياء", "فيزيا", "physics"],
  teach_chemistry: ["كيمياء", "كيميا", "chemistry"],
  teach_biology: ["احياء", "بيولوجي", "biology"],
  teach_social: ["دراسات", "تاريخ", "جغرافيا", "social studies", "history", "geography"],
  teach_ict: ["كمبيوتر", "ict", "computer"],
  teach_business: ["محاسبه", "بيزنس", "اقتصاد", "accounting", "business", "economics"],
  teach_testprep: ["sat ", "est ", "ielts", "toefl"],
  quran: ["قران", "تحفيظ", "quran"],
  music_art: ["فنون", "arts "],
  sports_coach: ["كابتن", "مدرب رياضه", "coach"],
  art_drawing: ["رسم", "اشغال", "فن ", "drawing", "painting class", "crafts", "art "],
  art_music: ["موسيقى", "مزيكا", "بيانو", "جيتار", "كمان", "اورج", "music", "piano", "guitar", "violin"],
  art_ballet: ["باليه", "رقص", "ballet", "dance"],
  art_theatre: ["تمثيل", "مسرح", "drama", "theatre", "theater", "acting"],
  sport_swimming: ["سباحه", "swim"],
  sport_football: ["كوره قدم", "كره قدم", "كوره", "football", "soccer"],
  sport_racket: ["تنس", "اسكواش", "بادل", "tennis", "squash", "padel"],
  sport_martial: ["كاراتيه", "كاراتي", "كارتيه", "تايكوندو", "كونغ فو", "جودو", "karate", "taekwondo", "kung fu", "judo"],
  sport_gymnastics: ["جمباز", "gymnast"],
  sport_ball: ["باسكت", "سله", "فولي", "طائره", "basket", "volley"],
  sport_horse: ["خيل", "فروسيه", "horse", "equestr"],
  nursery: ["حضانه", "nursery", "daycare"],
  supermarket: ["ماركت", "سوبر", "market", "grocery"],
  bakery: ["مخبز", "فرن", "حلواني", "bakery", "sweets"],
  butcher: ["جزار", "فراخ", "دواجن", "butcher", "poultry", "chicken"],
  home_food: ["اكل بيتي", "home food", "home-cooked", "homemade"],
  laundry: ["مكوجي", "مغسله", "laundry", "ironing", "dry clean"],
  driver: ["سواق", "سائق", "driver"],
  school_transport: ["توصيل مدارس", "باص", "باصات", "school bus", "school run"],
  delivery: ["توصيل", "دليفري", "delivery"],
  mechanic: ["ميكانيكي", "mechanic", "garage"],
  car_wash: ["غسيل عربيات", "غسيل سيارات", "car wash"],
  nanny: ["داده", "دادة", "مربيه", "جليسه", "nanny", "babysit"],
  housekeeper: ["نظافه", "خدامه", "housekeep", "maid", "cleaner"],
  cook: ["طباخ", "شيف", "cook", "chef"],
  pest_control: ["حشرات", "مبيد", "pest"],
  movers: ["نقل عفش", "ونش", "mover", "moving"],
  handyman: ["فني صيانه", "صنايعي", "handyman"],
  appliances: ["غساله", "غسالات", "ثلاجه", "ثلاجات", "تلاجات", "بوتاجاز", "اجهزه", "appliance", "fridge", "washing machine"],
  smart_home: ["كاميرات", "سمارت", "cctv", "camera", "smart home"],
  satellite: ["دش", "انترنت", "راوتر", "satellite", "internet", "wifi"],
  locksmith: ["مفاتيح", "كوالين", "سمارت لوك", "قفل ذكي", "اقفال ذكيه", "smart lock", "locksmith"],
  curtains: ["ستاير", "ستائر", "curtain", "blind"],
  upholstery: ["تنجيد", "منجد", "انتريه", "صالون", "upholster"],
  water_filters: ["فلتر", "خزان", "filter", "water tank"],
  elevators: ["اسانسير", "مصعد", "مصاعد", "elevator", "lift"],
  solar: ["طاقه شمسيه", "شمسي", "solar"],
  permits: ["تراخيص", "رخصه", "permit", "licens"],
  building_materials: ["رمل", "اسمنت", "مواد بناء", "طوب", "cement", "sand", "building material"],
  pools: ["حمام سباحه", "حمامات سباحه", "pool"],
  interior: ["ديكور", "تصميم داخلي", "interior", "decorator"],
  finishing: ["تشطيب", "تشطيبات", "مقاول", "finishing", "contractor"],
  psychologist: ["نفسي", "psycholog", "therapist", "psychiatr"],
  nutrition: ["تغذيه", "دايت", "nutrition", "dietit", "diet"],
  speech: ["تخاطب", "تنميه مهارات", "speech"],
  lab_scans: ["معمل", "تحاليل", "اشعه", "lab ", "scan", "x-ray"],
  optician: ["نظارات", "عدسات", "optic", "glasses"],
  coding: ["برمجه", "روبوت", "coding", "robot", "programming"],
  shadow: ["شادو", "shadow"],
  activities: ["انشطه", "كورسات اطفال", "activit", "camp"],
  greengrocer: ["خضار", "فاكهه", "fruit", "vegetable", "greengrocer"],
  flowers: ["ورد", "هدايا", "flower", "florist", "gift"],
  tailor: ["ترزي", "خياط", "tailor", "seamstress"],
  phones: ["موبايلات", "صيانه موبايل", "phone", "mobile repair", "electronics"],
  pet_shop: ["pet shop", "مستلزمات حيوانات"],
  stationery: ["bookshop", "bookstore", "stationery", "school supplies", "labels", "مكتبة", "ادوات مكتبية", "أدوات مكتبية", "ادوات مدرسية", "أدوات مدرسية", "ليبلز"],
  car_electric: ["كهربائي سيارات", "كهربا عربيات", "car electric"],
  tires: ["كاوتش", "بطاريات", "كاوتشي", "tire", "tyre", "batter"],
  travel: ["سياحه", "سفر", "travel", "tour"],
  elderly_care: ["كبار السن", "مسنين", "elderly", "senior care"],
  deep_cleaning: ["سجاد", "انتريه", "carpet", "sofa clean", "upholstery clean"],
  pet_care: ["تمشيه كلاب", "dog walk", "groom", "pet sit"],
  salon: ["كوافير", "صالون", "salon", "hairdress"],
  barber: ["حلاق", "barber"],
  makeup: ["ميكب", "ميكاب", "makeup", "make-up"],
  nails_spa: ["اظافر", "مانيكير", "سبا ", "nail", "spa ", "manicure"],
  trainer: ["جيم", "مدرب شخصي", "gym", "personal trainer", "fitness"],
  photographer: ["مصور", "تصوير", "photograph"],
  catering: ["كاترينج", "بوفيه", "cater", "buffet"],
  party_planner: ["حفلات", "تنظيم", "بالونات", "party", "event plan", "wedding plan"],
  cakes: ["تورت", "تورته", "cake"],
  entertainer: ["مهرج", "ساحر", "العاب اطفال", "clown", "magician", "entertain"],
};

/** Same letters for the common Arabic spellings: أ إ آ → ا, ة → ه, ى → ي, no tashkeel or tatweel. */
export function foldArabic(s: string) {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");
}

/** Category slugs the name points to, best guess first. */
export function guessTrades(name: string): string[] {
  // Words start where a hint starts ("ac" must not match "isaac"); Arabic "ال" is dropped ("السباك" → "سباك").
  const words = foldArabic(name).split(/[\s.,،\-/()]+/).filter(Boolean).map((w) => (w.length > 4 && w.startsWith("ال") ? w.slice(2) : w));
  if (words.join("").length < 3) return [];
  const text = ` ${words.join(" ")} `;
  const found = Object.entries(HINTS)
    .filter(([, hints]) => hints.some((h) => text.includes(` ${foldArabic(h)}`)))
    .map(([slug]) => slug);
  // "مستر أحمد رياضيات" is a math teacher, not an all-subjects tutor; "د. هاني عظام" is orthopedics, not "other specialty".
  return found.filter(
    (s) => !(s === "tutor" && found.some((x) => x.startsWith("teach_"))) && !(s === "specialist" && found.some((x) => x.startsWith("med_"))) &&
      !(s === "sports_coach" && found.some((x) => x.startsWith("sport_"))) &&
      !(s === "music_art" && found.some((x) => x.startsWith("art_"))),
  );
}

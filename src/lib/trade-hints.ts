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
  aluminum: ["الوميتال", "زجاج", "شبابيك", "alumin", "glass", "window"],
  plastering: ["محاره", "محارة", "plaster"],
  ironwork: ["حداد", "ironwork", "welder", "welding"],
  kitchens: ["مطابخ", "مطبخ", "kitchen"],
  landscaping: ["جناين", "جنايني", "حدائق", "زراعه", "landscap", "garden"],
  doctor: ["باطنه", "طبيب عام", "family doctor", "gp "],
  pediatrician: ["دكتور اطفال", "طبيب اطفال", "دكتوره اطفال", "pediatric", "paediatric"],
  dentist: ["اسنان", "dentist", "dental"],
  specialist: ["عظام", "جلديه", "نسا", "قلب", "عيون", "انف", "specialist", "orthoped", "dermatolog", "cardiolog"],
  physio: ["علاج طبيعي", "physio"],
  nursing: ["تمريض", "ممرض", "nurse ", "nursing"],
  pharmacy: ["صيدليه", "صيدلية", "pharmac"],
  vet: ["بيطري", "vet "],
  tutor: ["مدرس", "مدرسه خصوصي", "استاذ", "مستر", "ميس", "tutor", "teacher"],
  languages: ["انجليزي", "فرنساوي", "الماني", "english", "french", "german", "language"],
  quran: ["قران", "تحفيظ", "quran"],
  music_art: ["موسيقى", "بيانو", "جيتار", "رسم", "music", "piano", "guitar", "art "],
  sports_coach: ["مدرب", "كابتن", "سباحه", "coach", "swim", "football", "tennis"],
  nursery: ["حضانه", "nursery", "daycare"],
  supermarket: ["ماركت", "سوبر", "market", "grocery"],
  bakery: ["مخبز", "فرن", "حلويات", "bakery", "sweets", "cake"],
  butcher: ["جزار", "فراخ", "دواجن", "butcher", "poultry", "chicken"],
  home_food: ["اكل بيتي", "home food", "home-cooked", "homemade"],
  laundry: ["مكوجي", "مغسله", "laundry", "ironing", "dry clean"],
  driver: ["سواق", "سائق", "driver"],
  delivery: ["توصيل", "دليفري", "delivery"],
  mechanic: ["ميكانيكي", "mechanic", "garage"],
  car_wash: ["غسيل عربيات", "غسيل سيارات", "car wash"],
  nanny: ["داده", "دادة", "مربيه", "جليسه", "nanny", "babysit"],
  housekeeper: ["نظافه", "تنظيف", "خدامه", "clean", "housekeep", "maid"],
  cook: ["طباخ", "شيف", "cook", "chef"],
  pest_control: ["حشرات", "مبيد", "pest"],
  movers: ["نقل عفش", "ونش", "mover", "moving"],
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
  return Object.entries(HINTS)
    .filter(([, hints]) => hints.some((h) => text.includes(` ${foldArabic(h)}`)))
    .map(([slug]) => slug);
}

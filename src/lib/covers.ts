/** Colorful stand-in covers for posts without a photo, so the home page and lists don't look empty. */

const GRADIENTS = [
  "from-amber-400 to-rose-500",
  "from-sky-400 to-indigo-500",
  "from-emerald-400 to-teal-600",
  "from-fuchsia-400 to-purple-600",
  "from-orange-400 to-red-500",
  "from-cyan-400 to-blue-600",
];

/** A gradient picked from the post id, so the same post always gets the same colors. */
export function coverGradient(id: string) {
  return GRADIENTS[parseInt(id.slice(0, 2), 16) % GRADIENTS.length];
}

/** Words in a title (English or Arabic) mapped to a fitting emoji. First match wins. */
const EMOJI_WORDS: [RegExp, string][] = [
  // Things for sale come first, so "bookshelf" or "garden chairs" get the item, not the topic.
  [/bicycle|bike|عجلة|دراجة/i, "🚲"],
  [/fryer|kitchen|oven|قلاية|مطبخ|فرن/i, "🍳"],
  [/shel(f|ves)|bookcase|مكتبة|رف/i, "📚"],
  [/car seat|stroller|baby|عربية أطفال|كرسي عربية|بيبي/i, "🍼"],
  [/chair|table|كرسي|ترابيزة/i, "🪑"],
  [/fridge|washing machine|washer|ثلاجة|غسالة/i, "🧺"],
  [/toy|lego|game|لعب|لعبة/i, "🧸"],
  [/bed|mattress|سرير|مرتبة/i, "🛏️"],
  [/lamp|light|أباجورة|نجفة|لمبة/i, "💡"],
  [/bazaar|market|بازار|سوق/i, "🛍️"],
  [/run|marathon|walk|جري|ماراثون|مشي/i, "🏃"],
  [/art|paint|exhibition|معرض|رسم|فن/i, "🎨"],
  [/concert|music|choir|حفل|موسيقى|كورال/i, "🎵"],
  [/science|lab|علوم/i, "🔬"],
  [/sport|football|match|رياض|كرة/i, "⚽"],
  [/coffee|breakfast|قهوة|فطار/i, "☕"],
  [/book|library|كتب|كتاب|مكتبة/i, "📚"],
  [/blanket|clothes|jacket|بطاطين|ملابس|هدوم/i, "🧥"],
  [/tree|plant|garden|شجر|زرع|حديقة/i, "🌳"],
  [/d[ée]cor|furniture|sofa|ديكور|أثاث|عفش/i, "🛋️"],
  [/food|iftar|dinner|أكل|إفطار|عشاء/i, "🍽️"],
  [/uniform|يونيفورم|زي/i, "👕"],
  [/calculator|آلة حاسبة/i, "🧮"],
  [/boots|shoes|حذاء|جزمة/i, "👟"],
  [/phone|laptop|tv|موبايل|لابتوب|تليفزيون/i, "💻"],
];

export function coverEmoji(title: string, fallback: string) {
  return EMOJI_WORDS.find(([re]) => re.test(title))?.[1] ?? fallback;
}

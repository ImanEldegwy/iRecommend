import type { Dict } from "@/lib/i18n";

/** Sections that every kind of community can use. */
export const SECTIONS = [
  "emergency", "management", "security", "maintenance", "facility", "clubhouse", "developer", "utilities",
  "school_office", "admissions", "accounts", "transport", "clinic", "activities", "other",
] as const;
export type Section = (typeof SECTIONS)[number];

/** The sections offered for each kind of community, in the order they show on the page. */
export function sectionsFor(kind: string): Section[] {
  if (kind === "school") return ["emergency", "school_office", "admissions", "accounts", "transport", "clinic", "activities", "security", "other"];
  if (kind === "neighborhood") return ["emergency", "management", "security", "maintenance", "utilities", "other"];
  return ["emergency", "management", "security", "maintenance", "facility", "clubhouse", "developer", "utilities", "other"];
}

export const SECTION_ICONS: Record<Section, string> = {
  emergency: "🚨", management: "🏢", security: "🛡️", maintenance: "🔧", facility: "🌳", clubhouse: "🏊", developer: "🏗️",
  utilities: "💡", school_office: "🏫", admissions: "📝", accounts: "💳", transport: "🚌", clinic: "🩺", activities: "🎨", other: "📌",
};

/** Egypt's national emergency numbers, shown to everyone even before leaders add anything. */
export const NATIONAL: { key: keyof Dict["contacts"]["nationalList"]; phone: string; icon: string }[] = [
  { key: "ambulance", phone: "123", icon: "🚑" },
  { key: "police", phone: "122", icon: "🚓" },
  { key: "fire", phone: "180", icon: "🚒" },
  { key: "electricity", phone: "121", icon: "⚡" },
  { key: "gas", phone: "129", icon: "🔥" },
  { key: "water", phone: "125", icon: "💧" },
];

/** Everyday words people type, so "leak" finds maintenance and "باص" finds transport. Arabic and English. */
export const SECTION_WORDS: Record<Section, string> = {
  emergency: "emergency urgent fire ambulance police accident طوارئ حريق اسعاف إسعاف نجدة حادثة",
  management: "management office admin bills invoice complaint rules service charge الادارة الإدارة مكتب شكوى فاتورة مصاريف صيانة تصاريح ملاك",
  security: "security gate guard visitor pass entry car sticker parking lost found أمن امن بوابة بوابه زوار تصريح دخول عربية استيكر جراج حارس",
  maintenance: "maintenance leak plumbing electric power ac lift elevator broken repair water heater صيانة تسريب سباك سباكة كهرباء تكييف اسانسير أسانسير عطل مياه ميه سخان",
  facility: "facility landscape garden trees pest insects cleaning garbage trash pool cleaning لاندسكيب جنينة حديقة زرع شجر حشرات رش نظافة زبالة قمامة",
  clubhouse: "clubhouse club gym pool swimming sports booking court padel نادي جيم حمام سباحة بيسين ملعب بادل حجز رياضة",
  developer: "developer handover contract delivery unit customer service المطور المطوّر استلام عقد تسليم الوحدة خدمة العملاء",
  utilities: "utilities electricity water gas internet meter cut outage مرافق كهرباء مياه غاز نت انترنت عداد انقطاع قطع",
  school_office: "school office administration principal reception certificate إدارة المدرسة مدير ناظر استقبال شهادة",
  admissions: "admissions apply registration new student transfer قبول تقديم تسجيل طالب جديد تحويل",
  accounts: "accounts fees payment installment refund receipt حسابات مصروفات مصاريف قسط دفع استرداد ايصال",
  transport: "bus transport driver route pickup late باص اتوبيس مواصلات سواق خط ميعاد",
  clinic: "clinic nurse sick injury medicine doctor عيادة ممرضة عيان تعبان اصابة دوا دكتور",
  activities: "activities clubs trips sports art music events أنشطة انشطة رحلات رياضة رسم موسيقى",
  other: "",
};

export const TOPICS = [
  "timings", "absence", "health", "uniform", "devices", "transport", "homework", "celebrations", "grades", "contact", "rules", "other",
] as const;
export type Topic = (typeof TOPICS)[number];

export const TOPIC_ICONS: Record<Topic, string> = {
  timings: "⏰", absence: "📋", health: "🩺", uniform: "👕", devices: "📵", transport: "🚌", homework: "📚",
  celebrations: "🎂", grades: "📊", contact: "✉️", rules: "📜", other: "📌",
};

/** Everyday words parents type, so "تعبان" finds the clinic answers and "late" finds timings. Arabic and English. */
export const TOPIC_WORDS: Record<Topic, string> = {
  timings: "time timing arrive late early pickup morning ميعاد مواعيد وصول تأخير متأخر بدري استلام الصبح الساعة",
  absence: "absent absence late attendance travel excuse غياب غايب حضور تأخير سفر إذن اذن عذر",
  health: "sick ill fever clinic doctor medicine lice nurse عيان تعبان مريض سخونية حرارة عيادة دكتور دوا دواء قمل ممرضة",
  uniform: "uniform shoes socks hair nails jewelry scarf skirt يونيفورم زي جزمة شراب شعر ضوافر ضافر حلق سلسلة طرحة جيبة",
  devices: "phone mobile watch smartwatch tablet ipad sim موبايل تليفون ساعة تابلت ايباد شريحة",
  transport: "bus driver matron route stop late باص اتوبيس سواق مشرفة دادة خط محطة",
  homework: "homework spelling arabic french german classroom dojo واجب سبلنج املاء عربي فرنساوي الماني كلاس روم",
  celebrations: "birthday cake party celebration cupcake عيد ميلاد تورتة حفلة كب كيك",
  grades: "grade grades marks percent pass fail igcse checkpoint درجات درجة نسبة نجاح رسوب سقوط",
  contact: "email contact hub teacher meeting office ايميل إيميل تواصل مدرس مدرسة مقابلة مكتب",
  rules: "rules behaviour behavior lost found قواعد سلوك مفقودات ضايع",
  other: "",
};

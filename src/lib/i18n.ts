import { cookies } from "next/headers";

export type Lang = "ar" | "en";

const en = {
  appName: "iRecommend",
  tagline: "Trusted workers, reviewed by your neighbors",
  signInWithGoogle: "Continue with Google",
  signInNote: "Only verified owners in our compound can see reviews.",
  signOut: "Sign out",
  language: "Language",
  switchLang: "العربية",
  nav: { search: "Find workers", addWorker: "Add worker", me: "My account", admin: "Admin" },

  onboarding: {
    title: "Tell us about your unit",
    intro: "An admin checks every owner before they can read or write reviews. This usually takes a day.",
    fullName: "Full name",
    phone: "Mobile number",
    phoneHint: "Egyptian mobile, for example 01012345678",
    building: "Building",
    unit: "Unit number",
    proof: "Proof of ownership (optional)",
    proofHint: "A contract page or utility bill. Only admins can see it.",
    submit: "Send for approval",
    pendingTitle: "Waiting for approval",
    pendingBody: "Thanks! An admin will check your details soon. You'll be able to use the app once you're approved.",
    rejectedTitle: "Your request was not approved",
    rejectedBody: "Please check your building and unit number and send it again, or contact a compound admin.",
    resubmit: "Send again",
    suspendedTitle: "Your account is suspended",
    suspendedBody: "Please contact a compound admin.",
  },

  search: {
    title: "Find a worker",
    trade: "Trade",
    allTrades: "All trades",
    minRating: "Minimum rating",
    any: "Any",
    andUp: "and up",
    price: "Price",
    anyPrice: "Any price",
    text: "Name or phone",
    sort: "Sort by",
    sortBest: "Best rated",
    sortMost: "Most reviewed",
    sortRecent: "Most recent job",
    sortCheap: "Lowest price",
    apply: "Search",
    noResults: "No workers match these filters yet.",
    addOne: "Add a worker you know",
  },

  price: { budget: "Budget", mid: "Mid", premium: "Premium" },

  worker: {
    newWorker: (n: number) => `New: ${n} ${n === 1 ? "review" : "reviews"}`,
    reviewers: (n: number) => `${n} ${n === 1 ? "neighbor" : "neighbors"}`,
    reviews: (n: number) => `${n} ${n === 1 ? "review" : "reviews"}`,
    hireAgain: (p: number) => `${p}% would hire again`,
    typicalAmount: (a: string) => `Typically about ${a} EGP`,
    call: "Call",
    whatsapp: "WhatsApp",
    addedOn: (d: string) => `Added ${d}`,
    quality: "Quality",
    priceFair: "Fair price",
    punctuality: "On time",
    cleanliness: "Clean work",
    photos: "Photos",
    reviewsTitle: "Reviews",
    noReviews: "No reviews yet. Be the first.",
    writeReview: "Write a review",
    verifiedOwner: (b: string) => `Verified owner, building ${b}`,
    formerOwner: "Former owner",
    wouldHireAgain: "Would hire again",
    wouldNotHireAgain: "Would not hire again",
    jobDate: "Job date",
    edited: "edited",
    notFound: "Worker not found.",
    starsAfter: "Stars show after 3 neighbors review",
  },

  addWorker: {
    title: "Add a worker",
    name: "Worker's name",
    phone: "Worker's mobile number",
    trades: "Trades (choose at least one)",
    submit: "Add and write a review",
    duplicate: "This phone number is already listed. Here is the worker:",
    openExisting: "Open worker",
  },

  review: {
    title: "Write a review",
    forWorker: (n: string) => `Review for ${n}`,
    trade: "Trade for this job",
    jobDate: "When was the job? (month)",
    ratings: "Ratings",
    overall: "Overall",
    priceLevel: "Price level",
    amount: "Amount paid in EGP (optional, never shown with your name)",
    description: "What was done and how did it go?",
    descriptionHint: "At least 30 characters.",
    photos: "Photos (1 to 6)",
    photosHint: "Before and after photos help neighbors most. Location data is removed.",
    addPhotos: "Add photos",
    uploading: "Uploading photos…",
    hireAgain: "Would you hire them again?",
    yes: "Yes",
    no: "No",
    submit: "Post review",
    posted: "Thanks! Your review was sent. It will appear for neighbors once an admin checks it.",
  },

  me: {
    title: "My account",
    myReviews: "My reviews",
    noReviews: "You haven't written any reviews yet.",
    status: { pending: "Pending", verified: "Verified owner", rejected: "Rejected", former: "Former owner", suspended: "Suspended" },
    reviewStatus: { pending: "⏳ Waiting for approval", visible: "✓ Published", rejected: "✕ Not approved", hidden: "Hidden", flagged: "Under review" } as Record<string, string>,
    adminNote: "Admin's note",
  },

  admin: {
    approvalsTitle: "Owners waiting for approval",
    none: "No one is waiting. 🎉",
    unit: (b: string, u: string) => `Building ${b}, unit ${u}`,
    viewProof: "View proof",
    noProof: "No proof uploaded",
    approve: "Approve",
    reject: "Reject",
    notePlaceholder: "Note (optional)",
    requested: (d: string) => `Requested ${d}`,
    reviewsTitle: "Reviews waiting for approval",
    noReviews: "No reviews are waiting.",
    reviewBy: (name: string, b: string) => `By ${name}, building ${b}`,
    forWorker: "Worker",
    amountPaid: (a: string) => `Amount paid: ${a} EGP (never shown with the name)`,
    edited: "Edited, needs a new check",
    earlierReviews: (n: number) => `This owner has ${n} reviews of this worker`,
    publish: "Publish",
    rejectNotePlaceholder: "Reason, shown to the author (optional)",
  },

  errors: {
    generic: "Something went wrong. Please try again.",
    required: "Please fill in all required fields.",
    phone: "Please enter a valid mobile number.",
    description: "Please write at least 30 characters.",
    photos: "Please add at least one photo.",
    trades: "Please choose at least one trade.",
    notAllowed: "You don't have permission to do that.",
  },
};

export type Dict = typeof en;

const ar: Dict = {
  appName: "iRecommend",
  tagline: "صنايعية موثوقين بتقييمات جيرانك",
  signInWithGoogle: "الدخول بحساب جوجل",
  signInNote: "التقييمات متاحة فقط للملاك الموثقين في الكمبوند.",
  signOut: "تسجيل الخروج",
  language: "اللغة",
  switchLang: "English",
  nav: { search: "ابحث عن صنايعي", addWorker: "أضف صنايعي", me: "حسابي", admin: "الإدارة" },

  onboarding: {
    title: "عرّفنا بوحدتك",
    intro: "أحد المشرفين يراجع كل مالك قبل أن يتمكن من قراءة التقييمات أو كتابتها. عادة يستغرق ذلك يومًا.",
    fullName: "الاسم بالكامل",
    phone: "رقم الموبايل",
    phoneHint: "رقم مصري، مثال 01012345678",
    building: "العمارة",
    unit: "رقم الوحدة",
    proof: "إثبات الملكية (اختياري)",
    proofHint: "صفحة من العقد أو فاتورة مرافق. لا يراها إلا المشرفون.",
    submit: "أرسل للمراجعة",
    pendingTitle: "في انتظار الموافقة",
    pendingBody: "شكرًا! سيراجع أحد المشرفين بياناتك قريبًا، وبعد الموافقة يمكنك استخدام التطبيق.",
    rejectedTitle: "لم تتم الموافقة على طلبك",
    rejectedBody: "راجع رقم العمارة والوحدة وأرسل الطلب مرة أخرى، أو تواصل مع أحد مشرفي الكمبوند.",
    resubmit: "أرسل مرة أخرى",
    suspendedTitle: "حسابك موقوف",
    suspendedBody: "برجاء التواصل مع أحد مشرفي الكمبوند.",
  },

  search: {
    title: "ابحث عن صنايعي",
    trade: "الحرفة",
    allTrades: "كل الحرف",
    minRating: "أقل تقييم",
    any: "أي تقييم",
    andUp: "فأعلى",
    price: "السعر",
    anyPrice: "أي سعر",
    text: "الاسم أو الرقم",
    sort: "الترتيب",
    sortBest: "الأعلى تقييمًا",
    sortMost: "الأكثر تقييمات",
    sortRecent: "أحدث شغل",
    sortCheap: "الأقل سعرًا",
    apply: "بحث",
    noResults: "لا يوجد صنايعية بهذه المواصفات حتى الآن.",
    addOne: "أضف صنايعي تعرفه",
  },

  price: { budget: "اقتصادي", mid: "متوسط", premium: "مرتفع" },

  worker: {
    newWorker: (n: number) => `جديد: ${n} ${n === 1 ? "تقييم" : "تقييمات"}`,
    reviewers: (n: number) => `${n} ${n === 1 ? "جار" : "جيران"}`,
    reviews: (n: number) => `${n} ${n === 1 ? "تقييم" : "تقييمات"}`,
    hireAgain: (p: number) => `${p}% سيتعاملون معه مرة أخرى`,
    typicalAmount: (a: string) => `في المتوسط حوالي ${a} جنيه`,
    call: "اتصال",
    whatsapp: "واتساب",
    addedOn: (d: string) => `أضيف في ${d}`,
    quality: "الجودة",
    priceFair: "السعر المناسب",
    punctuality: "الالتزام بالمواعيد",
    cleanliness: "النظافة",
    photos: "الصور",
    reviewsTitle: "التقييمات",
    noReviews: "لا توجد تقييمات بعد. كن أول من يقيّم.",
    writeReview: "اكتب تقييمًا",
    verifiedOwner: (b: string) => `مالك موثق، عمارة ${b}`,
    formerOwner: "مالك سابق",
    wouldHireAgain: "سيتعامل معه مرة أخرى",
    wouldNotHireAgain: "لن يتعامل معه مرة أخرى",
    jobDate: "تاريخ الشغل",
    edited: "معدّل",
    notFound: "الصنايعي غير موجود.",
    starsAfter: "تظهر النجوم بعد تقييم 3 جيران",
  },

  addWorker: {
    title: "أضف صنايعي",
    name: "اسم الصنايعي",
    phone: "رقم موبايل الصنايعي",
    trades: "الحرف (اختر واحدة على الأقل)",
    submit: "أضف واكتب تقييمًا",
    duplicate: "هذا الرقم مسجل بالفعل. هذا هو الصنايعي:",
    openExisting: "افتح صفحته",
  },

  review: {
    title: "اكتب تقييمًا",
    forWorker: (n: string) => `تقييم ${n}`,
    trade: "الحرفة في هذا الشغل",
    jobDate: "متى كان الشغل؟ (الشهر)",
    ratings: "التقييم",
    overall: "التقييم العام",
    priceLevel: "مستوى السعر",
    amount: "المبلغ المدفوع بالجنيه (اختياري، لا يظهر باسمك أبدًا)",
    description: "ما الذي تم وكيف كانت التجربة؟",
    descriptionHint: "30 حرفًا على الأقل.",
    photos: "الصور (من 1 إلى 6)",
    photosHint: "صور قبل وبعد تفيد جيرانك أكثر. يتم حذف بيانات الموقع.",
    addPhotos: "أضف صورًا",
    uploading: "جارٍ رفع الصور…",
    hireAgain: "هل ستتعامل معه مرة أخرى؟",
    yes: "نعم",
    no: "لا",
    submit: "انشر التقييم",
    posted: "شكرًا! تم إرسال تقييمك، وسيظهر للجيران بعد مراجعة الإدارة.",
  },

  me: {
    title: "حسابي",
    myReviews: "تقييماتي",
    noReviews: "لم تكتب أي تقييمات بعد.",
    status: { pending: "قيد المراجعة", verified: "مالك موثق", rejected: "مرفوض", former: "مالك سابق", suspended: "موقوف" },
    reviewStatus: { pending: "⏳ في انتظار الموافقة", visible: "✓ منشور", rejected: "✕ لم تتم الموافقة", hidden: "مخفي", flagged: "قيد المراجعة" },
    adminNote: "ملاحظة الإدارة",
  },

  admin: {
    approvalsTitle: "ملاك في انتظار الموافقة",
    none: "لا يوجد أحد في الانتظار. 🎉",
    unit: (b: string, u: string) => `عمارة ${b}، وحدة ${u}`,
    viewProof: "عرض الإثبات",
    noProof: "لم يتم رفع إثبات",
    approve: "موافقة",
    reject: "رفض",
    notePlaceholder: "ملاحظة (اختياري)",
    requested: (d: string) => `طلب في ${d}`,
    reviewsTitle: "تقييمات في انتظار الموافقة",
    noReviews: "لا توجد تقييمات في الانتظار.",
    reviewBy: (name: string, b: string) => `بواسطة ${name}، عمارة ${b}`,
    forWorker: "الصنايعي",
    amountPaid: (a: string) => `المبلغ المدفوع: ${a} جنيه (لا يظهر مع الاسم)`,
    edited: "تم تعديله ويحتاج مراجعة جديدة",
    earlierReviews: (n: number) => `لهذا المالك ${n} تقييمات لهذا الصنايعي`,
    publish: "نشر",
    rejectNotePlaceholder: "السبب، يظهر لصاحب التقييم (اختياري)",
  },

  errors: {
    generic: "حدث خطأ. حاول مرة أخرى.",
    required: "برجاء ملء كل الحقول المطلوبة.",
    phone: "برجاء إدخال رقم موبايل صحيح.",
    description: "برجاء كتابة 30 حرفًا على الأقل.",
    photos: "برجاء إضافة صورة واحدة على الأقل.",
    trades: "برجاء اختيار حرفة واحدة على الأقل.",
    notAllowed: "ليس لديك صلاحية لذلك.",
  },
};

const dicts: Record<Lang, Dict> = { ar, en };

export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get("lang")?.value;
  return value === "en" ? "en" : "ar";
}

export async function getDict(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang();
  return { lang, t: dicts[lang] };
}

export function formatDate(date: string, lang: Lang, withDay = false) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
    year: "numeric",
    month: "short",
    ...(withDay ? { day: "numeric" } : {}),
  }).format(new Date(date));
}

export function formatNumber(n: number, lang: Lang) {
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US").format(n);
}

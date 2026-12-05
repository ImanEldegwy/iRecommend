import type { Lang } from "@/lib/i18n";

/**
 * The privacy policy and terms of use. Bump LEGAL_VERSION whenever their meaning changes:
 * everyone who agreed to an older version is asked to agree again.
 *
 * Who runs Lamma and how to reach them come from the environment, so they can be set in Vercel
 * without a code change: NEXT_PUBLIC_LEGAL_OPERATOR (company or person) and NEXT_PUBLIC_PRIVACY_EMAIL.
 * Have an Egyptian privacy lawyer review this text before a commercial launch.
 */
export const LEGAL_VERSION = "2026-12";
export const LEGAL_UPDATED = "2026-12-06";

const operatorName = process.env.NEXT_PUBLIC_LEGAL_OPERATOR;
const operatorFor = (lang: Lang) => operatorName || (lang === "ar" ? "فريق لمّة" : "the Lamma team");
const email = process.env.NEXT_PUBLIC_PRIVACY_EMAIL || "";

export type LegalSection = { title: string; body: string[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };

function contact(lang: Lang) {
  if (lang === "ar") {
    return email
      ? `للاستفسار أو لأي طلب يخص بياناتك، راسلنا على ${email}، وهنرد خلال 30 يوم.`
      : "لأي طلب يخص بياناتك، كلّم قائد مجتمعك أو استخدم \"امسح حسابي\" في صفحة حسابي.";
  }
  return email
    ? `For questions or any request about your data, email ${email}. We answer within 30 days.`
    : "For any request about your data, contact your community leader or use \"Delete my account\" on My account.";
}

export function privacyPolicy(lang: Lang): LegalDoc {
  if (lang === "ar") {
    return {
      title: "سياسة الخصوصية",
      intro: `لمّة تطبيق لمجتمعات السكن والمدارس، يديره ${operatorFor("ar")}. السياسة دي بتشرح البيانات اللي بنجمعها، وليه، وفين بتتحفظ، وحقوقك.`,
      sections: [
        {
          title: "البيانات اللي بنجمعها",
          body: [
            "من حساب جوجل: اسمك وبريدك الإلكتروني.",
            "منك وإنت بتسجل: اسمك، رقم موبايلك، ومكانك في المجتمع (المبنى والوحدة، أو الشارع والرقم، أو الصف والفصل)، ونوع عضويتك (مالك، مستأجر، ولي أمر، مدرس...).",
            "لو ولي أمر في مدرسة: اسم طفلك، بموافقتك كولي أمر.",
            "إثبات الإقامة لو رفعته (عقد أو فاتورة أو كارنيه).",
            "اللي بتنشره: التقييمات والأسئلة والإجابات والإعلانات والفعاليات والحجوزات والصور. بنشيل بيانات الموقع من الصور قبل رفعها.",
          ],
        },
        {
          title: "ليه بنستخدمها",
          body: [
            "عشان قادة مجتمعك يتأكدوا إنك فعلًا من المجتمع قبل ما يوافقوا عليك.",
            "عشان تشارك وتشوف اللي جيرانك بيشاركوه جوه مجتمعك بس.",
            "عشان نبعتلك إشعارات جوه التطبيق عن الردود والفعاليات.",
            "مش بنبيع بياناتك، ومش بنستخدمها في إعلانات.",
          ],
        },
        {
          title: "مين يشوف إيه",
          body: [
            "أعضاء مجتمعك يشوفوا اسمك ومبناك أو صفك واللي بتنشره.",
            "رقم موبايلك ورقم وحدتك واسم طفلك وإثباتك: قادة مجتمعك بس. رقمك بيظهر كمان لصاحب فعالية حجزت فيها، ولمن تتواصل معاه من إعلان في السوق.",
            "المبلغ اللي دفعته في تقييم مش بيظهر لأي حد باسمك.",
            "أي مجتمع تاني مش بيشوف أي حاجة من بياناتك.",
          ],
        },
        {
          title: "فين بتتحفظ",
          body: [
            "قاعدة البيانات والملفات عند Supabase في فرانكفورت بألمانيا (الاتحاد الأوروبي)، والموقع على Vercel. يعني بياناتك بتتنقل لخارج مصر لمقدمي الخدمة دول بس، وبحماية مكافئة.",
            "الاتصال كله مشفّر، والملفات خاصة ومش بتتفتح غير بروابط بتنتهي خلال ساعة.",
          ],
        },
        {
          title: "مدة الاحتفاظ",
          body: [
            "بنحتفظ ببياناتك طول ما حسابك موجود. لما تمسح حسابك بنمسح ملفك وعضوياتك وكل اللي نشرته وصورك فورًا، والنسخ الاحتياطية بتتمسح خلال 7 أيام.",
            "لو خرجت من مجتمع أو اتشلت منه، منشوراتك القديمة بتفضل ظاهرة لأعضائه باسمك لحد ما تمسحها أو تمسح حسابك.",
          ],
        },
        {
          title: "حقوقك",
          body: [
            "تشوف بياناتك وتصححها، وتسحب موافقتك، وتطلب مسح بياناتك، وتعترض على أي استخدام ليها، طبقًا لقانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020.",
            "تقدر تمسح حسابك بنفسك في أي وقت من صفحة حسابي.",
            contact("ar"),
          ],
        },
        {
          title: "الأطفال",
          body: [
            "لمّة للكبار بس. في المدارس، ولي الأمر هو اللي بيسجل، واسم الطفل بيتحفظ بموافقته وبيظهر للقادة بس.",
          ],
        },
        {
          title: "التغييرات",
          body: [
            "لو غيّرنا حاجة مهمة في السياسة دي، هنطلب موافقتك تاني جوه التطبيق.",
          ],
        },
      ],
    };
  }
  return {
    title: "Privacy policy",
    intro: `Lamma is an app for residential and school communities, run by ${operatorFor("en")}. This policy explains what data we collect, why, where it is kept, and your rights.`,
    sections: [
      {
        title: "What we collect",
        body: [
          "From your Google account: your name and email address.",
          "From you when you join: your name, mobile number, your place in the community (building and unit, street and number, or grade and class) and your member type (owner, tenant, parent, teacher...).",
          "If you are a parent in a school: your child's name, with your consent as their guardian.",
          "Proof of residence if you upload one (a contract, bill or ID card).",
          "What you post: reviews, questions, answers, listings, events, RSVPs and photos. We remove location data from photos before they are uploaded.",
        ],
      },
      {
        title: "Why we use it",
        body: [
          "So your community's leaders can confirm you belong before approving you.",
          "So you can share with, and see what is shared by, your own community only.",
          "To send you in-app notifications about replies and events.",
          "We do not sell your data or use it for advertising.",
        ],
      },
      {
        title: "Who sees what",
        body: [
          "Members of your community see your name, your building or grade, and what you post.",
          "Your mobile number, unit number, child's name and proof are seen by your community's leaders only. Your number is also shown to the organizer of an event you book, and to people you contact from a marketplace listing.",
          "The amount you paid in a review is never shown with your name.",
          "No other community sees any of your data.",
        ],
      },
      {
        title: "Where it is kept",
        body: [
          "The database and files are hosted by Supabase in Frankfurt, Germany (European Union), and the website by Vercel. This means your data is transferred outside Egypt to these providers only, with equivalent protection.",
          "All connections are encrypted, and files are private, opened only through links that expire within an hour.",
        ],
      },
      {
        title: "How long we keep it",
        body: [
          "We keep your data while your account exists. When you delete your account, your profile, memberships, posts and photos are deleted at once, and backups are cleared within 7 days.",
          "If you leave or are removed from a community, your earlier posts stay visible to its members under your name until you delete them or your account.",
        ],
      },
      {
        title: "Your rights",
        body: [
          "You can see and correct your data, withdraw your consent, ask for your data to be deleted, and object to how it is used, under Egypt's Personal Data Protection Law No. 151 of 2020.",
          "You can delete your account yourself at any time from My account.",
          contact("en"),
        ],
      },
      {
        title: "Children",
        body: [
          "Lamma is for adults. In schools, the parent or guardian signs up, and a child's name is kept with their consent and shown to leaders only.",
        ],
      },
      {
        title: "Changes",
        body: ["If we change anything important in this policy, we will ask for your consent again in the app."],
      },
    ],
  };
}

export function termsOfUse(lang: Lang): LegalDoc {
  if (lang === "ar") {
    return {
      title: "شروط الاستخدام",
      intro: `باستخدامك لـ لمّة، اللي يديرها ${operatorFor("ar")}، إنت موافق على الشروط دي.`,
      sections: [
        {
          title: "حسابك",
          body: [
            "لازم يكون عندك 18 سنة أو أكتر، وتسجل ببيانات حقيقية وتخص مكانك في المجتمع فعلًا.",
            "إنت مسؤول عن اللي بيتعمل من حسابك. متشاركش حسابك مع حد.",
          ],
        },
        {
          title: "اللي بتنشره",
          body: [
            "انشر بس تجاربك الحقيقية ومعلومات صحيحة. التقييمات لازم تكون عن شغل اتعمل فعلًا.",
            "ممنوع الإساءة أو التحرش أو التمييز أو الإعلانات المزعجة أو نشر بيانات حد تاني من غير إذنه، أو أي حاجة مخالفة للقانون.",
            "إنت صاحب اللي بتنشره، وبتدينا الإذن نعرضه لأعضاء مجتمعك جوه التطبيق.",
          ],
        },
        {
          title: "القادة",
          body: [
            "قادة كل مجتمع بيوافقوا على الأعضاء والتقييمات، ويقدروا يخفوا منشورات أو يوقفوا أو يشيلوا أعضاء بيخالفوا الشروط دي.",
          ],
        },
        {
          title: "السوق والفعاليات والترشيحات",
          body: [
            "البيع والشراء والحجز بيتم مباشرة بين الأعضاء. لمّة مش طرف في أي اتفاق أو دفع، ومش ضامنة لأي منتج أو خدمة أو شخص مرشح.",
          ],
        },
        {
          title: "إنهاء الاستخدام",
          body: [
            "تقدر تخرج من أي مجتمع أو تمسح حسابك في أي وقت. وممكن نوقف حساب بيخالف الشروط دي.",
          ],
        },
        {
          title: "المسؤولية والقانون",
          body: [
            "بنقدم لمّة \"زي ما هي\" وبنعمل أقصى جهدنا تكون متاحة وآمنة. الشروط دي بيحكمها القانون المصري.",
            contact("ar"),
          ],
        },
      ],
    };
  }
  return {
    title: "Terms of use",
    intro: `By using Lamma, run by ${operatorFor("en")}, you agree to these terms.`,
    sections: [
      {
        title: "Your account",
        body: [
          "You must be 18 or older, and sign up with true details about your own place in the community.",
          "You are responsible for what happens on your account. Don't share it.",
        ],
      },
      {
        title: "What you post",
        body: [
          "Post only your real experiences and accurate information. Reviews must be about work that was actually done.",
          "No abuse, harassment, discrimination, spam, sharing someone else's details without their permission, or anything illegal.",
          "You own what you post, and you let us show it to your community's members in the app.",
        ],
      },
      {
        title: "Leaders",
        body: [
          "Each community's leaders approve members and reviews, and can hide posts or suspend or remove members who break these terms.",
        ],
      },
      {
        title: "Marketplace, events and recommendations",
        body: [
          "Buying, selling and booking happen directly between members. Lamma is not a party to any deal or payment, and does not guarantee any item, service or recommended person.",
        ],
      },
      {
        title: "Ending",
        body: ["You can leave any community or delete your account at any time. We may suspend an account that breaks these terms."],
      },
      {
        title: "Liability and law",
        body: [
          "Lamma is provided \"as is\". We do our best to keep it available and secure. These terms are governed by the laws of Egypt.",
          contact("en"),
        ],
      },
    ],
  };
}

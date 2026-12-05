import { getDict } from "@/lib/i18n";
import { privacyPolicy } from "@/lib/legal";
import { LegalPage } from "@/components/legal-page";

export default async function PrivacyPage() {
  const { lang } = await getDict();
  return <LegalPage doc={privacyPolicy(lang)} lang={lang} />;
}

import { getDict } from "@/lib/i18n";
import { termsOfUse } from "@/lib/legal";
import { LegalPage } from "@/components/legal-page";

export default async function TermsPage() {
  const { lang } = await getDict();
  return <LegalPage doc={termsOfUse(lang)} lang={lang} />;
}

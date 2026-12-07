import { getDict } from "@/lib/i18n";
import { betaAgreement } from "@/lib/legal";
import { LegalPage } from "@/components/legal-page";

export default async function BetaAgreementPage() {
  const { lang } = await getDict();
  return <LegalPage doc={betaAgreement(lang)} lang={lang} />;
}

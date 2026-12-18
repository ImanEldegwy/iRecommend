import type { Metadata } from "next";
import Link from "next/link";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "El Lamma · Offers", robots: { index: false, follow: false } };

/** Old private vendor links: merchants now sign in to the merchant portal instead. */
export default async function OldVendorLink() {
  const { t } = await getDict();
  return (
    <div className="card mx-auto max-w-md space-y-3 text-center">
      <p className="font-semibold">{t.offers.merchant.oldLink}</p>
      <Link href="/merchant" className="btn w-full">{t.offers.merchant.open}</Link>
    </div>
  );
}

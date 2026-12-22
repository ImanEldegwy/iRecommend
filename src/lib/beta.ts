/**
 * Private testing: shows the "Beta" badge and the confidentiality line in the footer, and asks
 * everyone to accept the beta tester agreement (/beta). Set NEXT_PUBLIC_BETA=off in Vercel at public
 * launch, and bump LEGAL_VERSION in legal.ts so people agree to the terms without the beta agreement.
 * Public launch 2026-12-22: NEXT_PUBLIC_BETA=off is set in Vercel (Production).
 * Kept apart from legal.ts so client forms can read it without bundling the legal text.
 */
export const BETA = process.env.NEXT_PUBLIC_BETA !== "off";
export const COPYRIGHT_YEAR = 2026;

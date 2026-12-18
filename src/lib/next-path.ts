/**
 * Where to go after sign-in, only for the pages that need it: an invite link, or the merchant portal
 * (opened from a member's QR code, with the code in it).
 */
export function safeNext(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  if (/^\/join\/[a-z0-9]+$/.test(raw)) return raw;
  if (/^\/merchant(\/register)?(\?code=LM-[A-Z0-9]{5})?$/.test(raw)) return raw;
  return undefined;
}

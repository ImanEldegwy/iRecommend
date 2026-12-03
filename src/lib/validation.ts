const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Converts Arabic-Indic digits to 0-9. */
export function latinDigits(value: string) {
  return value.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_DIGITS.indexOf(d);
    return String(i >= 0 ? i : PERSIAN_DIGITS.indexOf(d));
  });
}

/**
 * Normalizes an Egyptian mobile number to +201XXXXXXXXX.
 * Accepts 01XXXXXXXXX, 201XXXXXXXXX, +201XXXXXXXXX, 00201XXXXXXXXX, with spaces or dashes.
 * Returns null if it isn't a valid Egyptian mobile number.
 */
export function normalizeEgyptMobile(raw: string): string | null {
  const digits = latinDigits(raw).replace(/[\s\-().]/g, "").replace(/^\+/, "").replace(/^00/, "");
  let local: string | null = null;
  if (/^01[0125]\d{8}$/.test(digits)) local = digits.slice(1);
  else if (/^201[0125]\d{8}$/.test(digits)) local = digits.slice(2);
  return local ? `+20${local}` : null;
}

/** For display: +201012345678 -> 0101 234 5678 */
export function displayPhone(phone: string) {
  const m = phone.match(/^\+20(\d{10})$/);
  if (!m) return phone;
  const local = `0${m[1]}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

export function whatsappLink(phone: string) {
  return `https://wa.me/${phone.replace(/^\+/, "")}`;
}

export function text(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

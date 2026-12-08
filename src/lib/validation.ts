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

/**
 * Normalizes an Egyptian mobile or landline number to +20 and the national number, the same way as
 * public.normalize_phone() in the database: 01XXXXXXXXX -> +201XXXXXXXXX, 02 2345 6789 -> +20223456789,
 * 03 456 7890 -> +2034567890. Returns null if it isn't a valid Egyptian number.
 */
export function normalizeEgyptPhone(raw: string): string | null {
  let d = latinDigits(raw).replace(/[^0-9]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("20") && d.length >= 10 && d.length <= 12) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return /^1[0125]\d{8}$/.test(d) || /^[2-9]\d{7,8}$/.test(d) ? `+20${d}` : null;
}

/** Mobile numbers can be reached on WhatsApp; landlines can't. */
export function isMobile(phone: string) {
  return /^\+201\d{9}$/.test(phone);
}

/** For display: +201012345678 -> 0101 234 5678, +20223456789 -> 02 2345 6789, +2034567890 -> 03 456 7890 */
export function displayPhone(phone: string) {
  const m = phone.match(/^\+20(\d{10})$/);
  if (!m) {
    const land = phone.match(/^\+20(2|3)(\d{3,4})(\d{4})$/) ?? phone.match(/^\+20([4-9]\d)(\d{3})(\d{4})$/);
    return land ? `0${land[1]} ${land[2]} ${land[3]}` : phone;
  }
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

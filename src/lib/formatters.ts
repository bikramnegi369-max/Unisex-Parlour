import { format, formatDistanceToNow, parseISO } from "date-fns";

let activeCurrency = "INR";
let activeLocale = "en-IN";

/**
 * Updates the active regional defaults used by formatCurrency when no explicit
 * options are passed. Called when effective settings load or change.
 */
export function setRegionalDefaults(defaults: {
  currency?: string;
  locale?: string;
}) {
  if (defaults.currency) activeCurrency = defaults.currency;
  if (defaults.locale) activeLocale = defaults.locale;
}

/**
 * Formats a number as a currency string.
 *
 * Centralizes all currency formatting so that when business settings
 * are introduced, only this function needs to change.
 */
export function formatCurrency(
  amount: number,
  options?: {
    currency?: string;
    locale?: string;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  }
): string {
  const {
    currency = activeCurrency,
    locale = activeLocale,
    minimumFractionDigits = 2,
    maximumFractionDigits = 2,
  } = options || {};

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits,
      maximumFractionDigits,
    }).format(amount);
  } catch {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits,
      maximumFractionDigits,
    }).format(amount);
  }
}

/** Maximum supported monetary amount in paise (₹10 Crore = 10,000,000,000 paise). */
export const MAX_CASH_REGISTER_PAISE = 10_000_000_000;

/**
 * Formats an integer paise amount as a currency string without floating-point drift.
 */
export function formatPaiseCurrency(
  paise: number,
  options?: {
    currency?: string;
    locale?: string;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  }
): string {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  return formatCurrency(safePaise / 100, options);
}

/**
 * Parses a decimal INR string (e.g. "1250.50") into integer paise using exact
 * string splitting (no floating-point arithmetic).
 * Returns null if blank, negative, malformed, or outside [minPaise, maxPaise].
 */
export function parseRupeesInputToPaise(
  raw: string,
  options?: { minPaise?: number; maxPaise?: number }
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(trimmed)) return null;

  const [wholePart, fracPart = ""] = trimmed.split(".");
  const whole = Number(wholePart);
  const frac = Number(fracPart.padEnd(2, "0"));
  const paise = whole * 100 + frac;

  if (!Number.isSafeInteger(paise)) return null;

  const minPaise = options?.minPaise ?? 0;
  const maxPaise = options?.maxPaise ?? MAX_CASH_REGISTER_PAISE;
  if (paise < minPaise || paise > maxPaise) return null;

  return paise;
}

/**
 * Returns today's YYYY-MM-DD business date in the given IANA timezone.
 */
export function getBranchTodayDate(timezone?: string | null): string {
  const tz = timezone?.trim() || "Asia/Kolkata";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

/**
 * Parses date inputs reliably.
 */
function toDate(date: string | Date | number): Date {
  if (date instanceof Date) return date;
  if (typeof date === "number") return new Date(date);
  return parseISO(date);
}

/**
 * Formats a date into a clean string (e.g. "31 Jul 2026").
 */
export function formatDate(
  date: string | Date | number | null | undefined,
  formatStr: string = "dd MMM yyyy",
  fallback: string = "—"
): string {
  if (!date) return fallback;
  try {
    const d = toDate(date);
    return isNaN(d.getTime()) ? fallback : format(d, formatStr);
  } catch {
    return fallback;
  }
}

/**
 * Formats a date with time details (e.g. "31 Jul 2026, 04:30 PM").
 */
export function formatDateTime(
  date: string | Date | number | null | undefined,
  formatStr: string = "dd MMM yyyy, hh:mm a",
  fallback: string = "—"
): string {
  return formatDate(date, formatStr, fallback);
}

/**
 * Formats a date as a relative time string (e.g. "3 hours ago", "in 2 days").
 */
export function formatRelativeTime(
  date: string | Date | number | null | undefined,
  fallback: string = "—"
): string {
  if (!date) return fallback;
  try {
    const d = toDate(date);
    if (isNaN(d.getTime())) return fallback;
    return formatDistanceToNow(d, { addSuffix: true });
  } catch {
    return fallback;
  }
}

/**
 * Formats a date/datetime instant according to a specific branch's IANA timeZone (e.g. "Asia/Kolkata", "UTC", "America/New_York").
 * Does NOT rely on browser system timezone or hardcoded values.
 */
export function formatInBranchTimezone(
  date: string | Date | number | null | undefined,
  timeZone: string = "Asia/Kolkata",
  options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  },
  fallback: string = "—"
): string {
  if (!date) return fallback;
  try {
    const d = toDate(date);
    if (isNaN(d.getTime())) return fallback;
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: timeZone || "Asia/Kolkata",
      ...options,
    }).format(d);
  } catch {
    return fallback;
  }
}

/**
 * Capitalizes the first letter of each word in a string.
 */
export function capitalizeWords(str: string): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Masks a phone number showing only the last 2 digits, formatted per project convention (e.g. "••••••42").
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return "••••••";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 2) return "••••••";
  const last2 = digits.slice(-2);
  return `••••••${last2}`;
}



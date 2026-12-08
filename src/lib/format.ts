import Decimal from "decimal.js";

const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

/**
 * Formats a numeric string/number into Indonesian thousand-separated format (e.g., 2.545.780.154,07).
 * Uses Decimal.js to avoid floating-point rounding drift.
 */
export function formatCurrency(
  value: string | number | null | undefined,
  options?: { currency?: string; showCurrency?: boolean }
): string {
  if (value === null || value === undefined || value === "") return "-";

  const dec = new Decimal(value);
  const isNegative = dec.isNegative();
  const absFixed = dec.abs().toFixed(2);
  const [intPart, decPart] = absFixed.split(".");

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const formatted = `${isNegative ? "-" : ""}${formattedInt},${decPart}`;

  if (options?.showCurrency) {
    return `${options.currency ?? "IDR"} ${formatted}`;
  }
  return formatted;
}

/**
 * Formats YYYY-MM-DD into DD-MMM-YY (e.g., 01-Nov-26).
 */
export function formatDateShort(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const year = match[1].slice(-2);
  const monthIdx = Number(match[2]) - 1;
  const day = match[3];
  const monthLabel = MONTH_NAMES_SHORT[monthIdx] ?? match[2];
  return `${day}-${monthLabel}-${year}`;
}

/**
 * Formats period_month & period_year into readable Indonesian label (e.g., "November 2026").
 */
export function formatPeriod(
  month: number | null | undefined,
  year: number | null | undefined
): string {
  if (!month || !year) return "-";
  const monthName = MONTH_NAMES_ID[month - 1] ?? String(month);
  return `${monthName} ${year}`;
}

/**
 * Sanitizes a filename for safe storage paths and download headers.
 */
export function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 120);
}

/**
 * Formats a numeric string (dot decimal) into Indonesian thousand-dot format for input display.
 */
export function formatCurrencyInput(
  raw: string | number | null | undefined
): string {
  if (raw === null || raw === undefined || raw === "") return "";
  const clean = String(raw).replace(".", ",").replace(/[^\d,]/g, "");
  const [intPart, decPart] = clean.split(",");
  const formattedInt = (intPart || "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
}

/**
 * Parses Indonesian thousand-dot input display back into a dot-decimal numeric string.
 */
export function parseCurrencyInput(input: string): string {
  const cleaned = input.replace(/[^\d,]/g, "");
  const [intPart = "", decPart] = cleaned.split(",");
  const normalizedInt =
    intPart.length > 1 ? intPart.replace(/^0+(?=\d)/, "") : intPart;
  return decPart !== undefined
    ? `${normalizedInt || "0"}.${decPart}`
    : normalizedInt;
}

import { TIME_ZONE } from "@/shared/kernel/clock";

// Argentine formats: "1.234", "13/12/26, 16:30".
const LOCALE = "es-AR";

const integerFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0, useGrouping: "always" });
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: "short", timeStyle: "short", hourCycle: "h23", timeZone: TIME_ZONE });

/** A count of units: 1234 → "1.234". */
export function formatUnits(value: number): string {
  return integerFormat.format(value);
}

/** A signed change of units: 5 → "+5", -3 → "−3", 0 → "0". */
export function formatDelta(value: number): string {
  if (value > 0) return `+${formatUnits(value)}`;
  if (value < 0) return `−${formatUnits(-value)}`;
  return "0";
}

/** A moment in the user's time zone: "13/12/26, 16:30". */
export function formatDateTime(value: Date): string {
  return dateTimeFormat.format(value);
}

/** "2026-12-13" → "13/12/2026". */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

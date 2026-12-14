/** The most units one product can hold or move at once: well inside a safe integer and a Postgres int. */
export const MAX_UNITS = 1_000_000;

/**
 * A whole number of units as a person types it ("12", " 3 "). Anything else (a fraction,
 * a sign, letters, an empty value, more than MAX_UNITS) is null.
 */
export function parseUnits(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number.parseInt(text, 10);
  return value <= MAX_UNITS ? value : null;
}

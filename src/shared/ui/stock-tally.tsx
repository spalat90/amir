import { tallySlots } from "./tally";

export type StockTone = "ok" | "low" | "out";

/**
 * Physical stock as bottles on a shelf: full bottles for units in stock, outlines up to the
 * minimum. Decorative: the numeral and the status word next to it carry the value.
 */
export function StockTally({ stock, minStock, tone, size = "sm" }: { stock: number; minStock: number | null; tone: StockTone; size?: "sm" | "lg" }) {
  return (
    <span className={`tally tally-${tone}${size === "lg" ? " tally-lg" : ""}`} aria-hidden="true">
      {tallySlots(stock, minStock).map((slot, i) => (
        <svg key={i} viewBox="0 0 8 12" fill="currentColor" fillOpacity={slot === "full" ? 1 : 0} stroke="currentColor" strokeWidth="0.9">
          <path d="M3 0.5h2v1.6H3z M2.2 2.6h3.6v1H2.2z M1.2 4.2h5.6a0.7 0.7 0 0 1 0.7 0.7v5.9a0.7 0.7 0 0 1-0.7 0.7H1.2a0.7 0.7 0 0 1-0.7-0.7V4.9a0.7 0.7 0 0 1 0.7-0.7z" />
        </svg>
      ))}
    </span>
  );
}

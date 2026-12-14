/** The most bottles a tally draws; the numeral beside it carries the rest. */
export const TALLY_CAP = 10;

export type TallySlot = "full" | "wanted";

/**
 * The shelf as bottles: one full bottle per unit in stock, then outlined bottles up to the minimum
 * (what should be on the shelf), capped at TALLY_CAP. With nothing in stock and no minimum it shows
 * one outlined bottle, so an empty shelf still reads as a shelf.
 */
export function tallySlots(stock: number, minStock: number | null): TallySlot[] {
  const full = Math.min(Math.max(stock, 0), TALLY_CAP);
  const wanted = Math.min(Math.max((minStock ?? 0) - stock, 0), TALLY_CAP - full);
  const slots: TallySlot[] = [...Array<TallySlot>(full).fill("full"), ...Array<TallySlot>(wanted).fill("wanted")];
  return slots.length > 0 ? slots : ["wanted"];
}

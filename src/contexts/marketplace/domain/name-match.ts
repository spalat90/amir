import type { LinkedProductId, Listing, ProductForMatch } from "./listing";

/** Lowercase words without accents or punctuation: "Eau De Parfum 50 Ml" → ["eau", "de", "parfum", "50", "ml"]. */
export function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** What a listing title says about the presentation: "Agua Z Eau De Toilette 100 Ml" → edt, 100. */
export function readPresentation(title: string): { concentration: string | null; sizeMl: number | null } {
  const text = words(title).join(" ");
  const concentration = /\beau de parfum\b|\bedp\b/.test(text)
    ? "edp"
    : /\beau de toilette\b|\bedt\b/.test(text)
      ? "edt"
      : /\beau de cologne\b|\bcologne\b|\bcolonia\b/.test(text)
        ? "cologne"
        : /\bparfum\b|\bextrait\b/.test(text)
          ? "parfum"
          : null;
  const size = /\b(\d{1,4}) ?ml\b/.exec(text);
  return { concentration, sizeMl: size ? Number.parseInt(size[1], 10) : null };
}

const MISMATCH = Number.NEGATIVE_INFINITY;

/**
 * How well a product fits a listing title, or MISMATCH. Every word of the product's name must be in
 * the title; a matching brand, size and concentration add to the score; a different size or
 * concentration rules the product out. Longer names score higher (more specific).
 */
export function fit(title: string, product: ProductForMatch): number {
  const titleWords = new Set(words(title));
  const nameWords = words(product.name);
  if (nameWords.length === 0 || !nameWords.every((w) => titleWords.has(w))) return MISMATCH;

  let score = nameWords.length * 2;
  const brandWords = words(product.brand ?? "");
  if (brandWords.length > 0 && brandWords.every((w) => titleWords.has(w))) score += 2;

  const said = readPresentation(title);
  if (product.sizeMl !== null && said.sizeMl !== null) {
    if (product.sizeMl !== said.sizeMl) return MISMATCH;
    score += 3;
  }
  if (product.concentration !== null && said.concentration !== null) {
    if (product.concentration !== said.concentration) return MISMATCH;
    score += 1;
  }
  return score;
}

/**
 * The product to suggest for each unlinked listing: the one that fits its title best among the
 * products not linked yet. None when nothing fits or two fit equally well. Never links by itself.
 */
export function suggestByName(listings: Listing[], products: ProductForMatch[]): Map<string, ProductForMatch> {
  const linked = new Set(listings.map((l) => l.productId).filter((id): id is LinkedProductId => id !== null));
  const candidates = products.filter((p) => !linked.has(p.id));
  const suggestions = new Map<string, ProductForMatch>();
  for (const listing of listings) {
    if (listing.productId !== null || listing.hasVariations) continue;
    const scored = candidates.map((p) => ({ p, score: fit(listing.title, p) })).filter((c) => c.score !== MISMATCH);
    scored.sort((a, b) => b.score - a.score);
    if (scored.length === 0 || (scored.length > 1 && scored[0].score === scored[1].score)) continue;
    suggestions.set(listing.itemId, scored[0].p);
  }
  return suggestions;
}

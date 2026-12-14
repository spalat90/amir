"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { createProductFromListing, type LinkState, linkListing } from "../link-listing/actions";

/**
 * For an unlinked listing: confirm the suggested perfume with one click, pick another one, or
 * create the perfume from the listing.
 */
export function ListingActions({
  itemId,
  suggestion,
  products,
}: {
  itemId: string;
  suggestion: { id: string; label: string } | null;
  products: { id: string; label: string }[];
}) {
  const [linkState, link, linking] = useActionState<LinkState, FormData>(linkListing.bind(null, itemId), {});
  const [createState, create, creating] = useActionState<LinkState, FormData>(createProductFromListing.bind(null, itemId), {});
  const error = linkState.error ?? createState.error;
  return (
    <div className="stack stack-sm">
      {suggestion && (
        <form action={link} className="cluster">
          <input type="hidden" name="productId" value={suggestion.id} />
          <span className="small">
            ¿Es <strong>{suggestion.label}</strong>?
          </span>
          <Button type="submit" size="sm" pending={linking}>
            Vincular
          </Button>
        </form>
      )}
      {products.length > 0 && (
        <details className="disclosure" open={!suggestion}>
          <summary>{suggestion ? "Es otro perfume" : "Elegir el perfume"}</summary>
          <form action={link} className="cluster">
            <label htmlFor={`product-${itemId}`} className="visually-hidden">
              Perfume para vincular
            </label>
            <select id={`product-${itemId}`} name="productId" defaultValue="" className="input">
              <option value="" disabled>
                Elegí un perfume
              </option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <Button type="submit" variant="secondary" size="sm" pending={linking}>
              Vincular
            </Button>
          </form>
        </details>
      )}
      <details className="disclosure">
        <summary>Crear el perfume desde esta publicación</summary>
        <form action={create} className="cluster">
          <label htmlFor={`stock-${itemId}`} className="visually-hidden">
            Frascos que tenés hoy
          </label>
          <input id={`stock-${itemId}`} name="initialStock" inputMode="numeric" placeholder="Frascos que tenés" className="input" size={14} />
          <Button type="submit" variant="secondary" size="sm" pending={creating}>
            Crear
          </Button>
        </form>
      </details>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

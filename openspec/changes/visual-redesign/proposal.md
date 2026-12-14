# Proposal

## Why

AMIR's interface is the default skeleton inherited from the template: generic grey cards, mono
SKUs, meta strings joined with dots, a top bar. The owner uses it every day to count perfume
bottles and react to Mercado Libre sales. It should read at a glance — how many bottles of each
perfume are on the shelf — and feel like a perfume seller's tool rather than a generic admin.

## What Changes

- A token-based design system: primitive palette, semantic tokens (light and dark), type scale,
  spacing and radius in `src/app/tokens.css`. Every other style uses semantic tokens only.
- Typography: Bodoni Moda (display: wordmark, page titles, the product name on its page) and
  IBM Plex Sans (everything else, tabular figures for counts).
- Shared UI primitives in `src/shared/ui/`: buttons, status badge, page header, empty state,
  field, and the **bottle tally** (stock drawn as bottle silhouettes next to the count).
- A new app shell: a left rail on desktop, a top bar on phones.
- Every screen restyled: sign-in, inventory, product, product form, movements, Mercado Libre,
  settings. Copy cleaned of "A · B · C" strings in favour of labelled values.
- No behaviour changes: same routes, actions, data and tests. This change sets `skip_specs`.

## Capabilities

### New Capabilities
<!-- none: visual only -->

### Modified Capabilities
<!-- none: no requirement changes -->

## Impact

- `src/app/` (layout, globals, new tokens.css), `src/shared/ui/` (new primitives), the `.tsx`
  views of `access`, `inventory` and `marketplace`.
- Fonts from Google via `next/font` (self-hosted at build time); Geist is removed.
- Verification with design-system-ops: `token-compliance` and `accessibility-per-component`.

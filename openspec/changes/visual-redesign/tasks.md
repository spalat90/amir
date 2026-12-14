# Tasks

## 1. Tokens and type

- [x] 1.1 `src/app/tokens.css`: primitives, semantic tokens for light and dark (`prefers-color-scheme`), type scale, spacing, radius, focus. Load Bodoni Moda and IBM Plex Sans through `next/font`, and remove Geist. Verify no hex value appears outside `tokens.css`: `rg -n '#[0-9a-fA-F]{3,8}\b' src -g '*.css' -g '*.tsx' -g '!src/app/tokens.css' -g '!public/**'` finds only SVG fills that use `currentColor`
- [x] 1.2 Rewrite `src/app/globals.css` on semantic tokens only (base, layout, table, form, badge), in `@layer`. Verify `pnpm check` passes

## 2. Shared UI primitives

- [x] 2.1 `src/shared/ui/`: `Button` and `ButtonLink` (primary, secondary, quiet; small), `StatusBadge`, `PageHeader`, `EmptyState` and `Field`. Verify by typecheck and by using them in the screens (section 3)
- [x] 2.2 `StockTally` with its pure layout function (filled, outlined to the minimum, capped at 10). Verify unit tests for 0, below and at the minimum, above 10, and no minimum

## 3. Shell and screens

- [x] 3.1 App shell: the rail on desktop and the top bar on phones, the owner and "Salir" in the rail. Verify screenshots at 1280 and 390 px
- [x] 3.2 Sign-in, inventory (rows with photo, SKU, presentation, tally and status), product page (photo, Bodoni name, large count and tally, stock form, history), product form, and movements. Remove "·" meta strings. Verify screenshots light and dark
- [x] 3.3 Mercado Libre and settings pages restyled with the same primitives. Verify screenshots

## 4. Verification

- [x] 4.1 Run design-system-ops `token-compliance` on `src/` and fix what it finds. Verify the report shows no hardcoded colours, spacing or type outside `tokens.css`
- [x] 4.2 Run design-system-ops `accessibility-per-component` on `Button`, `StatusBadge`, `StockTally` and the stock form, and fix what it finds. Verify the reports pass WCAG 2.2 AA
- [x] 4.3 `pnpm check` passes and every `CLAUDE.md` probe holds; add the token rule to `CLAUDE.md` (colours only from `tokens.css`)

## 5. Follow-up: a softer text face and a real phone layout

- [x] 5.1 Replace IBM Plex Sans with Jost (geometric, Futura-like: the classic fashion pairing with a Didone). Verify the pages render it (computed `font-family`) and `pnpm check` passes
- [x] 5.2 Phone layout (< 56rem): a compact top bar (wordmark and "Salir"), a fixed bottom tab bar with icons and labels for the four sections (safe-area aware), 44 px targets on touch screens, tables stacked as labelled rows, single-column forms, a full-width segmented control, and a compact product header. Verify there is no horizontal scroll at 360 and 390 px on every page, axe shows 0 violations at 390 px, and screenshots look right

## 6. Classic marketplace palette

- [x] 6.1 Typography: Nunito Sans throughout (closest free match to Proxima Nova; replaces Jost and Bodoni Moda). White page. Palette in the style of the owner's sales channel: a yellow bar (`--color-chrome`), blue actions and links (`--azul` #2968C8, darkened from #3483FA so white text reaches 4.5:1), white page, green/orange/red status; light only (dark theme dropped). No third-party logo. Verify contrast ≥ 4.5:1 for text and ≥ 3:1 for control borders, axe clean on desktop and at phone width, and `pnpm check` passes

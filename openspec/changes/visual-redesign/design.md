# Design

## Context

The current UI uses ~30 ad-hoc classes in `src/app/globals.css` with colours defined at the top.
Views live in each context's `features/*/*.tsx`. Brief, subject and audience:

- **Subject:** a perfume seller's back room, with the shelf of bottles they count by hand.
  Perfume's own vernacular is the Didone type of its labels, the colour of the juice in the
  glass, and the bottle silhouette.
- **Audience:** one owner, every day, often between sales, mostly desktop, sometimes a phone.
- **Primary job:** see how many bottles of each perfume remain, and move stock fast.

## Goals / Non-Goals

**Goals:** one memorable element (the bottle tally); everything else quiet. A token system the
code must use (no raw colours outside `tokens.css`). WCAG 2.2 AA: contrast, focus, target size,
status never by colour alone. Responsive to phone width.

**Non-Goals:** new features, a dashboard, Tailwind or a component library dependency.

## Decisions

### Palette: glass and label, not cream and clay

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| porcelana / noche | `#F2F4F5` | `#141822` | page |
| etiqueta | `#FFFFFF` | `#1C2130` | surfaces, rows |
| tinta | `#1E2433` | `#E8EAF0` | text |
| bruma | `#5D6473` | `#A1A8B6` | secondary text |
| ciruela | `#6D2E57` | `#D9A3C8` | accent: actions, links, focus — the colour of an eau de parfum |
| musgo / ámbar / granate | `#2E6A4B` / `#8A5A0B` / `#A3283A` | lighter tints | in stock / low / out |

All semantic pairs are ≥ 4.5:1 for text and ≥ 3:1 for UI.

### Type

- **Bodoni Moda**, the Didone of perfume labels: wordmark, page titles, and the product name on its
  page. Only at 28 px and up, where its hairlines hold.
- **IBM Plex Sans** for everything else. Counts use tabular figures. The SKU is set in Plex with
  tracking, not in a monospace face.
- Scale ratio 1.25: 13 / 14 / 16 / 20 / 25 / 31 / 39 / 49.

### Layout

```
┌──────────┬───────────────────────────────────────────┐
│ AMIR     │ Inventario                 [Agregar]      │
│          │ [Buscar SKU, nombre o marca]  Activos|Arch│
│ Inventa. │ ──────────────────────────────────────────│
│ Movimie. │ [foto] Perfume Y          XY-EDP-50       │
│ Merc.Lib │        Marca X · EDP 50 ml    2 ▮▮▯▯▯ Bajo│
│ Ajustes  │ ──────────────────────────────────────────│
│          │                                           │
│ dueña@…  │                                           │
│ Salir    │                                           │
└──────────┴───────────────────────────────────────────┘
```

- A left rail on desktop (≥ 900 px) and a top bar with a scrolling nav on phones.
- Content is left aligned, max 1120 px. Inventory rows are not a card grid: each row shows the
  photo, name, SKU, presentation and the tally with status.
- Product page:
  - a large photo next to the Bodoni name;
  - the stock as a big numeral plus a full-size tally, with the minimum drawn as a threshold mark;
  - then "Mover stock" and the history.

### The bottle tally (the one bold element)

`StockTally({ stock, min, size })` draws up to 10 bottle silhouettes, filled for bottles on the
shelf and outlined up to the minimum (the "should have" line). Above 10 it shows 10 and the
numeral carries the rest. It is coloured by status, and the numeral and status word are always
present, so colour is never the only signal. It is `aria-hidden`, because the numeral is the
accessible value.

### Restraint

- Hairline borders. No shadows except the focus ring.
- Radius by hierarchy: 4 px controls, 8 px panels, 999 px badges.
- No entrance animations. One transition: the tally fills when stock changes (reduced motion respected).

### Review against generic defaults (what changed after the first draft)

- First draft: warm cream, a serif display and a gold accent ("luxury perfume"). That is the
  cream, serif and clay cluster, and gold on white fails contrast. Changed to a cool porcelain
  page and a plum accent. The serif stays because Didone is perfume's own type.
- Monospace SKUs and "A · B · C" meta strings are template chrome. Replaced with tracked Plex
  and labelled fields.
- I considered stock cards in a grid (the SaaS-card kit) and kept rows, because the job is
  scanning many perfumes.

## Risks / Trade-offs

- [Bodoni at small sizes is fragile] → It is restricted to ≥ 28 px.
- [A new font pair adds weight] → `next/font` subsets Latin and loads only the weights used.

## Revision: classic marketplace palette (supersedes the plum palette and Bodoni/Jost above)

The owner rejected the ivory and gold trial and asked for something classic, in the style of Mercado Libre, where they sell. AMIR takes the palette's shape, not the brand: no logo, the AMIR wordmark stays.

- **Type**: Nunito Sans for everything. The marketplace uses Proxima Nova, a licensed face that is not on Google Fonts; Nunito Sans is its closest free match. (Cormorant Garamond + Inter was tried and dropped.)
- **Colour**: a yellow bar (`#FFF159`, current section `#F5DD00`, text `#333`), a white page with white cards edged by hairlines, `#F5F5F5` for quiet fills (`--color-fill`), blue for actions, links and focus. The brand blue `#3483FA` gives only 3.6:1 under white text, so AMIR uses the darker `#2968C8` (5.4:1). Status: green `#00753A`, orange `#A14B00`, red `#C21F33`, each ≥ 5:1 on its tint. Light only: the dark theme is dropped, like the marketplace, so the page is white whatever the system setting.
- On phones the bar is the top strip, and the bottom tab bar stays white with the current tab in blue.

| Pair | Ratio |
| --- | --- |
| text / white | 17.4 |
| muted / white | 6.4 |
| white / action blue | 5.4 |
| blue link / white | 5.4 |
| bar text / yellow | 10.8 |
| control border / white | 3.4 |

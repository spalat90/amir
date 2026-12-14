# Architecture

Bounded contexts, each hexagonal, each cut into vertical slices.

## Contexts

| Context | Owns | Status |
| --- | --- | --- |
| `access` | sign-in, sign-out, the verified owner of a request | built |
| `inventory` | perfumes (one product per presentation; no SKUs shown), physical stock, stock movements | built |
| `marketplace` | Mercado Libre account, listings, links suggested by name, sales, listing sync | built |

`src/shared/kernel/` is what every context agrees on: `Clock`/`IsoDate`, `Result`, `Id`,
`OwnerId`, `UnitOfWork`. It depends on nothing.

## Anatomy of a context

```
src/contexts/<ctx>/
  domain/            entities, value objects, pure functions, ports.ts (interfaces only)
  features/<slice>/  use-case.ts | query.ts, action.ts ("use server"), *.tsx, *.test.ts
  infrastructure/    adapters implementing domain ports; schema.ts for Drizzle
  testing/           InMemory*/Fake* doubles of this context's ports
  public-api.ts      the only module other contexts may import; no React in it
```

- Domain objects guard their invariants and return `Result` for refused transitions
  (removing more units than there are, moving stock of an archived product).
- Read slices return plain view objects, never domain objects.

## Adding a context

Create `src/contexts/<ctx>/`. ESLint (`eslint.config.mjs → CONTEXTS`) and `drizzle.config.ts →
schemaFilter` read the folder list, so the boundaries and its PostgreSQL schema apply at once.

## Adding a slice

1. Use case in `features/<verb-noun>/use-case.ts`, ports in the constructor, one `execute()` returning a `Result`.
2. Unit test with the context's fakes from `testing/`, one test per spec scenario named `(spec: <scenario>)`.
3. Wire it in `src/server/container.ts → container` (the only place `new Drizzle…` and the like appear).
4. Driving adapter: `action.ts` with `"use server"` that maps each error `kind` to Spanish copy; a page in `src/app/` that composes the slice's components.

## Crossing contexts

- The caller declares what it needs as a port in its own `domain/ports.ts`, and an adapter in its
  `infrastructure/` implements it with the other context's public API (e.g. `marketplace` reading
  products for name matching through `inventory/public-api.ts → findProductsForMatch`).
- Data crosses as plain values, never another context's entities.

## Enforcement

- `eslint.config.mjs`: the domain gets no frameworks or I/O, slices get no `infrastructure/`, and
  no context imports another's files except `public-api` (own files are imported relatively).
- `tests/architecture.test.ts` lints deliberately bad code and expects each rule to fire.
- A test that spans contexts lives in `tests/`, not in a slice.

## The dev server and the container

Turbopack's hot reload can keep serving a stale `src/server/container.ts` after a use case is
added (`container.x is not a function`). After editing `container.ts`, restart `pnpm dev`.

# Next.js 16 in this app

Read `node_modules/next/dist/docs/` before writing Next code (`AGENTS.md`). What this app relies on:

## Pages

- `next.config.ts` turns on `cacheComponents`: nothing is cached unless marked `'use cache'`, and
  request-time reads must be inside `<Suspense>`. Every page that reads the database renders a
  child component that starts with `await connection()`.
- `params` and `searchParams` are Promises; type them with the generated helpers
  `PageProps<"/route">` and `RouteContext<"/route">` (`pnpm typecheck` runs `next typegen` first).
- Pages are thin: they call `container.<useCase>().execute()` and render; logic stays in the slice.
- Add each new section to `NAV` in `src/app/layout.tsx`; the header shows it only with a session (`OwnerMenu`).
- Data pages first check `container.currentOwner()` and redirect to `/ingresar` without one (see `auth.md`).
- `src/proxy.ts` is Next 16's middleware (renamed); it runs on Node by default. `next.config.ts` redirects `/` to `/inventario`.

## Mutations

- Server Actions live in the slice (`features/*/action.ts`, `"use server"`) and call the container.
  They end with `refresh()` from `next/cache` (stay on the page) or `redirect()` (move on).
- Forms use `useActionState`; an action that fails returns what the user typed so the form re-seeds it:
  `src/contexts/access/features/sign-in/action.ts → SignInState.email`.
- Every action starts with `container.currentOwner()`; signed out, it redirects to `/ingresar`.

## Dev server

- After editing `src/server/container.ts`, restart `pnpm dev` (see `architecture.md`).
- `next dev` rewrites the managed block in `AGENTS.md`; commit it as is.

# Testing

## Layout

- `vitest.config.mts` has two projects. `unit`: every `*.test.ts` under `src/` and `tests/`, no
  database. `integration`: every `*.integration.test.ts`, against `TEST_DATABASE_URL`
  (`tests/integration-setup.ts` points `DATABASE_URL` at it), migrated by `tests/global-setup.ts`,
  files one at a time.
- `amir_test` lives in the local Supabase Postgres (`supabase start` must be up); `tests/global-setup.ts`
  creates it, adds the `auth` stub (`auth.users`, `auth.uid()`) and migrates. Dev data is never touched.
- `tests/owners.ts → asTestOwner()` inserts an `auth.users` row and runs work through the app's
  `asOwner`, so RLS is exercised for real.
- Tests sit next to what they test. Integration tests that need the privileged connection (`closeDb`, `asTestOwner`) or wire slices to adapters live in `tests/` (`tests/inventory-repositories.integration.test.ts`, `tests/change-stock.integration.test.ts`): ESLint keeps `@/server/db` out of `src/contexts/`.
- Concurrency is tested for real: `tests/change-stock.integration.test.ts → slowLock` holds the row lock so a second transaction must queue.
- `server-only` is aliased to `tests/server-only-stub.ts` so adapters import in plain Node.

## Doubles

- No mocking library (`vi.mock`, `vi.fn`, `vi.spyOn` → 0 hits). Each context ships fakes of its own
  ports in `testing/` (`InMemoryProductRepository`, `FakeMercadoLibre`…).
- In-memory repositories return copies, like a real one: a change counts only once saved.
- An in-memory unit of work rolls back on a throw, like the Drizzle transaction it stands in for.
- HTTP adapters take a `fetch`; tests pass one that answers from a table of fixed responses.

## Conventions

- One test per spec scenario, named with `(spec: <scenario>)` so the contract is traceable.
- Time is a `FixedClock` (`src/shared/kernel/clock.ts`); `advance(ms)` moves it.
- Integration tests call `resetDatabase` (`tests/db.ts`) in `beforeEach` and `closeDb` in `afterAll`.
- Concurrency rules (two adjustments at once never lose a movement) need an integration test.
- Not covered by tests: async Server Components (Vitest cannot render them); check UI flows in the browser.

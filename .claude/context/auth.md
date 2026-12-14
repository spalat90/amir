# Auth and the session

Supabase Auth, email and password, sessions in cookies through `@supabase/ssr`. Spec:
`openspec/changes/inventory-mvp/specs/owner-auth/spec.md` (later `openspec/specs/owner-auth/`).

## Pieces

| Piece | Role |
| --- | --- |
| `src/server/supabase.ts → createSupabase` | A server client over `cookies()`, one per request. Writing cookies fails silently in Server Components; the proxy refreshes there. |
| `src/proxy.ts` | Refreshes the session cookie (`getClaims()` writes new cookies through `setAll`) and redirects: no session → `/ingresar?volver=<path>`, session on `/ingresar` → `/inventario`. Optimistic only. |
| `src/contexts/access/infrastructure/supabase-auth.ts → SupabaseAuth` | `signIn` (`signInWithPassword`, any 400 is `invalid-credentials`), `signOut` (local scope), `currentOwner` (verified `getClaims()`, role `authenticated`). |
| `container.currentOwner()` | `Result<Owner, signed-out>`; React `cache()` shares one adapter per request. |
| `src/contexts/access/domain/return-path.ts → safeReturnPath` | `volver` accepts only same-site paths; anything else goes to `/inventario`. |

## Rules

- Authorize where data is touched: every data page component and every Server Action calls
  `container.currentOwner()` and passes `owner.id` to `asOwner` (see `data.md`). The proxy is not a gate.
- A component that checks the session renders inside `<Suspense>` and starts with
  `await connection()`, or Cache Components fails the prerender (`blocking-prerender-current-time`):
  `src/contexts/access/features/current-owner/owner-menu.tsx`.
- Sign-in errors never say whether the email or the password was wrong.
- No public sign-up and no browser Supabase client.

## Locally

- `pnpm exec supabase start`; Studio at `http://127.0.0.1:54323` → Authentication → Add user, or the
  admin API with the local secret key (`pnpm exec supabase status -o json → SECRET_KEY`).
- Emails (if any) land in Mailpit at `http://127.0.0.1:54324`.

## Production

- In the Supabase project: Authentication → Sign In / Providers → turn off "Allow new users to sign up";
  URL Configuration → Site URL = the Vercel URL. Create the owner under Authentication → Users.
- Vercel needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (Project Settings → API Keys → publishable). No secret or service-role key is used.

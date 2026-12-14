# AMIR

Stock manager for a perfume seller on Mercado Libre: products (one per presentation, with its
listing's photo; no SKUs needed), physical stock, and an auditable history of every stock movement.
Linked to Mercado Libre, where each perfume is listed with one unit: a sale takes a bottle off the
physical stock and puts the listing back to one unit while bottles remain (paused at zero).

Next.js 16 on Vercel, TypeScript, Supabase (PostgreSQL 17, Auth, Row Level Security) with Drizzle.
Bounded contexts, hexagonal, vertical slices; business rules live in the domain. The plan and the
behaviour contract live in `openspec/` (`openspec/changes/` while in flight, `openspec/specs/` once archived).

## Local setup

Needs Docker running (the Supabase CLI starts its containers).

```bash
pnpm install
pnpm exec supabase start      # Postgres 54322, API 54321, Studio http://127.0.0.1:54323
cp .env.example .env          # the local defaults `supabase status` prints
pnpm db:migrate
pnpm dev                      # http://localhost:3000
```

Sign-up is off. Create your user in Studio (Authentication → Users → Add user, with
"Auto Confirm User") and sign in at `/ingresar`.

### Mercado Libre locally

Without a Mercado Libre app, try it with a simulated one: add to `.env`

```bash
TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)   # paste the value
MELI_FAKE=1
```

then `/ajustes` → "Conectar Mercado Libre", and "Simular venta" on `/integraciones`.

With the real app (see below), set `MELI_CLIENT_ID`, `MELI_CLIENT_SECRET`,
`MELI_REDIRECT_URI=https://localhost:3000/api/meli/callback` and `TOKEN_ENCRYPTION_KEY`, remove
`MELI_FAKE`, and run `pnpm dev:https`. Mercado Libre requires HTTPS, and mkcert asks for your
macOS password the first time.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | The app with hot reload (polls Mercado Libre every 5 minutes when connected) |
| `pnpm dev:https` | The same over HTTPS, for Mercado Libre's OAuth |
| `pnpm check` | Typecheck, ESLint (including the architecture rules) and every test |
| `pnpm test:unit` / `pnpm test:integration` | One half of the suite; integration needs `supabase start` (it creates `amir_test`) |
| `pnpm db:generate --name <x>` / `pnpm db:migrate` | Create / apply a migration from the Drizzle schemas |
| `pnpm exec supabase start` / `stop` / `status` | The local Supabase stack |
| `pnpm data:clear` | Wipe the app's tables (not the users) |

## Production: Supabase + Vercel

### 1. Supabase project

1. Create a project at supabase.com. São Paulo (`sa-east-1`) is the closest region to Argentina.
2. **Authentication → Sign In / Providers**: turn off *Allow new users to sign up*. Keep Email on.
3. **Authentication → Users → Add user**: the owner's email and password, *Auto Confirm User* on.
4. **Connect** (top bar) gives two connection strings:
   - **Direct / session** (port `5432`): for migrations from your machine.
   - **Transaction pooler** (port `6543`): for the app on Vercel.
5. Apply the schema from your machine:
   ```bash
   DATABASE_URL='postgresql://postgres.<ref>:<password>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres' pnpm db:migrate
   ```
6. **Project Settings → API Keys**: copy the project URL and the **publishable** key.
   No secret or service-role key is used anywhere.

### 2. Vercel project

1. Import the Git repository in Vercel (framework preset: Next.js; nothing else to configure),
   or from this folder: `pnpm dlx vercel link`.
2. **Settings → Environment Variables** (Production and Preview):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | the **transaction pooler** string (port `6543`) |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |

3. Nothing else to set by hand: `vercel.json` pins the functions next to the database (`iad1`,
   Washington, for this project's `us-east-1`; `gru1` for a `sa-east-1` one), and installs with the pnpm version in `package.json` (`corepack enable`).
4. Deploy (`git push`, or `pnpm dlx vercel --prod`).
5. Back in Supabase, **Authentication → URL Configuration → Site URL**: the Vercel URL.

### 3. Check it

- Without a session, any page redirects to `/ingresar`.
- Sign in, create a product with stock, move it, and see the movement in its history.
- A second user (create one, try it, delete it) sees none of the first user's products.

### 4. Mercado Libre

1. Create the app at https://developers.mercadolibre.com.ar/devcenter. Approval can take up to 3
   business days. Configure it with:
   - scopes Read, Write and Offline access;
   - PKCE on;
   - redirect URIs `https://localhost:3000/api/meli/callback` and `https://<your-app>.vercel.app/api/meli/callback`;
   - notifications URL `https://<your-app>.vercel.app/api/meli/notificaciones`, topic `orders_v2`.
2. Add to Vercel's environment variables:
   - `MELI_CLIENT_ID`, `MELI_CLIENT_SECRET`;
   - `MELI_REDIRECT_URI` (the Vercel callback);
   - `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`; never change it once connected);
   - `CRON_SECRET` (16+ random characters).
3. Poll every 5 minutes as a backup to the webhook (Vercel's Hobby cron runs only daily). In
   Supabase → SQL editor:
   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select cron.schedule('amir-meli-sync', '*/5 * * * *', $$
     select net.http_post(
       url := 'https://<your-app>.vercel.app/api/meli/sync',
       headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
     );
   $$);
   ```
4. In AMIR: `/ajustes` → "Conectar Mercado Libre", then confirm the suggested link of each listing on `/integraciones`.

Migrations are additive; to roll a deploy back, promote the previous deployment in Vercel.

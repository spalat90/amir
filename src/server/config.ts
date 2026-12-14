import { z } from "zod";

/** The Mercado Libre application: all four values, or none (then the integration is off). */
const MeliSchema = z.object({
  clientId: z.string(),
  clientSecret: z.string(),
  redirectUri: z.url({ error: "MELI_REDIRECT_URI must be a URL" }).refine((u) => u.startsWith("https://"), {
    error: "MELI_REDIRECT_URI must use https (Mercado Libre requires it)",
  }),
  /** AES-256 key for the stored tokens: 32 bytes, base64. */
  tokenKey: z.base64({ error: "TOKEN_ENCRYPTION_KEY must be base64" }).refine((k) => Buffer.from(k, "base64").length === 32, {
    error: "TOKEN_ENCRYPTION_KEY must be 32 bytes (openssl rand -base64 32)",
  }),
});

const ConfigSchema = z.object({
  /** Server-only. Locally the Supabase Postgres; on Vercel the transaction pooler (port 6543). */
  databaseUrl: z.string({ error: "DATABASE_URL is required" }),
  /** The Supabase project URL (`supabase start` prints it as API_URL). */
  supabaseUrl: z.url({ error: "NEXT_PUBLIC_SUPABASE_URL is required and must be a URL" }),
  /** The publishable (anon) key: safe to expose, RLS guards the data. */
  supabasePublishableKey: z.string({ error: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required" }),
  meli: MeliSchema.nullable(),
  /** Dev only: a fake Mercado Libre in memory instead of the real one. */
  meliFake: z.boolean(),
  /** Bearer secret for /api/meli/sync (the deployed poller). */
  cronSecret: z.string().min(16, { error: "CRON_SECRET must be at least 16 characters" }).optional(),
  /** "development" | "production" | "test". */
  nodeEnv: z.string(),
});

export type Config = z.infer<typeof ConfigSchema>;
export type MeliConfig = NonNullable<Config["meli"]>;

type Env = Record<string, string | undefined>;

const MELI_VARS = ["MELI_CLIENT_ID", "MELI_CLIENT_SECRET", "MELI_REDIRECT_URI", "TOKEN_ENCRYPTION_KEY"] as const;

/** Validates the environment. An empty value counts as unset. */
export function loadConfig(env: Env): Config {
  const blankToUndefined = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);
  const nodeEnv = blankToUndefined(env.NODE_ENV) ?? "development";
  const meliFake = blankToUndefined(env.MELI_FAKE) === "1";
  const present = MELI_VARS.filter((name) => blankToUndefined(env[name]));
  const problems: string[] = [];

  if (present.length > 0 && present.length < MELI_VARS.length && !meliFake) {
    const missing = MELI_VARS.filter((name) => !present.includes(name));
    problems.push(`Mercado Libre is half configured: set ${missing.join(", ")} too, or none of them`);
  }
  if (meliFake && nodeEnv === "production") problems.push("MELI_FAKE is for development only");

  const fakeDefaults = meliFake
    ? { clientId: "fake", clientSecret: "fake", redirectUri: "https://localhost:3000/api/meli/callback" }
    : {};
  const meliInput =
    present.length === MELI_VARS.length || (meliFake && blankToUndefined(env.TOKEN_ENCRYPTION_KEY))
      ? {
          ...fakeDefaults,
          ...(blankToUndefined(env.MELI_CLIENT_ID) && { clientId: blankToUndefined(env.MELI_CLIENT_ID) }),
          ...(blankToUndefined(env.MELI_CLIENT_SECRET) && { clientSecret: blankToUndefined(env.MELI_CLIENT_SECRET) }),
          ...(blankToUndefined(env.MELI_REDIRECT_URI) && { redirectUri: blankToUndefined(env.MELI_REDIRECT_URI) }),
          tokenKey: blankToUndefined(env.TOKEN_ENCRYPTION_KEY),
        }
      : null;
  if (meliFake && !meliInput) problems.push("MELI_FAKE needs TOKEN_ENCRYPTION_KEY");

  const parsed = ConfigSchema.safeParse({
    databaseUrl: blankToUndefined(env.DATABASE_URL),
    supabaseUrl: blankToUndefined(env.NEXT_PUBLIC_SUPABASE_URL),
    supabasePublishableKey: blankToUndefined(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    meli: meliInput,
    meliFake,
    cronSecret: blankToUndefined(env.CRON_SECRET),
    nodeEnv,
  });
  if (!parsed.success) problems.push(...parsed.error.issues.map((issue) => issue.message));
  if (problems.length > 0) throw new Error(`Invalid configuration: ${problems.join("; ")}`);
  return parsed.data!;
}

let cached: Config | undefined;

/** The configuration of this process, read once from process.env. */
export function getConfig(): Config {
  cached ??= loadConfig(process.env);
  return cached;
}

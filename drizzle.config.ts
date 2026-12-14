import { readdirSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";

try {
  loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

/** One PostgreSQL schema per bounded context, named after its folder in src/contexts/. */
const CONTEXTS = readdirSync("src/contexts", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/contexts/*/infrastructure/schema.ts",
  out: "./db/migrations",
  schemaFilter: CONTEXTS,
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});

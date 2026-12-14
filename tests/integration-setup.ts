import { loadEnvFile } from "node:process";

// Integration tests run against the test database, never the app's.
try {
  loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}
if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required for integration tests (see .env.example)");
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

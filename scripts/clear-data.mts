/**
 * Empties every table of the app (every context schema), to start over.
 *   pnpm data:clear
 */
import { loadEnvFile } from "node:process";

loadEnvFile(".env");

const { resetDatabase } = await import("../tests/db");
const { closeDb } = await import("../src/server/db");

await resetDatabase();
await closeDb();
console.log("Cleared.");

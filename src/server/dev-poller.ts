import "server-only";
import { getConfig } from "./config";
import { pollAllAccounts } from "./meli-jobs";

const EVERY_MS = 5 * 60_000;

/** Locally, look for Mercado Libre sales every 5 minutes while `pnpm dev` runs. Once per process. */
export function startDevPoller(): void {
  const config = getConfig();
  if (config.nodeEnv !== "development" || !config.meli) return;
  const holder = globalThis as { __amirDevPoller?: ReturnType<typeof setInterval> };
  if (holder.__amirDevPoller) return;
  holder.__amirDevPoller = setInterval(() => {
    pollAllAccounts().catch((error: unknown) => console.error("[meli] poll failed", error));
  }, EVERY_MS);
}

/** Runs once when the server starts: in development, the Mercado Libre poller. */
export async function register() {
  // Next needs this literal comparison to drop the Node-only code from the Edge bundle, so this is
  // the one read of process.env outside src/server/config.ts.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startDevPoller } = await import("./server/dev-poller");
    startDevPoller();
  }
}

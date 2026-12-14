import { type NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/server/config";
import { pollAllAccounts } from "@/server/meli-jobs";
import { authorizedCron } from "@/server/meli-routes";

/** The deployed poller: Supabase pg_cron (or a Vercel cron) calls this with Bearer CRON_SECRET. */
async function sync(request: NextRequest) {
  if (!authorizedCron(request.headers.get("authorization"), getConfig().cronSecret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!getConfig().meli) return NextResponse.json({ owners: 0, applied: 0, failed: 0 });
  return NextResponse.json(await pollAllAccounts());
}

export const GET = sync;
export const POST = sync;

import { memberIdOf, signedInMember, unauthorized } from "@/lib/auth";
import { mongoConfigured } from "@/lib/db";
import { zohoConfigured } from "@/lib/zoho";
import { forceSync, syncIfDue, syncStatus } from "@/lib/zohoSync";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // a full check (9 am / 2 pm) takes about a minute

// The sidebar's sync panel. GET = heartbeat (each minute): runs the live sync if it's due (a minute since the last, paced
// to the daily limit), then reports last / next sync.
// POST = "Sync now" (at most once a minute for everyone together; a quick sync, or a full check — deletions too — with
// ?full=1 unless one ran in the last 10 minutes). The sync log records whose page started it.
export async function GET(request: Request) {
  if (!memberIdOf(request)) return unauthorized();
  if (!zohoConfigured() || !mongoConfigured()) return Response.json({ enabled: false });
  try {
    await syncIfDue(async () => (await signedInMember(request))?.name);
    return Response.json({ enabled: true, ...(await syncStatus()) });
  } catch (e) {
    return Response.json({ enabled: true, error: e instanceof Error ? e.message : "Sync failed" }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!memberIdOf(request)) return unauthorized();
  if (!zohoConfigured() || !mongoConfigured()) return Response.json({ enabled: false });
  try {
    // A quick sync; the full check (every document) only with ?full=1 (the sync log's "Full check" link).
    const ran = await forceSync((await signedInMember(request))?.name, new URL(request.url).searchParams.get("full") === "1");
    return Response.json({ enabled: true, ran: Boolean(ran), full: ran === "full", ...(await syncStatus()) });
  } catch (e) {
    return Response.json({ enabled: true, error: e instanceof Error ? e.message : "Sync failed" }, { status: 502 });
  }
}

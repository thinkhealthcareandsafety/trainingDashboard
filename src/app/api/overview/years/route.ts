import { signedInMember, unauthorized } from "@/lib/auth";
import { copyTables, dataState } from "@/lib/analytics/source";
import { PEOPLE, type PersonKey } from "@/lib/overviewMath";
import { type YearsData, yearsData } from "@/lib/overviewYears";
import { canSee, overviewSelf } from "@/lib/roles";

export const dynamic = "force-dynamic";

/*
 * The Overview's years since 2021 and their months (owner, 1 Dec), from the Zoho Analytics copy.
 *  GET ?who=all|sumit|ashish|pranjal — "1 / Self" (Pranjal) gets only his own.
 * Worked out once per copy refresh and person (Vercel CPU, 30 Nov).
 */
const kept = new Map<string, YearsData>();

export async function GET(request: Request) {
  const me = await signedInMember(request);
  if (!me) return unauthorized();
  if (!canSee(me, "overview")) return Response.json({ error: "The Overview isn't on your account" }, { status: 403 });
  const asked = PEOPLE.find((p) => p.key === new URL(request.url).searchParams.get("who"))?.key ?? "all";
  const who = (overviewSelf(me) as PersonKey | null) ?? asked;
  try {
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const s = await dataState();
    const key = `${s.refreshedAt ?? ""}|${today}|${who}`;
    let d = kept.get(key);
    if (!d) {
      d = yearsData(await copyTables(s), who, today);
      if (kept.size > 20) kept.clear();
      kept.set(key, d);
    }
    return Response.json({ ...d, who, refreshedAt: s.refreshedAt ?? null }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Couldn't read the figures" }, { status: 502 });
  }
}

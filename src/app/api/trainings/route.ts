import { ROUTE_PIECES, isWarmCall, warmUp } from "@/lib/warm";
import { memberIdOf, unauthorized } from "@/lib/auth";
import { zohoConfigured } from "@/lib/zoho";
import { trainingsAnswer } from "@/lib/trainingsAnswer";
import { generateMockPipeline, generateMockTrainings } from "@/lib/mock-data";
import type { TrainingsResponse } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Overview's data and the boards' trainings (lib/trainingsAnswer.ts: kept, saved for every server, or built).
export async function GET(request: Request) {
  if (isWarmCall(request)) return Response.json(await warmUp(ROUTE_PIECES.trainings)); // keep-warm (warm.ts): before sign-in
  if (!memberIdOf(request)) return unauthorized();
  if (!zohoConfigured()) {
    return Response.json({
      source: "mock",
      syncedAt: new Date().toISOString(),
      trainings: generateMockTrainings(),
      pipeline: generateMockPipeline(),
    } satisfies TrainingsResponse);
  }
  try {
    const { body, status } = await trainingsAnswer(new URL(request.url).searchParams.get("refresh") === "1");
    return Response.json(body, status ? { status } : undefined);
  } catch (e) {
    const error = e instanceof Error ? e.message : "Zoho sync failed";
    return Response.json({ source: "zoho", syncedAt: new Date().toISOString(), trainings: [], pipeline: [], error } satisfies TrainingsResponse, { status: 502 });
  }
}

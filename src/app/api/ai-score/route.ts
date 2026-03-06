import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase";
import { sonnetScore } from "@/lib/ai-engine";
import { checkRateLimit, recordUsage } from "@/lib/rate-limiter";
import { validateRequest, safeError, isValidUUID } from "@/lib/auth";

export async function POST(request: Request) {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  const limit = await checkRateLimit("anthropic-sonnet");
  if (!limit.allowed) {
    return NextResponse.json({ error: limit.reason, rateLimited: true }, { status: 429 });
  }

  try {
    const { advisorId } = await request.json();
    if (!advisorId || !isValidUUID(advisorId)) {
      return NextResponse.json({ error: "Valid advisor ID required" }, { status: 400 });
    }

    const supabase = getSupabaseServer();
    const { data: advisor, error } = await supabase
      .from("advisors").select("*").eq("id", advisorId).single();
    if (error || !advisor) return NextResponse.json({ error: "Advisor not found" }, { status: 404 });

    const result = await sonnetScore(advisor);
    await recordUsage("anthropic-sonnet");

    if (result.success) {
      const shouldHide = result.verdict === "NOT A FIT" && result.confidence === "high";

      await supabase.from("advisors").update({
        ai_score: result.score, ai_confidence: result.confidence,
        ai_verdict: result.verdict, ai_reasoning: result.reasoning,
        ai_signals: result.signals || [], ai_outreach: result.outreach,
        ai_anti_signals: result.antiSignals, ai_client_note: result.clientNote,
        hidden: shouldHide,
      }).eq("id", advisorId);

      return NextResponse.json({ success: true, score: result.score, verdict: result.verdict, hidden: shouldHide, ...result });
    }

    return NextResponse.json({ success: false, error: "Scoring returned no result" }, { status: 500 });
  } catch (err) {
    return safeError(err, "AI scoring");
  }
}

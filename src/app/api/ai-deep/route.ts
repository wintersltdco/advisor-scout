import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase";
import { opusDeepAnalysis } from "@/lib/ai-engine";
import { checkRateLimit, recordUsage } from "@/lib/rate-limiter";
import { validateRequest, safeError, isValidUUID } from "@/lib/auth";

export async function POST(request: Request) {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  const limit = await checkRateLimit("anthropic-opus");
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

    const analysis = await opusDeepAnalysis(advisor);
    await recordUsage("anthropic-opus");

    await supabase.from("advisors").update({
      opus_analysis: analysis, opus_analyzed_at: new Date().toISOString(),
    }).eq("id", advisorId);

    return NextResponse.json({ success: true, analysis });
  } catch (err) {
    return safeError(err, "Opus analysis");
  }
}

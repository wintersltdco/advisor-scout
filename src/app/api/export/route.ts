import { validateRequest, safeError, validateWebhookUrl } from "@/lib/auth";
// ═══════════════════════════════════════════════════
// GET /api/export?searchId=xxx&format=csv|json|crm
// POST /api/export — Push to CRM webhook
// ═══════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { exportSearchToCSV, exportSearchToJSON, pushToCRM, toCRMFormat } from "@/lib/crm-bridge";
import { getSupabaseServer } from "@/lib/supabase";
import type { Advisor } from "@/lib/types";

export async function GET(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;
  const { searchParams } = new URL(request.url);
  const searchId = searchParams.get("searchId");
  const format = searchParams.get("format") || "csv";

  if (!searchId) return NextResponse.json({ error: "searchId required" }, { status: 400 });

  try {
    if (format === "csv") {
      const csv = await exportSearchToCSV(searchId);
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename=advisor-scout-${searchId.slice(0, 8)}-${Date.now()}.csv`,
        },
      });
    }

    if (format === "json") {
      const data = await exportSearchToJSON(searchId);
      return NextResponse.json(data);
    }

    if (format === "crm") {
      const data = await exportSearchToJSON(searchId);
      const crmData = data.map(toCRMFormat);
      return NextResponse.json(crmData);
    }

    return NextResponse.json({ error: "Invalid format. Use csv, json, or crm" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: "Operation failed" }, { status: 500 });
  }
}

// Push to external CRM via webhook
export async function POST(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;
  try {
    const { searchId, webhookUrl, minScore, tiers } = await request.json();

    const safeWebhookUrl = validateWebhookUrl(webhookUrl);
    if (!searchId || !safeWebhookUrl) {
      return NextResponse.json({ error: "searchId and webhookUrl required" }, { status: 400 });
    }

    const supabase = getSupabaseServer();
    const { data: advisors } = await supabase
      .from("advisors")
      .select("*")
      .eq("search_id", searchId)
      .eq("hidden", false);

    if (!advisors?.length) {
      return NextResponse.json({ error: "No advisors found for this search" }, { status: 404 });
    }

    const result = await pushToCRM(advisors as Advisor[], safeWebhookUrl!, { minScore, tiersOnly: tiers });
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: "Operation failed" }, { status: 500 });
  }
}

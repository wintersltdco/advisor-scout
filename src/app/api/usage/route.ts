import { validateRequest } from "@/lib/auth";
// ═══════════════════════════════════════════════════
// GET /api/usage — Get current API usage and rate limit status
// POST /api/usage — Reset usage for a service (admin)
// ═══════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { getAllUsage } from "@/lib/rate-limiter";

export async function GET(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;
  try {
    const usage = await getAllUsage();
    return NextResponse.json(usage);
  } catch (err: any) {
    return NextResponse.json({ error: "Operation failed" }, { status: 500 });
  }
}

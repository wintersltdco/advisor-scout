import { validateRequest } from "@/lib/auth";
// GET /api/searches — List saved searches
import { NextResponse } from "next/server";
import { getSavedSearches } from "@/lib/crm-bridge";

export async function GET(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;
  try {
    const searches = await getSavedSearches();
    return NextResponse.json(searches);
  } catch (err: any) {
    return NextResponse.json({ error: "Operation failed" }, { status: 500 });
  }
}

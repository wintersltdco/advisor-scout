import { validateRequest, safeError, isValidUUID } from "@/lib/auth";
import type { Advisor, SearchRequest } from "@/lib/types";
// GET /api/advisor?id=xxx — Get single advisor detail
// PATCH /api/advisor — Update advisor (star, hide, notes)
import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase";

export async function GET(request: Request) {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("advisors")
    .select("*")
    .eq("id", id)
    .single();

  if (error) return NextResponse.json({ error: "Advisor not found" }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(request: Request) {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;
  const body = await request.json();
  const { id, ...updates } = body;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const supabase = getSupabaseServer();
  const allowed = ["starred", "hidden", "notes"];
  const filtered = {};
  for (const key of allowed) {
    if (key in updates) filtered[key] = updates[key];
  }

  const { error } = await supabase
    .from("advisors")
    .update(filtered)
    .eq("id", id);

  if (error) return NextResponse.json({ error: "Update failed" }, { status: 500 });
  return NextResponse.json({ success: true });
}

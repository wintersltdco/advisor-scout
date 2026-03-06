// ═══════════════════════════════════════════════════
// GET /api/lists — Get all lists with counts
// POST /api/lists — Create new list or add advisors to existing list
// PATCH /api/lists — Update list name or remove advisors
// DELETE /api/lists — Delete a list
// ═══════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/storage/supabase";
import { validateRequest, safeError, isValidUUID } from "@/lib/auth";

export async function GET(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  try {
    const supabase = getSupabaseServer();
    const { searchParams } = new URL(request.url);
    const listId = searchParams.get("id");

    // Get single list with its advisors
    if (listId) {
      if (!isValidUUID(listId)) return NextResponse.json({ error: "Invalid list ID" }, { status: 400 });

      const { data: list } = await supabase
        .from("lists")
        .select("*")
        .eq("id", listId)
        .single();

      if (!list) return NextResponse.json({ error: "List not found" }, { status: 404 });

      const { data: items } = await supabase
        .from("list_items")
        .select("*, advisors(*)")
        .eq("list_id", listId)
        .order("added_at", { ascending: false });

      return NextResponse.json({ ...list, items: items || [] });
    }

    // Get all lists with counts
    const { data: lists } = await supabase
      .from("lists")
      .select("*, list_items(count)")
      .order("updated_at", { ascending: false });

    return NextResponse.json(lists || []);
  } catch (err) {
    return safeError(err, "Lists fetch");
  }
}

export async function POST(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  try {
    const body = await request.json();
    const supabase = getSupabaseServer();

    // Create new list
    if (body.action === "create") {
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : null;
      if (!name) return NextResponse.json({ error: "List name required" }, { status: 400 });

      const { data: list, error } = await supabase
        .from("lists")
        .insert({
          name,
          description: typeof body.description === "string" ? body.description.trim().slice(0, 500) : null,
          color: typeof body.color === "string" ? body.color.slice(0, 7) : "#38bdf8",
        })
        .select()
        .single();

      if (error) throw error;
      return NextResponse.json(list);
    }

    // Add advisors to a list
    if (body.action === "add") {
      const listId = body.listId;
      const advisorIds: string[] = Array.isArray(body.advisorIds) ? body.advisorIds.filter(isValidUUID) : [];

      if (!listId || !isValidUUID(listId)) return NextResponse.json({ error: "Valid list ID required" }, { status: 400 });
      if (!advisorIds.length) return NextResponse.json({ error: "At least one advisor ID required" }, { status: 400 });

      // Get advisor details for snapshot
      const { data: advisors } = await supabase
        .from("advisors")
        .select("id, name, firm_name, crd_number, reg_type, ai_score, kw_pre_score, ai_verdict, city, state")
        .in("id", advisorIds);

      if (!advisors?.length) return NextResponse.json({ error: "No valid advisors found" }, { status: 404 });

      const items = advisors.map(a => ({
        list_id: listId,
        advisor_id: a.id,
        advisor_snapshot: {
          name: a.name,
          firm: a.firm_name,
          crd: a.crd_number,
          reg: a.reg_type,
          score: a.ai_score || a.kw_pre_score,
          verdict: a.ai_verdict,
          city: a.city,
          state: a.state,
        },
      }));

      const { error } = await supabase
        .from("list_items")
        .upsert(items, { onConflict: "list_id,advisor_id" });

      if (error) throw error;

      // Update list timestamp
      await supabase.from("lists").update({ updated_at: new Date().toISOString() }).eq("id", listId);

      return NextResponse.json({ added: items.length });
    }

    return NextResponse.json({ error: "Invalid action. Use 'create' or 'add'" }, { status: 400 });
  } catch (err) {
    return safeError(err, "Lists operation");
  }
}

export async function PATCH(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  try {
    const body = await request.json();
    const supabase = getSupabaseServer();

    // Rename list
    if (body.action === "rename") {
      if (!body.listId || !isValidUUID(body.listId)) return NextResponse.json({ error: "Valid list ID required" }, { status: 400 });
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : null;
      if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });

      await supabase.from("lists").update({ name, updated_at: new Date().toISOString() }).eq("id", body.listId);
      return NextResponse.json({ success: true });
    }

    // Remove advisor from list
    if (body.action === "remove") {
      if (!body.listId || !isValidUUID(body.listId)) return NextResponse.json({ error: "Valid list ID required" }, { status: 400 });
      if (!body.advisorId || !isValidUUID(body.advisorId)) return NextResponse.json({ error: "Valid advisor ID required" }, { status: 400 });

      await supabase.from("list_items").delete().eq("list_id", body.listId).eq("advisor_id", body.advisorId);
      await supabase.from("lists").update({ updated_at: new Date().toISOString() }).eq("id", body.listId);
      return NextResponse.json({ success: true });
    }

    // Add notes to a list item
    if (body.action === "note") {
      if (!body.listId || !body.advisorId) return NextResponse.json({ error: "IDs required" }, { status: 400 });
      const notes = typeof body.notes === "string" ? body.notes.slice(0, 2000) : null;

      await supabase.from("list_items").update({ notes }).eq("list_id", body.listId).eq("advisor_id", body.advisorId);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return safeError(err, "Lists update");
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  try {
    const { searchParams } = new URL(request.url);
    const listId = searchParams.get("id");
    if (!listId || !isValidUUID(listId)) return NextResponse.json({ error: "Valid list ID required" }, { status: 400 });

    const supabase = getSupabaseServer();
    // Items cascade-delete via FK
    await supabase.from("lists").delete().eq("id", listId);
    return NextResponse.json({ success: true });
  } catch (err) {
    return safeError(err, "Lists delete");
  }
}

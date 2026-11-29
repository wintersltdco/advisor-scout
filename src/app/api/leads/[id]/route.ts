import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { savedLeads } from "@/lib/db/schema";
import { rowToSavedLead } from "@/lib/db/helpers";
import { eq } from "drizzle-orm";
import { requireApiSession } from "@/lib/auth/guard";

const VALID_STATUSES = ["new", "saved", "contacted", "archived"];

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireApiSession();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!id || id.length > 200) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    let updates: any;
    try {
      updates = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    // Validate status if provided
    if (updates.status !== undefined && !VALID_STATUSES.includes(updates.status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}` },
        { status: 400 }
      );
    }

    // Validate notes if provided
    if (updates.notes !== undefined && typeof updates.notes !== "string") {
      return NextResponse.json({ error: "Notes must be a string" }, { status: 400 });
    }

    const [updated] = await db
      .update(savedLeads)
      .set({
        ...(updates.status !== undefined && { status: updates.status }),
        ...(updates.notes !== undefined && { notes: String(updates.notes).slice(0, 5000) }),
        updatedAt: new Date(),
      })
      .where(eq(savedLeads.leadId, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json(rowToSavedLead(updated));
  } catch (error) {
    console.error("PATCH /api/leads/[id] error:", error);
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireApiSession();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!id || id.length > 200) {
      return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
    }

    const [deleted] = await db
      .delete(savedLeads)
      .where(eq(savedLeads.leadId, id))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/leads/[id] error:", error);
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }
}

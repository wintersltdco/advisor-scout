import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { savedLeads } from "@/lib/db/schema";
import { advisorToRow, rowToSavedLead } from "@/lib/db/helpers";
import type { AdvisorLead } from "@/lib/sec-api/types";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const limitParam = Math.min(Number(url.searchParams.get("limit")) || 500, 1000);

    const rows = await db
      .select()
      .from(savedLeads)
      .orderBy(desc(savedLeads.savedAt))
      .limit(limitParam);
    return NextResponse.json(rows.map(rowToSavedLead));
  } catch (error) {
    console.error("GET /api/leads error:", error);
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  try {
    let advisor: unknown;
    try {
      advisor = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (!advisor || typeof advisor !== "object" || !("id" in advisor) || !("leadName" in advisor)) {
      return NextResponse.json({ error: "Missing required fields: id, leadName" }, { status: 400 });
    }
    const row = advisorToRow(advisor as AdvisorLead);

    const [inserted] = await db
      .insert(savedLeads)
      .values(row)
      .onConflictDoNothing({ target: savedLeads.leadId })
      .returning();

    if (!inserted) {
      // Already exists — fetch and return it
      const [existing] = await db
        .select()
        .from(savedLeads)
        .where(eq(savedLeads.leadId, advisor.id));
      return NextResponse.json(existing ? rowToSavedLead(existing) : null);
    }

    return NextResponse.json(rowToSavedLead(inserted), { status: 201 });
  } catch (error) {
    console.error("POST /api/leads error:", error);
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { savedLeads } from "@/lib/db/schema";
import { rowToSavedLead } from "@/lib/db/helpers";
import { exportLeadsCSV } from "@/lib/leads/csv";
import { desc } from "drizzle-orm";
import { requireApiSession } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export async function POST() {
  const denied = await requireApiSession();
  if (denied) return denied;

  try {
    const rows = await db
      .select()
      .from(savedLeads)
      .orderBy(desc(savedLeads.savedAt));
    const leads = rows.map(rowToSavedLead);
    const csv = exportLeadsCSV(leads);

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="advisor-scout-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (error) {
    console.error("POST /api/leads/export error:", error);
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }
}

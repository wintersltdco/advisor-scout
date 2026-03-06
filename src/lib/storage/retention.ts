// ═══════════════════════════════════════════════════
// DATA RETENTION — Lifecycle management for research data
// All data persists permanently unless explicitly archived
// ═══════════════════════════════════════════════════

import { getSupabaseServer } from "./supabase";
import type { Advisor } from "../types";

// ── DATA LIFECYCLE ──
// Tier 1: Active (0-90 days) — full data, all fields, fast queries
// Tier 2: Archived (90+ days) — core fields preserved, scraped_data compressed
// Tier 3: Deleted — only on explicit user request

export async function getDataStats(): Promise<{
  totalAdvisors: number;
  totalSearches: number;
  totalScored: number;
  totalDeepAnalyzed: number;
  totalEmbedded: number;
  storageEstimateMB: number;
  oldestSearch: string | null;
  newestSearch: string | null;
}> {
  const supabase = getSupabaseServer();

  const [advisors, searches, scored, deep, embedded] = await Promise.all([
    supabase.from("advisors").select("id", { count: "exact", head: true }),
    supabase.from("searches").select("id", { count: "exact", head: true }),
    supabase.from("advisors").select("id", { count: "exact", head: true }).not("ai_score", "is", null),
    supabase.from("advisors").select("id", { count: "exact", head: true }).not("opus_analysis", "is", null),
    supabase.from("advisor_embeddings").select("advisor_id", { count: "exact", head: true }),
  ]);

  const { data: oldest } = await supabase
    .from("searches").select("created_at").order("created_at", { ascending: true }).limit(1).single();
  const { data: newest } = await supabase
    .from("searches").select("created_at").order("created_at", { ascending: false }).limit(1).single();

  const totalAdvisors = advisors.count || 0;
  // Rough estimate: ~5KB per advisor record
  const storageEstimateMB = Math.round((totalAdvisors * 5) / 1024);

  return {
    totalAdvisors,
    totalSearches: searches.count || 0,
    totalScored: scored.count || 0,
    totalDeepAnalyzed: deep.count || 0,
    totalEmbedded: embedded.count || 0,
    storageEstimateMB,
    oldestSearch: oldest?.created_at || null,
    newestSearch: newest?.created_at || null,
  };
}

// Deduplicate advisors across searches (by CRD number)
// Keeps the record with the highest score / most data
export async function deduplicateAdvisors(): Promise<{ removed: number }> {
  const supabase = getSupabaseServer();

  // Find duplicate CRDs
  const { data: dupes } = await supabase.rpc("find_duplicate_crds");
  // This needs a SQL function — see schema addition below

  if (!dupes?.length) return { removed: 0 };

  let removed = 0;
  for (const dupe of dupes) {
    // Get all records for this CRD, ordered by score
    const { data: records } = await supabase
      .from("advisors")
      .select("id, ai_score, kw_pre_score, opus_analysis, scraped_data")
      .eq("crd_number", dupe.crd_number)
      .order("ai_score", { ascending: false, nullsFirst: false });

    if (!records || records.length <= 1) continue;

    // Keep the best record, mark others as hidden
    const keep = records[0];
    const toHide = records.slice(1).map(r => r.id);

    await supabase
      .from("advisors")
      .update({ hidden: true, notes: `Deduped — kept ${keep.id}` })
      .in("id", toHide);

    removed += toHide.length;
  }

  return { removed };
}

// Archive old searches — compress scraped_data, keep core fields
export async function archiveOldSearches(olderThanDays: number = 90): Promise<{ archived: number }> {
  const supabase = getSupabaseServer();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - olderThanDays);

  const { data: oldAdvisors } = await supabase
    .from("advisors")
    .select("id, scraped_data")
    .lt("created_at", cutoff.toISOString())
    .not("scraped_data", "is", null);

  if (!oldAdvisors?.length) return { archived: 0 };

  let archived = 0;
  for (const a of oldAdvisors) {
    // Keep only the summary from scraped_data, remove raw content
    const compressed = a.scraped_data ? {
      summary: (a.scraped_data as any).webIntel?.summary || "archived",
      altScore: (a.scraped_data as any).webIntel?.altScore || 0,
      formD: (a.scraped_data as any).formD || null,
      archived: true,
      archivedAt: new Date().toISOString(),
    } : null;

    await supabase
      .from("advisors")
      .update({ scraped_data: compressed })
      .eq("id", a.id);
    archived++;
  }

  return { archived };
}

// ═══════════════════════════════════════════════════
// VECTOR STORAGE — pgvector in Supabase
// Enables: "find advisors similar to X", semantic search
// ═══════════════════════════════════════════════════

import { getSupabaseServer } from "./supabase";
import type { Advisor, Signal } from "../types";

// Build a text representation of an advisor for embedding
export function buildAdvisorEmbeddingText(advisor: Advisor): string {
  const parts: string[] = [];

  if (advisor.name) parts.push(`Name: ${advisor.name}`);
  if (advisor.firm_name) parts.push(`Firm: ${advisor.firm_name}`);
  if (advisor.reg_type) parts.push(`Registration: ${advisor.reg_type}`);
  if (advisor.bio) parts.push(`Bio: ${advisor.bio}`);
  if (advisor.firm_focus) parts.push(`Firm focus: ${advisor.firm_focus}`);
  if (advisor.certifications?.length) parts.push(`Certifications: ${advisor.certifications.join(", ")}`);
  if (advisor.website_content) parts.push(`Website: ${advisor.website_content}`);
  if (advisor.ai_reasoning) parts.push(`AI assessment: ${advisor.ai_reasoning}`);
  if (advisor.ai_outreach) parts.push(`Outreach angle: ${advisor.ai_outreach}`);
  if (advisor.ai_signals?.length) {
    parts.push(`Signals: ${advisor.ai_signals.map((s: Signal) => s.label).join("; ")}`);
  }
  if (advisor.opus_analysis) parts.push(`Deep analysis: ${advisor.opus_analysis.slice(0, 500)}`);
  if (advisor.form_d_summary) parts.push(`Form D: ${advisor.form_d_summary}`);
  if (advisor.disclosure_summary) parts.push(`Disclosures: ${advisor.disclosure_summary}`);

  const meta: string[] = [];
  if (advisor.aum_millions) meta.push(`AUM: $${advisor.aum_millions}M`);
  if (advisor.avg_client_size) meta.push(`Avg client: $${advisor.avg_client_size}`);
  if (advisor.reps_at_firm) meta.push(`Firm size: ${advisor.reps_at_firm} reps`);
  if (advisor.city && advisor.state) meta.push(`Location: ${advisor.city}, ${advisor.state}`);
  if (meta.length) parts.push(meta.join(" | "));

  return parts.join("\n");
}

// Generate embedding via OpenAI (or Voyage AI)
export async function generateEmbedding(text: string): Promise<number[] | null> {
  // Try OpenAI first (most common), then Voyage
  const openaiKey = process.env.OPENAI_API_KEY;
  const voyageKey = process.env.VOYAGE_API_KEY;

  if (openaiKey) {
    return generateOpenAIEmbedding(text, openaiKey);
  }
  if (voyageKey) {
    return generateVoyageEmbedding(text, voyageKey);
  }

  // Fall back to Supabase's built-in embedding if available
  return null;
}

async function generateOpenAIEmbedding(text: string, apiKey: string): Promise<number[] | null> {
  try {
    const res = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "text-embedding-3-small", input: text.slice(0, 8000) }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.data?.[0]?.embedding || null;
  } catch { return null; }
}

async function generateVoyageEmbedding(text: string, apiKey: string): Promise<number[] | null> {
  try {
    const res = await fetch("https://api.voyageai.com/v1/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "voyage-3-lite", input: [text.slice(0, 16000)] }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.data?.[0]?.embedding || null;
  } catch { return null; }
}

// Store embedding for an advisor
export async function storeAdvisorEmbedding(advisorId: string, embedding: number[]): Promise<void> {
  const supabase = getSupabaseServer();
  await supabase.from("advisor_embeddings").upsert({
    advisor_id: advisorId,
    embedding,
    updated_at: new Date().toISOString(),
  }, { onConflict: "advisor_id" });
}

// Find similar advisors by vector similarity
export async function findSimilarAdvisors(
  advisorId: string,
  limit: number = 10,
  minScore?: number
): Promise<Advisor[]> {
  const supabase = getSupabaseServer();

  // Get the source advisor's embedding
  const { data: embData } = await supabase
    .from("advisor_embeddings")
    .select("embedding")
    .eq("advisor_id", advisorId)
    .single();

  if (!embData?.embedding) return [];

  // Use pgvector similarity search
  const { data: similar } = await supabase.rpc("match_advisors", {
    query_embedding: embData.embedding,
    match_threshold: 0.7,
    match_count: limit,
  });

  if (!similar?.length) return [];

  // Fetch full advisor records
  const ids = similar.map((s: any) => s.advisor_id);
  const { data: advisors } = await supabase
    .from("advisors")
    .select("*")
    .in("id", ids)
    .eq("hidden", false);

  return (advisors || []) as Advisor[];
}

// Semantic search across all advisors
export async function semanticSearch(
  query: string,
  limit: number = 20
): Promise<Advisor[]> {
  const embedding = await generateEmbedding(query);
  if (!embedding) return [];

  const supabase = getSupabaseServer();
  const { data: matches } = await supabase.rpc("match_advisors", {
    query_embedding: embedding,
    match_threshold: 0.6,
    match_count: limit,
  });

  if (!matches?.length) return [];

  const ids = matches.map((m: any) => m.advisor_id);
  const { data: advisors } = await supabase
    .from("advisors")
    .select("*")
    .in("id", ids)
    .eq("hidden", false);

  return (advisors || []) as Advisor[];
}

// Batch embed all un-embedded advisors
export async function batchEmbed(searchId?: string): Promise<number> {
  const supabase = getSupabaseServer();

  let query = supabase
    .from("advisors")
    .select("*")
    .eq("hidden", false)
    .is("ai_score", "not.null"); // Only embed scored advisors

  if (searchId) query = query.eq("search_id", searchId);

  const { data: advisors } = await query.limit(100);
  if (!advisors?.length) return 0;

  let embedded = 0;
  for (const advisor of advisors as Advisor[]) {
    if (!advisor.id) continue;

    // Check if already embedded
    const { data: existing } = await supabase
      .from("advisor_embeddings")
      .select("advisor_id")
      .eq("advisor_id", advisor.id)
      .single();

    if (existing) continue;

    const text = buildAdvisorEmbeddingText(advisor);
    const embedding = await generateEmbedding(text);
    if (embedding) {
      await storeAdvisorEmbedding(advisor.id, embedding);
      embedded++;
    }

    // Rate limit
    await new Promise(r => setTimeout(r, 100));
  }

  return embedded;
}

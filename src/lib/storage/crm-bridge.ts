// ═══════════════════════════════════════════════════
// DATA EXPORT & CRM BRIDGE
// Save searches, export in multiple formats,
// webhook infrastructure for connecting to Chief of Staff CRM
// ═══════════════════════════════════════════════════

import { getSupabaseServer } from "./supabase";
import type { Advisor, Signal } from "../types";

// ── EXPORT FORMATS ──

export async function exportSearchToCSV(searchId: string): Promise<string> {
  const supabase = getSupabaseServer();
  const { data: advisors } = await supabase
    .from("advisors")
    .select("*")
    .eq("search_id", searchId)
    .eq("hidden", false)
    .order("ai_score", { ascending: false, nullsFirst: false });

  if (!advisors?.length) return "";

  const headers = [
    "Name", "Firm", "CRD", "Firm_CRD", "Reg_Type", "Reps_At_Firm",
    "City", "State", "Distance_Mi", "AUM_M", "Avg_Client_Size",
    "Certifications", "AI_Score", "KW_Score", "Verdict", "Confidence",
    "Form_D_Confirmed", "Alt_Allocation_Pct", "Has_Alt_Disclosures",
    "Private_Fund_Type", "Signals", "Reasoning", "Outreach",
    "Anti_Signals", "Client_Note", "Website", "Blog_Posts", "News",
    "BrokerCheck_URL", "IAPD_URL", "LinkedIn_URL",
  ];

  const rows = advisors.map((a: Advisor) => [
    a.name, a.firm_name, a.crd_number, a.firm_crd, a.reg_type, a.reps_at_firm,
    a.city, a.state, a.distance_miles, a.aum_millions, a.avg_client_size,
    (a.certifications || []).join(";"),
    a.ai_score, a.kw_pre_score, a.ai_verdict, a.ai_confidence,
    a.form_d_confirmed, a.adv_alt_allocation_pct, a.has_alt_disclosures,
    a.private_fund_type,
    (a.ai_signals || []).map((s: Signal) => `[${s.strength}] ${s.label}`).join("; "),
    a.ai_reasoning, a.ai_outreach, a.ai_anti_signals, a.ai_client_note,
    a.website_url,
    (a.blog_posts || []).join("; "),
    (a.news_mentions || []).join("; "),
    a.crd_number ? `https://brokercheck.finra.org/individual/summary/${a.crd_number}` : "",
    a.crd_number ? `https://adviserinfo.sec.gov/individual/summary/${a.crd_number}` : "",
    `https://linkedin.com/search/results/people/?keywords=${encodeURIComponent((a.name || "") + " " + (a.firm_name || ""))}`,
  ]);

  return [headers, ...rows]
    .map((r) => r.map((c) => `"${String(c || "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export async function exportSearchToJSON(searchId: string): Promise<Advisor[]> {
  const supabase = getSupabaseServer();
  const { data } = await supabase
    .from("advisors")
    .select("*")
    .eq("search_id", searchId)
    .eq("hidden", false)
    .order("ai_score", { ascending: false, nullsFirst: false });

  return (data || []) as Advisor[];
}

// ── CRM-READY FORMAT ──
// Transforms advisors into a standard format that any CRM can ingest
// This is the bridge format for Chief of Staff and other integrations
export function toCRMFormat(advisor: Advisor): CRMContact {
  const score = advisor.ai_score ?? advisor.kw_pre_score ?? 0;
  return {
    // Identity
    full_name: advisor.name || "",
    first_name: (advisor.name || "").split(" ")[0] || "",
    last_name: (advisor.name || "").split(" ").slice(1).join(" ") || "",
    company: advisor.firm_name || "",
    title: advisor.reg_type === "Hybrid" ? "Financial Advisor (Hybrid)" :
           advisor.reg_type === "RIA" ? "Investment Adviser Representative" :
           advisor.reg_type === "BD" ? "Registered Representative" : "Financial Professional",

    // Contact
    city: advisor.city || "",
    state: advisor.state || "",
    website: advisor.website_url || "",
    linkedin_url: `https://linkedin.com/search/results/people/?keywords=${encodeURIComponent((advisor.name || "") + " " + (advisor.firm_name || ""))}`,
    brokercheck_url: advisor.crd_number ? `https://brokercheck.finra.org/individual/summary/${advisor.crd_number}` : "",

    // Classification
    crd_number: advisor.crd_number || "",
    firm_crd: advisor.firm_crd || "",
    registration_type: advisor.reg_type || "Unknown",
    certifications: advisor.certifications || [],

    // Scoring
    alt_score: score,
    alt_tier: score >= 60 ? "HIGH" : score >= 35 ? "MEDIUM" : "LOW",
    ai_verdict: advisor.ai_verdict || "",
    ai_confidence: advisor.ai_confidence || "",
    form_d_confirmed: advisor.form_d_confirmed || false,

    // Intelligence
    firm_aum_millions: advisor.aum_millions || null,
    avg_client_size: advisor.avg_client_size || null,
    reps_at_firm: advisor.reps_at_firm || null,
    alt_allocation_pct: advisor.adv_alt_allocation_pct || null,

    // Outreach
    ai_reasoning: advisor.ai_reasoning || "",
    ai_outreach: advisor.ai_outreach || "",
    ai_signals: (advisor.ai_signals || []).map((s: Signal) => `[${s.strength}] ${s.label}`),
    opus_analysis: advisor.opus_analysis || "",

    // Metadata
    source: "advisor-scout",
    source_search_id: advisor.search_id,
    source_advisor_id: advisor.id || "",
    imported_at: new Date().toISOString(),
  };
}

export interface CRMContact {
  full_name: string;
  first_name: string;
  last_name: string;
  company: string;
  title: string;
  city: string;
  state: string;
  website: string;
  linkedin_url: string;
  brokercheck_url: string;
  crd_number: string;
  firm_crd: string;
  registration_type: string;
  certifications: string[];
  alt_score: number;
  alt_tier: string;
  ai_verdict: string;
  ai_confidence: string;
  form_d_confirmed: boolean;
  firm_aum_millions: number | null;
  avg_client_size: number | null;
  reps_at_firm: number | null;
  alt_allocation_pct: number | null;
  ai_reasoning: string;
  ai_outreach: string;
  ai_signals: string[];
  opus_analysis: string;
  source: string;
  source_search_id: string;
  source_advisor_id: string;
  imported_at: string;
}

// ── WEBHOOK: Push data to external CRM ──
export async function pushToCRM(
  advisors: Advisor[],
  webhookUrl: string,
  options?: { minScore?: number; tiersOnly?: string[] }
): Promise<{ sent: number; failed: number; errors: string[] }> {
  const filtered = advisors.filter((a) => {
    const score = a.ai_score ?? a.kw_pre_score ?? 0;
    if (options?.minScore && score < options.minScore) return false;
    if (options?.tiersOnly) {
      const tier = score >= 60 ? "HIGH" : score >= 35 ? "MEDIUM" : "LOW";
      if (!options.tiersOnly.includes(tier)) return false;
    }
    return !a.hidden;
  });

  const crmContacts = filtered.map(toCRMFormat);
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  // Send in batches of 25
  for (let i = 0; i < crmContacts.length; i += 25) {
    const batch = crmContacts.slice(i, i + 25);
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contacts: batch, total: crmContacts.length, batch: Math.floor(i / 25) + 1 }),
      });
      if (res.ok) {
        sent += batch.length;
      } else {
        failed += batch.length;
        errors.push(`Batch ${Math.floor(i / 25) + 1}: HTTP ${res.status}`);
      }
    } catch (err: any) {
      failed += batch.length;
      errors.push(`Batch ${Math.floor(i / 25) + 1}: ${err.message}`);
    }
  }

  // Log the push
  const supabase = getSupabaseServer();
  await supabase.from("crm_pushes").insert({
    webhook_url: webhookUrl,
    total_sent: sent,
    total_failed: failed,
    errors: errors.length ? errors : null,
    pushed_at: new Date().toISOString(),
  });

  return { sent, failed, errors };
}

// ── SAVED SEARCHES: Persist and reload searches ──
export async function getSavedSearches(): Promise<any[]> {
  const supabase = getSupabaseServer();
  const { data } = await supabase
    .from("searches")
    .select("*, advisors(count)")
    .order("created_at", { ascending: false })
    .limit(50);
  return data || [];
}

export async function getSearchAdvisors(searchId: string, options?: {
  minScore?: number;
  regType?: string;
  hidden?: boolean;
  limit?: number;
  offset?: number;
}): Promise<Advisor[]> {
  const supabase = getSupabaseServer();
  let query = supabase
    .from("advisors")
    .select("*")
    .eq("search_id", searchId);

  if (options?.hidden !== undefined) query = query.eq("hidden", options.hidden);
  else query = query.eq("hidden", false);

  if (options?.regType && options.regType !== "all") query = query.eq("reg_type", options.regType);
  if (options?.minScore) query = query.gte("ai_score", options.minScore);
  if (options?.limit) query = query.limit(options.limit);
  if (options?.offset) query = query.range(options.offset, options.offset + (options.limit || 50) - 1);

  query = query.order("ai_score", { ascending: false, nullsFirst: false });

  const { data } = await query;
  return (data || []) as Advisor[];
}

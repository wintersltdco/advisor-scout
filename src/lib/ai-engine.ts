import type { Signal, Advisor, ADVFirm, ADVIndividual, SalesCompEntry, SalesCompResult, BrokerCheckIndividual, BrokerCheckFirm, InvestmentAllocations, AllocationAnalysis, DisclosureAnalysis, FundAnalysis, ADVCompositeScore, SonnetScoreResult, WebIntelResult, FormDOffering, RIAIssuerData, GeminiBrochureResult, MasterSearchResult, FundProspectType } from "./types";
// ═══════════════════════════════════════════════════
// AI Intelligence Engine
// Sonnet for initial batch scoring (fast + cheap)
// Opus for deep per-lead analysis (best accuracy)
// ═══════════════════════════════════════════════════

import Anthropic from "@anthropic-ai/sdk";

let _client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!_client) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not set");
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

const ALT_CONTEXT = `You are an expert sales intelligence analyst for alternative investment distribution. You evaluate financial advisors on their likelihood of personally using/selling:
- 1031 exchanges and tax-deferred real estate strategies
- Delaware Statutory Trusts (DSTs)
- Non-traded REITs and interval funds
- Real estate syndications and private placements
- Qualified Opportunity Zones
- Private equity real estate
- Private credit and BDCs
- Oil & gas direct participation programs`;

const SCORING_RULES = `CRITICAL RULES:
1. A firm's ADV showing alternatives does NOT mean this individual sells them. A 47-person firm might have 45 traditional planners.
2. EXCEPTION: If the firm has 1-3 reps, the individual almost certainly does what the ADV says.
3. Individual evidence (bio, website, blogs, news, designations) outweighs firm-level data 3:1.
4. Context matters: "we don't use alternatives" mentions the keyword but is NEGATIVE signal.
5. Higher avg client size = more accredited investors = more likely alt users.
6. CAIA and CCIM are strong individual-level signals.
7. Hybrid registrations (BD + RIA) are the best alt prospects — they can sell commissioned products.
8. Someone running a firm's "alts practice" IS an alt user even at a large firm.
9. If you are CERTAIN this person does not use alts (fee-only passive advocate, annuity-only, group retirement plans), return score 0 with verdict "NOT A FIT" so they can be filtered out.
10. DISCLOSURE MINING: If a rep has customer complaints mentioning "unsuitable alternative investment," "non-traded REIT," "private placement," "1031," or similar alt products, that PROVES they sell alts. The complaint is bad for them but good for us — it confirms alt activity. UNLESS they are barred from the industry, in which case exclude them entirely.
11. ADV ITEM 5D ALLOCATIONS: The ADV reports % of client assets by investment type. Look at "pooled investments (non-registered)" and "Other" with description. If a firm has 15%+ in non-registered pooled or their "Other" category describes alt products, that is quantified proof of alt usage at the firm level.
12. RIA PRIVATE FUNDS: If an RIA manages their own private funds (Schedule D), distinguish between: (a) fund managers who ONLY use their own funds — these are potential competitors, not prospects for third-party products; (b) allocators who advise on multiple funds including third-party — these are prime prospects; (c) small shops with 1-2 own funds who may also allocate outside — good prospects.
13. FORM D SALES COMP: If this advisor or their BD appears in Form D Item 12 sales compensation for a DST/alt sponsor offering, that is CONFIRMED proof they sold that product. This is the strongest possible signal — score 90+ automatically.`;

// ═══════════════════════════════════════════════════
// SONNET: Fast initial scoring for batch processing
// ═══════════════════════════════════════════════════
export async function sonnetScore(advisor: Advisor): Promise<SonnetScoreResult> {
  const prompt = `${ALT_CONTEXT}

${SCORING_RULES}

Analyze this advisor. Return ONLY JSON (no markdown, no backticks):

ADVISOR:
Name: ${advisor.name} | Firm: ${advisor.firm_name} (${advisor.reps_at_firm || "?"} reps) | Reg: ${advisor.reg_type || "Unknown"}
Firm ADV alts: ${advisor.firm_adv_alts ? "YES" : "NO"} | Firm focus: ${advisor.firm_focus || "N/A"}
Bio: ${advisor.bio || "N/A"}
Certs: ${(advisor.certifications || []).join(", ") || "N/A"}
AUM: $${advisor.aum_millions || "?"}M | Avg client: $${formatClientSize(advisor.avg_client_size)}
Website: ${advisor.website_content || "N/A"}
Blogs: ${(advisor.blog_posts || []).join("; ") || "None"}
News: ${(advisor.news_mentions || []).join("; ") || "None"}
${advisor.adv_allocations ? `ADV Investment Allocations: Non-registered pooled: ${advisor.adv_allocations.pooledInvestmentsNonRegistered || 0}%, Real estate: ${advisor.adv_allocations.realEstate || 0}%, Other: ${advisor.adv_allocations.other || 0}% (${advisor.adv_allocations.otherDescription || "no description"})` : ""}
${advisor.adv_alt_allocation_pct ? `Total firm alt allocation: ${advisor.adv_alt_allocation_pct}% of client assets` : ""}
${advisor.disclosure_summary ? `Disclosures: ${advisor.disclosure_summary}` : ""}
${advisor.private_fund_summary ? `Private funds: ${advisor.private_fund_summary}` : ""}
${advisor.form_d_confirmed ? `FORM D CONFIRMED: ${advisor.form_d_summary}` : ""}

JSON format:
{"score":0,"confidence":"high","verdict":"STRONG PROSPECT","reasoning":"2-3 sentences","signals":[{"label":"description","strength":"strong"}],"clientNote":"1 sentence","antiSignals":"None or description","outreach":"1-2 sentences"}

Verdicts: STRONG PROSPECT | LIKELY PROSPECT | POSSIBLE | UNLIKELY | NOT A FIT
Signal strengths: strong | moderate | weak | negative
Confidence: high | medium | low`;

  try {
    const msg: any = await getClient().messages.create({
      model: "claude-sonnet-4-6-20250819",
      max_tokens: 800,
      messages: [{ role: "user", content: prompt }],
    });

    const text = msg.content.map((c: any) => c.text || "").join("");
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      let parsed; try { parsed = JSON.parse(match[0]); } catch { return { success: false, error: "Invalid JSON from AI" }; }
      return { success: true, ...parsed };
    }
    return { success: false, error: "No JSON in response" };
  } catch (err) {
    console.error("Sonnet scoring error:", err);
    return { success: false, error: err.message };
  }
}

// ═══════════════════════════════════════════════════
// OPUS: Deep per-lead analysis (best accuracy)
// ═══════════════════════════════════════════════════
export async function opusDeepAnalysis(advisor: Advisor): Promise<string> {
  const prompt = `${ALT_CONTEXT}

You are providing a DEEP outreach analysis for a sales team targeting this advisor. Be specific and actionable.

${SCORING_RULES}

ADVISOR PROFILE:
Name: ${advisor.name}
Firm: ${advisor.firm_name} (${advisor.reps_at_firm || "?"} registered reps)
Registration: ${advisor.reg_type || "Unknown"}
Firm ADV lists alternatives: ${advisor.firm_adv_alts ? "YES" : "NO"}
Firm focus: ${advisor.firm_focus || "N/A"}
Individual bio: ${advisor.bio || "N/A"}
Certifications: ${(advisor.certifications || []).join(", ") || "N/A"}
AUM: $${advisor.aum_millions || "?"}M
Average client size: $${formatClientSize(advisor.avg_client_size)}
Years experience: ${advisor.years_experience || "?"}
Location: ${advisor.city || "?"}, ${advisor.state || "?"}

WEBSITE CONTENT:
${advisor.website_content || "Not available"}

BLOG POSTS: ${(advisor.blog_posts || []).join("; ") || "None found"}
NEWS MENTIONS: ${(advisor.news_mentions || []).join("; ") || "None found"}

${advisor.scraped_data ? `WEB SCRAPE DATA: ${JSON.stringify(advisor.scraped_data)}` : ""}

CURRENT AI SCORE: ${advisor.ai_score || advisor.kw_pre_score || "?"}/100
CURRENT VERDICT: ${advisor.ai_verdict || "Not scored"}
CURRENT SIGNALS: ${(advisor.ai_signals || []).map((s) => `[${s.strength}] ${s.label}`).join(", ") || "None"}

Provide your analysis:

INDIVIDUAL vs FIRM DISTINCTION:
[2-3 sentences — what's truly THIS person's practice vs what's just firm-level ADV data. Be specific about evidence.]

PRODUCT FIT:
[Which specific alt products to lead with for this person — DSTs, 1031s, non-traded REITs, syndications, interval funds, private credit, etc. Be specific about why.]

CLIENT SIZE ASSESSMENT:
[How their avg client size affects alt likelihood. Are their clients likely accredited? What investment minimums would work?]

REGISTRATION ADVANTAGE:
[How their BD/RIA/Hybrid status affects what they can sell and how to approach them.]

OUTREACH STRATEGY:
[3-4 sentences — specific, personalized. What channel to use, what to reference from their content, what to lead with, what NOT to pitch.]

TALKING POINTS:
1. [Highly personalized based on their bio/content]
2. [Second point]
3. [Third point]

COMPETITIVE INTEL:
[Who else is probably calling on this person? How to differentiate. What sponsors are they likely already working with?]

RISK FLAGS:
[Compliance concerns, anti-alt stance, fee-only restrictions, or "None identified"]`;

  try {
    const msg: any = await getClient().messages.create({
      model: "claude-opus-4-6-20260204",
      max_tokens: 1500,
      messages: [{ role: "user", content: prompt }],
    });

    return msg.content.map((c: any) => c.text || "").join("");
  } catch (err) {
    console.error("Opus analysis error:", err);
    return `Deep analysis error: ${err.message}. Review the AI score and signals for guidance.`;
  }
}

// ═══════════════════════════════════════════════════
// Web scraping via Sonnet + web search
// ═══════════════════════════════════════════════════
export async function scrapeAdvisorWeb(advisor: Advisor): Promise<{ success: boolean; data?: any; error?: string }> {
  const prompt = `Search the web for information about this financial advisor. Find their personal website, bio pages, blog posts, news mentions, and any content related to alternative investments, 1031 exchanges, DSTs, or real estate investing.

ADVISOR: ${advisor.name}
FIRM: ${advisor.firm_name}
LOCATION: ${advisor.city || "?"}, ${advisor.state || "?"}
CRD: ${advisor.crd_number || "?"}

Search for:
1. "${advisor.name}" "${advisor.firm_name}" financial advisor
2. "${advisor.firm_name}" alternative investments OR 1031 exchange OR DST
3. "${advisor.name}" blog OR article OR interview

Return ONLY JSON (no markdown, no backticks):
{"websiteUrl":null,"bioSummary":"","altMentions":[],"blogPosts":[],"newsMentions":[],"linkedinHeadline":"","certifications":[],"otherSignals":[]}`;

  try {
    const msg: any = await getClient().messages.create({
      model: "claude-sonnet-4-6-20250819",
      max_tokens: 1000,
      tools: [{ type: "web_search_20250305", name: "web_search" } as any],
      messages: [{ role: "user", content: prompt }],
    });

    const text = msg.content
      .filter((c: any) => c.type === "text")
      .map((c) => c.text)
      .join("");
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      return { success: true, data: JSON.parse(match[0]) };
    }
    return { success: false, error: "No structured data in response" };
  } catch (err) {
    console.error("Scrape error:", err);
    return { success: false, error: err.message };
  }
}

// ═══════════════════════════════════════════════════
// Pre-filter: AI decides if advisor should be shown
// ═══════════════════════════════════════════════════
export async function shouldIncludeAdvisor(advisor: Partial<Advisor>): Promise<boolean> {
  // Quick keyword pre-filter before burning an API call
  const text = `${advisor.bio || ""} ${advisor.firm_focus || ""} ${(advisor.certifications || []).join(" ")}`.toLowerCase();

  // Auto-include: strong individual signals
  const strongSignals = ["1031", "dst", "alternative", "syndication", "private placement", "non-traded", "caia", "ccim", "opportunity zone", "private equity", "private credit"];
  if (strongSignals.some((s) => text.includes(s))) return true;

  // Auto-include: small firm with alt ADV
  if (advisor.firm_adv_alts && (advisor.reps_at_firm || 99) <= 5) return true;

  // Auto-include: high avg client + firm has alt ADV
  if (advisor.firm_adv_alts && (advisor.avg_client_size || 0) >= 1500000) return true;

  // Auto-exclude: obvious non-alt profiles
  const antiSignals = ["403(b)", "457 plan", "group retirement", "passive index", "annuity only"];
  if (antiSignals.some((s) => text.includes(s)) && !strongSignals.some((s) => text.includes(s))) return false;

  // Ambiguous: include and let AI sort it out
  if (advisor.firm_adv_alts) return true;

  // No alt signals at all
  return false;
}

function formatClientSize(size: number | null | undefined): string {
  if (!size) return "?";
  if (size >= 1000000) return `${(size / 1000000).toFixed(1)}M`;
  if (size >= 1000) return `${Math.round(size / 1000)}K`;
  return size.toString();
}

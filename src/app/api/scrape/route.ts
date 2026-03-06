import { validateRequest, safeError } from "@/lib/auth";
import { checkRateLimit, recordUsage } from "@/lib/rate-limiter";
import type { Advisor, SearchRequest } from "@/lib/types";
// ═══════════════════════════════════════════════════
// POST /api/scrape — Deep web intelligence gathering
// Apify website crawler (primary) → Sonnet web search (fallback)
// Then re-scores with enriched data
// ═══════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase";
import { apifyCrawlWebsite } from "@/lib/web-scraper";
import { scrapeAdvisorWeb, sonnetScore } from "@/lib/ai-engine";

export const maxDuration = 45;

export async function POST(request: Request) {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  const scrapeLimit = await checkRateLimit("anthropic-scrape");
  if (!scrapeLimit.allowed) return NextResponse.json({ error: scrapeLimit.reason, rateLimited: true }, { status: 429 });
  try {
    const { advisorId } = await request.json();
    const supabase = getSupabaseServer();

    const { data: advisor, error } = await supabase
      .from("advisors")
      .select("*")
      .eq("id", advisorId)
      .single();
    if (error || !advisor) return NextResponse.json({ error: "Not found" }, { status: 404 });

    await supabase.from("advisors").update({ scrape_status: "running" }).eq("id", advisorId);

    let webIntel = null;
    let scrapeMethod = "none";

    // ── PRIMARY: Apify website crawler (if website URL known and Apify token available) ──
    if (advisor.website_url && process.env.APIFY_API_TOKEN) {
      scrapeMethod = "apify";
      webIntel = await apifyCrawlWebsite(advisor.website_url, advisor.name, advisor.firm_name);
    }

    // ── FALLBACK: Sonnet + web search (finds website if unknown, searches news/blogs) ──
    if (!webIntel) {
      scrapeMethod = "sonnet";
      const sonnetResult = await scrapeAdvisorWeb(advisor);
      if (sonnetResult.success) {
        webIntel = {
          pagesScraped: 0,
          altScore: 0,
          definitiveMatches: (sonnetResult.data.altMentions || []).map(m => ({ term: m })),
          strongMatches: [],
          sponsorMentions: [],
          blogPosts: (sonnetResult.data.blogPosts || []).map(b => ({ title: b })),
          negativeMatches: [],
          signals: [],
          summary: `Sonnet found: ${(sonnetResult.data.altMentions || []).length} alt mentions, ${(sonnetResult.data.blogPosts || []).length} blog posts`,
          websiteUrl: sonnetResult.data.websiteUrl,
          bioSummary: sonnetResult.data.bioSummary,
          rawSonnet: sonnetResult.data,
        };
        // Calculate a basic web score from Sonnet results
        webIntel.altScore = Math.min(
          (sonnetResult.data.altMentions?.length || 0) * 5 +
          (sonnetResult.data.blogPosts?.length || 0) * 3 +
          (sonnetResult.data.newsMentions?.length || 0) * 4,
          40
        );
      }
    }

    // ── Update advisor with scraped data ──
    const updates: Record<string, any> = {
      scrape_status: webIntel ? "done" : "error",
      scraped_at: new Date().toISOString(),
    };

    if (webIntel) {
      // Merge scraped data with existing
      updates.scraped_data = {
        ...(advisor.scraped_data || {}),
        webIntel,
        scrapeMethod,
        scrapedAt: new Date().toISOString(),
      };

      // Update fields from scraped data
      if (webIntel.websiteUrl && !advisor.website_url) {
        updates.website_url = webIntel.websiteUrl;
      }
      if (webIntel.bioSummary && !advisor.bio) {
        updates.bio = webIntel.bioSummary;
      }
      if (webIntel.blogPosts?.length && !(advisor.blog_posts?.length)) {
        updates.blog_posts = webIntel.blogPosts.map(b => b.title || b);
      }

      // Build website content summary for AI scoring
      const contentParts = [];
      if (webIntel.definitiveMatches?.length) {
        contentParts.push(`Alt products mentioned: ${webIntel.definitiveMatches.map(m => m.term || m).join(", ")}`);
      }
      if (webIntel.sponsorMentions?.length) {
        contentParts.push(`Sponsors named: ${webIntel.sponsorMentions.map(m => m.sponsor || m).join(", ")}`);
      }
      if (webIntel.negativeMatches?.length) {
        contentParts.push(`ANTI-ALT: ${webIntel.negativeMatches.map(m => m.term || m).join(", ")}`);
      }
      if (contentParts.length) {
        updates.website_content = contentParts.join(". ");
      }

      // Merge new signals with existing
      if (webIntel.signals?.length) {
        const existing = advisor.ai_signals || [];
        updates.ai_signals = [...existing, ...webIntel.signals];
      }
    }

    await supabase.from("advisors").update(updates).eq("id", advisorId);

    // ── Re-score with enriched data ──
    if (webIntel && !advisor.ai_score) {
      const enriched = { ...advisor, ...updates };
      const scoreResult = await sonnetScore(enriched);
      if (scoreResult.success) {
        const shouldHide = scoreResult.verdict === "NOT A FIT" && scoreResult.confidence === "high";
        await supabase.from("advisors").update({
          ai_score: scoreResult.score,
          ai_confidence: scoreResult.confidence,
          ai_verdict: scoreResult.verdict,
          ai_reasoning: scoreResult.reasoning,
          ai_signals: scoreResult.signals || [],
          ai_outreach: scoreResult.outreach,
          ai_anti_signals: scoreResult.antiSignals,
          ai_client_note: scoreResult.clientNote,
          hidden: shouldHide,
        }).eq("id", advisorId);
      }
    }

    return NextResponse.json({
      success: true,
      method: scrapeMethod,
      altScore: webIntel?.altScore || 0,
      definitiveMatches: webIntel?.definitiveMatches?.length || 0,
      sponsorMentions: webIntel?.sponsorMentions?.length || 0,
      summary: webIntel?.summary || "No data",
    });
  } catch (err) {
    console.error("Scrape error:", err);
    return safeError(err, "Web scraping");
  }
}

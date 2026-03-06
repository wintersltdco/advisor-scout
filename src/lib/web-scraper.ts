import type { Signal, Advisor, ADVFirm, ADVIndividual, SalesCompEntry, SalesCompResult, BrokerCheckIndividual, BrokerCheckFirm, InvestmentAllocations, AllocationAnalysis, DisclosureAnalysis, FundAnalysis, ADVCompositeScore, SonnetScoreResult, WebIntelResult, FormDOffering, RIAIssuerData, GeminiBrochureResult, MasterSearchResult, FundProspectType } from "./types";
// ═══════════════════════════════════════════════════
// Website Intelligence — Apify actor + fallback scraping
// Systematically crawls advisor websites for alt signals
// ═══════════════════════════════════════════════════

const APIFY_BASE = "https://api.apify.com/v2";

// Alt keywords organized by signal strength
const ALT_SIGNALS = {
  // Tier 1: Definitive alt product terms
  definitive: [
    "1031 exchange", "section 1031", "like-kind exchange", "tax deferred exchange",
    "delaware statutory trust", "DST", "dst offering", "dst placement",
    "non-traded reit", "non-traded real estate investment trust",
    "private placement", "regulation d", "reg d offering",
    "real estate syndication", "syndicated real estate",
    "qualified opportunity zone", "opportunity zone fund",
    "interval fund", "tender offer fund",
    "business development company", "bdc",
    "direct participation program", "dpp",
    "oil and gas investment", "oil & gas program",
    "tenant in common", "tic investment",
  ],
  // Tier 2: Strong alt-adjacent terms
  strong: [
    "alternative investment", "alternative asset", "alts allocation",
    "private equity", "private credit", "private real estate",
    "accredited investor", "qualified purchaser", "qualified client",
    "non-correlated", "illiquid investment", "non-listed",
    "private fund", "limited partnership", "lp interest",
    "real estate fund", "real asset",
    "tax-advantaged real estate", "tax deferral strategy",
    "capital gain deferral", "exchange property",
  ],
  // Tier 3: Contextual — need more context to confirm
  contextual: [
    "due diligence", "sponsor", "offering memorandum", "ppm",
    "subscription agreement", "accredited", "suitability",
    "selling agreement", "wholesaler", "distribution partner",
    "ADISA", "Blue Vault", "Robert A. Stanger",
    "CAIA", "CCIM", "alternative designation",
  ],
  // Negative signals — they explicitly reject alts
  negative: [
    "we do not recommend alternative", "we don't use alternative",
    "avoid alternative investment", "no alternative investment",
    "evidence-based investing only", "index funds only",
    "we don't sell commission", "no commission product",
    "hidden cost of alternative", "problem with alternative",
  ],
};

// DST/Alt sponsor names to detect on websites
const SPONSOR_NAMES = [
  "inland", "exchangeright", "passco", "carter validus", "cantor fitzgerald",
  "kbs", "american realty capital", "arc", "griffin-american", "nexpoint",
  "blackstone", "starwood", "hines", "blue owl", "ares", "cliffwater",
  "apollo", "brookfield", "oaktree", "nuveen", "cole credit",
  "steadfast", "strategic storage trust", "moody national", "lightstone",
  "smartstop", "cim real estate", "cottonwood", "resource capital",
];

// ═══════════════════════════════════════════════════
// APIFY: Custom website crawler actor
// ═══════════════════════════════════════════════════

export async function apifyCrawlWebsite(websiteUrl: string, advisorName: string, firmName: string): Promise<WebIntelResult | null> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) return null;

  // Use Apify's Website Content Crawler actor
  const actorId = "apify~website-content-crawler";

  try {
    const res = await fetch(
      `${APIFY_BASE}/acts/${actorId}/run-sync-get-dataset-items?token=${token}&timeout=30`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startUrls: [{ url: ensureHttps(websiteUrl) }],
          maxCrawlPages: 15, // Crawl up to 15 pages (home, about, services, team, blog)
          maxCrawlDepth: 2,
          crawlerType: "cheerio", // Fast, lightweight
          includeUrlGlobs: [
            "**/*about*", "**/*team*", "**/*service*", "**/*advisor*",
            "**/*investment*", "**/*alternative*", "**/*1031*", "**/*dst*",
            "**/*blog*", "**/*resource*", "**/*approach*", "**/*philosophy*",
            "**/*offering*", "**/*product*",
          ],
          excludeUrlGlobs: [
            "**/*login*", "**/*portal*", "**/*privacy*", "**/*terms*",
            "**/*careers*", "**/*job*", "**/*.pdf", "**/*.jpg", "**/*.png",
          ],
          maxRequestRetries: 1,
          requestTimeoutSecs: 15,
        }),
      }
    );

    if (!res.ok) {
      console.error("Apify crawl error:", res.status);
      return null;
    }

    const pages = await res.json();
    return analyzeScrapedPages(pages, advisorName, firmName);
  } catch (err) {
    console.error("Apify crawl error:", err);
    return null;
  }
}

// Batch crawl multiple advisor websites
export async function apifyBatchCrawl(advisors: Advisor[]): Promise<Map<string, WebIntelResult>> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) return new Map();

  const results = new Map();

  for (const advisor of advisors) {
    if (!advisor.website_url) continue;
    try {
      const result = await apifyCrawlWebsite(
        advisor.website_url,
        advisor.name,
        advisor.firm_name
      );
      if (result) {
        results.set(advisor.id, result);
      }
      await pause(1000); // Rate limit between crawls
    } catch (err) { console.error("Silent error:", err); }
  }

  return results;
}

// ═══════════════════════════════════════════════════
// ANALYSIS: Extract alt intelligence from scraped pages
// ═══════════════════════════════════════════════════

function analyzeScrapedPages(pages: any[], advisorName: string, firmName: string): WebIntelResult | null {
  if (!pages || !pages.length) return null;

  const result = {
    pagesScraped: pages.length,
    totalTextLength: 0,
    altScore: 0,
    definitiveMatches: [],
    strongMatches: [],
    contextualMatches: [],
    negativeMatches: [],
    sponsorMentions: [],
    blogPosts: [],
    teamBios: [],
    certificationsMentioned: [],
    productPages: [],
    rawContent: "", signals: [] as Signal[], summary: "",
  };

  for (const page of pages) {
    const text = (page.text || page.markdown || page.html || "").toLowerCase();
    const url = page.url || "";
    const title = (page.title || page.metadata?.title || "").toLowerCase();
    result.totalTextLength += text.length;
    result.rawContent += text.slice(0, 5000) + "\n"; // Keep first 5K chars per page

    // Detect page type
    const isBlog = url.includes("blog") || url.includes("article") || url.includes("post") || url.includes("news");
    const isTeam = url.includes("team") || url.includes("about") || url.includes("advisor") || url.includes("bio");
    const isServices = url.includes("service") || url.includes("investment") || url.includes("approach") || url.includes("offering");

    // Scan for alt keywords by tier
    for (const term of ALT_SIGNALS.definitive) {
      if (text.includes(term)) {
        result.definitiveMatches.push({ term, url, context: extractContext(text, term) });
      }
    }
    for (const term of ALT_SIGNALS.strong) {
      if (text.includes(term)) {
        result.strongMatches.push({ term, url, context: extractContext(text, term) });
      }
    }
    for (const term of ALT_SIGNALS.contextual) {
      if (text.includes(term)) {
        result.contextualMatches.push({ term, url });
      }
    }
    for (const term of ALT_SIGNALS.negative) {
      if (text.includes(term)) {
        result.negativeMatches.push({ term, url, context: extractContext(text, term) });
      }
    }

    // Detect sponsor mentions
    for (const sponsor of SPONSOR_NAMES) {
      if (text.includes(sponsor)) {
        result.sponsorMentions.push({ sponsor, url });
      }
    }

    // Extract blog post titles about alts
    if (isBlog) {
      const altTitle = ALT_SIGNALS.definitive.concat(ALT_SIGNALS.strong).some(t => title.includes(t));
      if (altTitle) {
        result.blogPosts.push({ title: page.title || url, url });
      }
    }

    // Check for certification mentions
    if (text.includes("caia") || text.includes("chartered alternative investment analyst")) {
      result.certificationsMentioned.push("CAIA");
    }
    if (text.includes("ccim") || text.includes("certified commercial investment member")) {
      result.certificationsMentioned.push("CCIM");
    }

    // Identify product/offering pages
    if (isServices && result.definitiveMatches.length > 0) {
      result.productPages.push({ url, title: page.title || "" });
    }
  }

  // Deduplicate
  result.definitiveMatches = dedup(result.definitiveMatches, "term");
  result.strongMatches = dedup(result.strongMatches, "term");
  result.sponsorMentions = dedup(result.sponsorMentions, "sponsor");
  result.certificationsMentioned = [...new Set(result.certificationsMentioned)];

  // Calculate score
  result.altScore = calculateWebScore(result);

  // Build signals
  result.signals = buildWebSignals(result);

  // Summary for AI consumption
  result.summary = buildWebSummary(result);

  return result;
}

function calculateWebScore(r: Partial<WebIntelResult>): number {
  let score = 0;

  // Definitive matches are worth the most
  score += Math.min(r.definitiveMatches.length * 5, 30);

  // Strong matches
  score += Math.min(r.strongMatches.length * 3, 15);

  // Sponsor mentions are very strong
  score += Math.min(r.sponsorMentions.length * 5, 15);

  // Blog posts about alts
  score += Math.min(r.blogPosts.length * 4, 12);

  // Certifications
  score += r.certificationsMentioned.length * 5;

  // Negative signals reduce score
  score -= r.negativeMatches.length * 15;

  return Math.max(0, Math.min(score, 50));
}

function buildWebSignals(r: Partial<WebIntelResult>): Signal[] {
  const signals = [];

  if (r.negativeMatches.length > 0) {
    signals.push({
      label: `Website explicitly rejects alts: "${r.negativeMatches[0].term}"`,
      strength: "negative",
    });
    return signals; // Don't bother with positive signals
  }

  if (r.definitiveMatches.length >= 3) {
    const terms = r.definitiveMatches.slice(0, 3).map(m => m.term);
    signals.push({ label: `Website confirms: ${terms.join(", ")}`, strength: "strong" });
  } else if (r.definitiveMatches.length > 0) {
    signals.push({ label: `Website mentions: ${r.definitiveMatches[0].term}`, strength: "moderate" });
  }

  if (r.sponsorMentions.length > 0) {
    const sponsors = [...new Set(r.sponsorMentions.map(m => m.sponsor))].slice(0, 3);
    signals.push({ label: `Names sponsors: ${sponsors.join(", ")}`, strength: "strong" });
  }

  if (r.blogPosts.length > 0) {
    signals.push({ label: `${r.blogPosts.length} alt-related blog post(s)`, strength: "moderate" });
  }

  if (r.productPages.length > 0) {
    signals.push({ label: `Has dedicated alt product/service page`, strength: "strong" });
  }

  return signals;
}

function buildWebSummary(r: Partial<WebIntelResult>): string {
  const parts = [];
  if (r.negativeMatches.length) return `ANTI-ALT: Website explicitly rejects alternative investments.`;
  if (r.definitiveMatches.length) parts.push(`${r.definitiveMatches.length} definitive alt terms found`);
  if (r.sponsorMentions.length) parts.push(`mentions ${r.sponsorMentions.length} alt sponsor(s)`);
  if (r.blogPosts.length) parts.push(`${r.blogPosts.length} alt blog posts`);
  if (r.productPages.length) parts.push(`dedicated alt product page`);
  return parts.join(", ") || "No alt signals found on website";
}

// ═══════════════════════════════════════════════════
// STATE-REGISTERED RIA SEARCH
// Sub-$100M AUM advisors registered with states, not SEC
// Uses IAPD which includes both SEC and state-registered
// ═══════════════════════════════════════════════════

export async function searchStateRegisteredRIAs(state: string, city?: string): Promise<any[]> {
  // IAPD actually includes state-registered advisors
  // We can also use NASAA (North American Securities Administrators Association)
  // or individual state databases

  // Free approach: IAPD search with state filter
  try {
    const res = await fetch(
      `https://api.adviserinfo.sec.gov/IAPD/Content/Search/api/AdviserSearch?state=${state}${city ? `&city=${city}` : ""}&isStateRegistered=true`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; AdvisorScout/1.0)",
          Referer: "https://adviserinfo.sec.gov/",
        },
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.Results || []).map(r => ({
      firmName: r.OrgNm || r.BusNm || "",
      firmCRD: r.OrgPK?.toString() || "",
      city: r.City || "",
      state: r.State || "",
      isStateRegistered: true,
      isSECRegistered: false,
      status: r.StatusDesc || "",
    }));
  } catch (err) {
    console.error(`State RIA search error for ${state}:`, err);
    return [];
  }
}

// Also search FINRA BrokerCheck for state-registered RIAs
// BrokerCheck includes investment adviser reps regardless of SEC vs state
export async function searchStateAdvisorsViaBrokerCheck(state: string, city?: string, radius: number = 50): Promise<any[]> {
  try {
    const res = await fetch(
      `https://api.brokercheck.finra.org/search/individual?query=investment+adviser&filter=currentEmployments.branchState=${state}${city ? `,currentEmployments.branchCity=${city}` : ""}&hl=true&nrows=50&start=0&r=${radius}&sort=score+desc&wt=json`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; AdvisorScout/1.0)",
        },
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.hits?.hits || []).map(h => {
      const s = h._source || h;
      return {
        name: `${s.firstName || ""} ${s.lastName || ""}`.trim(),
        crd: s.individualId?.toString() || "",
        firmName: s.currentEmployments?.[0]?.firmName || "",
        firmCRD: s.currentEmployments?.[0]?.firmId?.toString() || "",
        branchCity: s.currentEmployments?.[0]?.branchCity || "",
        branchState: s.currentEmployments?.[0]?.branchState || "",
        iaReg: s.iaReg,
        bdReg: s.bdReg,
      };
    });
  } catch { return []; }
}

// ═══════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════

function extractContext(text: string, term: string, chars: number = 120): string {
  const idx = text.indexOf(term);
  if (idx === -1) return "";
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + term.length + chars - 40);
  return "..." + text.slice(start, end).trim() + "...";
}

function dedup<T extends Record<string, any>>(arr: T[], key: keyof T): T[] {
  const seen = new Set();
  return arr.filter(item => {
    const val = item[key];
    if (seen.has(val)) return false;
    seen.add(val);
    return true;
  });
}

function ensureHttps(url: string): string {
  if (!url) return "";
  if (url.startsWith("http")) return url;
  return `https://${url}`;
}

function pause(ms: number): Promise<void> { return new Promise(r => setTimeout(r, ms)); }

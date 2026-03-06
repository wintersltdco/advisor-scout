import type { Signal, Advisor, ADVFirm, ADVIndividual, SalesCompEntry, SalesCompResult, BrokerCheckIndividual, BrokerCheckFirm, InvestmentAllocations, AllocationAnalysis, DisclosureAnalysis, FundAnalysis, ADVCompositeScore, SonnetScoreResult, WebIntelResult, FormDOffering, RIAIssuerData, GeminiBrochureResult, MasterSearchResult, FundProspectType } from "./types";
// ═══════════════════════════════════════════════════
// FINRA BrokerCheck Integration
// Uses the undocumented public JSON API + optional Apify actor
// ═══════════════════════════════════════════════════

const BC_BASE = "https://api.brokercheck.finra.org";

// Search individuals via BrokerCheck public API
export async function searchBrokerCheck({ query, state, city, radius = 25, limit = 200, offset = 0 }: { query?: string; state?: string; city?: string; radius?: number; limit?: number; offset?: number }): Promise<{ hits: BrokerCheckIndividual[]; total: number }> {
  // BrokerCheck has two search modes:
  // 1. By filter (state/city) — uses the filter param
  // 2. By location text — uses the query param with city name
  // For best results with cities like "Las Vegas", use location in query
  const searchQuery = city ? `${query || "financial advisor"} ${city}` : (query || "financial advisor");

  const params = new URLSearchParams({
    query: searchQuery,
    filter: state ? `currentEmployments.branchState=${state}` : "",
    hl: "true",
    nrows: Math.min(limit, 500).toString(),
    start: offset.toString(),
    r: radius.toString(),
    sort: "score+desc",
    wt: "json",
  });

  try {
    const res = await fetch(`${BC_BASE}/search/individual?${params}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Referer": "https://brokercheck.finra.org/", "Origin": "https://brokercheck.finra.org",
      },
    });

    if (!res.ok) {
      console.error("BrokerCheck search failed:", res.status);
      return { hits: [], total: 0 };
    }

    const data = await res.json();
    const hits = (data.hits?.hits || []).map(parseIndividualHit);
    console.log(`BrokerCheck: ${hits.length} hits`); return { hits, total: data.hits?.total || 0 };
  } catch (err) {
    console.error("BrokerCheck search error:", err);
    return { hits: [], total: 0 };
  }
}

// Get detailed individual profile
export async function getIndividualDetail(crd: string): Promise<any> {
  try {
    const res = await fetch(`${BC_BASE}/individual/summary/${crd}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Referer": "https://brokercheck.finra.org/", "Origin": "https://brokercheck.finra.org",
      },
    });

    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// Search firms
export async function searchFirms({ query, state, limit = 20 }: { query?: string; state?: string; limit?: number }): Promise<{ hits: BrokerCheckFirm[]; total: number }> {
  const params = new URLSearchParams({
    query: query || "",
    filter: state ? `currentEmployments.branchState=${state}` : "",
    hl: "true",
    nrows: limit.toString(),
    start: "0",
    sort: "score+desc",
    wt: "json",
  });

  try {
    const res = await fetch(`${BC_BASE}/search/firm?${params}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Referer": "https://brokercheck.finra.org/", "Origin": "https://brokercheck.finra.org",
      },
    });

    if (!res.ok) return { hits: [], total: 0 };
    const data = await res.json();
    return {
      hits: (data.hits?.hits || []).map(parseFirmHit),
      total: data.hits?.total || 0,
    };
  } catch {
    return { hits: [], total: 0 };
  }
}

// ── Apify FINRA scraper for bulk data ──
export async function apifyScrape(crdNumbers: string[]): Promise<any> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) return null;

  const actorId = process.env.APIFY_FINRA_ACTOR_ID || "parseforge~finra-brokercheck-scraper";

  try {
    const res = await fetch(
      `https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items?token=${token}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crdNumbers: crdNumbers,
          searchType: "individual",
        }),
      }
    );

    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// ── Helpers ──

function buildFilter(state?: string, city?: string): string {
  const parts = [];
  if (state) parts.push(`currentEmployments.branchState=${state}`);
  if (city) parts.push(`currentEmployments.branchCity=${city}`);
  return parts.join(",");
}

function parseIndividualHit(hit: any): any {
  const src = hit._source || hit;
  const employment = src.currentEmployments?.[0] || {};

  // Determine registration type
  let regType: string = "Unknown";
  const iaReg = src.iaReg === "Y" || src.iaReg === true;
  const bdReg = src.bdReg === "Y" || src.bdReg === true;
  if (iaReg && bdReg) regType = "Hybrid";
  else if (iaReg) regType = "RIA";
  else if (bdReg) regType = "BD";

  return {
    name: `${src.firstName || ""} ${src.lastName || ""}`.trim(),
    crd: src.individualId?.toString() || src.bc_individual_id?.toString() || "",
    regType,
    firmName: employment.firmName || "",
    firmCRD: employment.firmId?.toString() || "",
    branchCity: employment.branchCity || "",
    branchState: employment.branchState || "",
    numDisclosures: src.disclosureCount || 0,
    numLicenses: src.licenseCount || 0,
    yearsExperience: src.industryExperienceYears || 0,
    designations: src.designations || [],
  };
}

function parseFirmHit(hit: any): BrokerCheckFirm {
  const src = hit._source || hit;
  return {
    name: src.firmName || src.bc_firm_name || "",
    crd: src.firmId?.toString() || src.bc_firm_id?.toString() || "",
    city: src.mainOfficeCity || "",
    state: src.mainOfficeState || "",
    numBranches: src.branchOfficeCount || 0,
    numReps: src.registeredRepCount || 0,
  };
}

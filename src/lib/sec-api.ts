import type { Signal, Advisor, ADVFirm, ADVIndividual, SalesCompEntry, SalesCompResult, BrokerCheckIndividual, BrokerCheckFirm, InvestmentAllocations, AllocationAnalysis, DisclosureAnalysis, FundAnalysis, ADVCompositeScore, SonnetScoreResult, WebIntelResult, FormDOffering, RIAIssuerData, GeminiBrochureResult, MasterSearchResult, FundProspectType } from "./types";
// ═══════════════════════════════════════════════════
// SEC Data Integration — FREE public sources + Gemini processing
// No paid API key needed for basic functionality
// Optional sec-api.io for enhanced full-text search
// ═══════════════════════════════════════════════════

// ── FREE: SEC EDGAR Full-Text Search ──
export async function searchEDGAR(query: string, forms: string = "ADV", from: number = 0, size: number = 50): Promise<{ hits: any[]; total: number }> {
  const params = new URLSearchParams({
    q: query, forms,
    dateRange: "custom", startdt: "2023-01-01",
    enddt: new Date().toISOString().split("T")[0],
    from: from.toString(), size: size.toString(),
  });
  try {
    const res = await fetch(`https://efts.sec.gov/LATEST/search-index?${params}`, {
      headers: { "User-Agent": "AdvisorScout/1.0 (research@example.com)", Accept: "application/json" },
    });
    if (!res.ok) return { hits: [], total: 0 };
    const data = await res.json();
    return { hits: (data.hits || []).map(h => ({
      entityName: h.entity_name || "", fileNumber: h.file_num || "",
      dateFiled: h.file_date || "", formType: h.form_type || "",
      filingUrl: h.file_url ? `https://www.sec.gov${h.file_url}` : "", snippet: h.highlights || "",
    })), total: data.total?.value || 0 };
  } catch (err) { console.error("EDGAR error:", err); return { hits: [], total: 0 }; }
}

export async function searchAltFirmsEDGAR(): Promise<{ hits: any[]; total: number }> {
  const q = ['"1031 exchange"', '"delaware statutory trust"', '"alternative investment"',
    '"non-traded REIT"', '"private placement"', '"opportunity zone"', '"real estate syndication"'].join(" OR ");
  return searchEDGAR(q, "ADV", 0, 100);
}

// ── FREE: IAPD Direct Search (adviserinfo.sec.gov) ──
export async function searchIAPDDirect({ firmName, state, city }: { firmName?: string; state?: string; city?: string }): Promise<any[]> {
  // IAPD AdviserSearch requires specific parameter format
  const params = new URLSearchParams();
  if (firmName) params.set("query", firmName);
  if (state) params.set("state", state);
  // Add owner/type filters to get more results
  params.set("ownr", ""); // all ownership types
  params.set("pageSize", "50");

  const url = `https://api.adviserinfo.sec.gov/IAPD/Content/Search/api/AdviserSearch?${params}`;
  console.log(`IAPD search: ${url}`);

  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: "https://adviserinfo.sec.gov/",
        Origin: "https://adviserinfo.sec.gov",
      },
    });
    if (!res.ok) {
      console.error(`IAPD failed: ${res.status} ${res.statusText}`);
      return [];
    }
    const data = await res.json();
    const results = (data.Results || []).map((r: any) => ({
      firmName: r.OrgNm || r.BusNm || "", firmCRD: r.OrgPK?.toString() || "",
      city: r.City || "", state: r.State || "", secNumber: r.SECNb || "", status: r.StatusDesc || "",
    }));
    console.log(`IAPD returned ${results.length} firms for state=${state}`);
    return results;
  } catch (err: any) { console.error("IAPD error:", err.message); return []; }
}

export async function getIAPDIndividual(crd: string): Promise<any> {
  try {
    const res = await fetch(`https://api.adviserinfo.sec.gov/IAPD/Content/Search/api/IndividualSearch?indvlPK=${crd}`, {
      headers: { Accept: "application/json", Referer: "https://adviserinfo.sec.gov/" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

export async function getIAPDFirmDetail(firmCRD: string): Promise<any> {
  try {
    const res = await fetch(`https://api.adviserinfo.sec.gov/IAPD/Content/Search/api/AdviserDetail?FirmPK=${firmCRD}`, {
      headers: { Accept: "application/json", Referer: "https://adviserinfo.sec.gov/" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

// ── OPTIONAL PAID: sec-api.io enhanced search ──
export async function searchFormADV_Paid({ states = [], city, fullTextQuery, minAUM, from = 0, size = 50 }: { states?: string[]; city?: string; fullTextQuery?: string; minAUM?: number; from?: number; size?: number }): Promise<any> {
  const apiKey = process.env.SEC_API_KEY;
  if (!apiKey) return null;
  const cond = [];
  if (states.length) cond.push(`MainAddr.Stcd:(${states.map(s => `"${s}"`).join(" OR ")})`);
  if (city) cond.push(`MainAddr.City:"${city}"`);
  if (minAUM) cond.push(`FormInfo.Part1A.Item5F.Q5F2C:[${minAUM} TO *]`);
  if (fullTextQuery) cond.push(`(${fullTextQuery})`);
  cond.push(`Rgstn.St:"APPROVED"`);
  try {
    const res = await fetch("https://api.sec-api.io/form-adv", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: apiKey },
      body: JSON.stringify({ query: cond.join(" AND "), from, size }),
    });
    if (!res.ok) throw new Error(`sec-api.io: ${res.status}`);
    return await res.json();
  } catch (err) { console.error("sec-api.io error:", err); return null; }
}

// ═══════════════════════════════════════════════════
// GEMINI 2.5 PRO: Process bulk SEC data (1M context)
// ═══════════════════════════════════════════════════
export async function geminiProcessSECData(firmData: any[], advisorProfiles: any[]): Promise<any[] | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;

  // Use Gemini's massive context to process the full dataset
  const prompt = `You are analyzing SEC Form ADV data to identify financial advisors who personally use alternative investments (1031 exchanges, DSTs, non-traded REITs, private placements, opportunity zones, real estate syndications, private equity, private credit, interval funds, BDCs).

CRITICAL RULES:
- Firm ADV mentioning alts does NOT mean every rep does alts. A 50-person firm might have 2 alt specialists.
- Exception: Solo firms (1-3 reps) — the individual IS the firm.
- Higher average account size = more accredited investors = more likely alt users.
- Hybrid registrations (BD+RIA) are prime alt prospects.
- EXCLUDE anyone clearly not in alts: pure retirement plan consultants, passive index advocates, insurance-only, group plan specialists.

For each advisor worth pursuing, return this JSON array:
[{"name":"...","firmName":"...","firmCRD":"...","crd":"...","repsAtFirm":0,"avgClientSize":0,"regType":"Hybrid","altLikelihood":"high","altProducts":["1031","DSTs"],"reasoning":"1 sentence","signals":["signal1"]}]

ONLY include advisors with medium or high alt likelihood. Exclude everyone else.

FIRM DATA (${firmData.length} firms):
${JSON.stringify(firmData).slice(0, 800000)}

ADVISOR PROFILES (${advisorProfiles.length} individuals):
${JSON.stringify(advisorProfiles).slice(0, 800000)}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-pro:generateContent?key=${key}`,
      { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 8192, temperature: 0.1 } }),
      }
    );
    if (!res.ok) { console.error("Gemini error:", await res.text()); return null; }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\[[\s\S]*\]/);
    return match ? JSON.parse(match[0]) : null;
  } catch (err) { console.error("Gemini error:", err); return null; }
}

// Gemini: Analyze individual firm ADV brochure (can handle very long docs)
export async function geminiAnalyzeBrochure(brochureText: string, firmName: string): Promise<GeminiBrochureResult | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;

  const prompt = `Analyze this Form ADV brochure for "${firmName}":
1. Does this firm offer alternative investments? (1031, DSTs, non-traded REITs, private placements, syndications, OZ, PE, private credit)
2. What specific alt products?
3. Client types? (HNW, accredited, institutional, retail)
4. Compensation model? (fee-only, commission, both/hybrid)

ONLY JSON response:
{"offersAlts":true,"altProducts":["1031 exchanges","DSTs"],"clientTypes":["HNW"],"compensation":"hybrid","confidence":"high","summary":"1-2 sentences"}

BROCHURE:
${brochureText.slice(0, 500000)}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-pro:generateContent?key=${key}`,
      { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1024, temperature: 0.1 } }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  } catch { return null; }
}

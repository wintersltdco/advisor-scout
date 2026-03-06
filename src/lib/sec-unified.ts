import type { Signal, Advisor, ADVFirm, ADVIndividual, SalesCompEntry, SalesCompResult, BrokerCheckIndividual, BrokerCheckFirm, InvestmentAllocations, AllocationAnalysis, DisclosureAnalysis, FundAnalysis, ADVCompositeScore, SonnetScoreResult, WebIntelResult, FormDOffering, RIAIssuerData, GeminiBrochureResult, MasterSearchResult, FundProspectType } from "./types";
// ═══════════════════════════════════════════════════
// SEC API Unified Client
// Orchestrates: Form ADV, Form D, Full-Text, Entities, Enforcement
// Free tier: 100 credits per API endpoint
// ═══════════════════════════════════════════════════

const BASE = "https://api.sec-api.io";

function getKey(): string {
  const k = process.env.SEC_API_KEY;
  if (!k) throw new Error("SEC_API_KEY not set");
  return k;
}

async function secPost(endpoint: string, body: Record<string, any>): Promise<any> {
  const res = await fetch(`${BASE}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": getKey() },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.text();
    console.error(`SEC API ${endpoint} error ${res.status}:`, err);
    return null;
  }
  return res.json();
}

// ═══════════════════════════════════════════════════
// 1. FORM ADV — Advisor firms, brochures, Schedule D
//    PRIORITY: HIGH — backbone of search
//    Credits: use ~20-30 of 100
// ═══════════════════════════════════════════════════

// Search firms whose ADV brochures mention alt keywords
export async function searchAltAdvisors({ states, city, from = 0, size = 50 }: { states?: string[]; city?: string; from?: number; size?: number }): Promise<ADVFirm[]> {
  const altQ = [
    '"alternative investment"', '"1031 exchange"', '"delaware statutory trust"',
    '"DST"', '"private placement"', '"non-traded REIT"', '"opportunity zone"',
    '"real estate syndication"', '"private equity"', '"interval fund"',
    '"private credit"', '"Reg D"', '"accredited investor"',
    '"tenant in common"', '"like-kind exchange"',
  ].join(" OR ");

  const conditions = [`(${altQ})`, 'Rgstn.St:"APPROVED"'];
  if (states?.length) conditions.push(`MainAddr.Stcd:(${states.map(s => `"${s}"`).join(" OR ")})`);
  if (city) conditions.push(`MainAddr.City:"${city}"`);

  const data = await secPost("/form-adv", {
    query: conditions.join(" AND "),
    from, size,
    sort: [{ "FormInfo.Part1A.Item5F.Q5F2C": { order: "desc" } }], // Sort by AUM
  });

  if (!data?.filings) return [];
  return data.filings.map(parseADVFiling);
}

// Get individuals at a firm
export async function getADVIndividuals(firmCRD: string, from: number = 0, size: number = 50): Promise<ADVIndividual[]> {
  const data = await secPost("/form-adv/individuals", {
    query: `FirmCrdNb:${firmCRD}`,
    from, size,
  });
  if (!data?.filings) return [];
  return data.filings.map(ind => ({
    name: `${ind.Indvl?.FrstNm || ""} ${ind.Indvl?.LstNm || ""}`.trim(),
    crd: ind.Indvl?.IndvlPK?.toString() || "",
    firmCRD,
    exams: ind.Indvl?.Exms || [],
    designations: ind.Indvl?.Dsgntns || [],
    currentEmployers: ind.Indvl?.CrntEmps || [],
  }));
}

function parseADVFiling(f: any): ADVFirm {
  const info = f.Info || {};
  const form = f.FormInfo?.Part1A || {};
  const addr = info.MainAddr || {};
  const aum = form?.Item5F?.Q5F2C || 0;
  const accounts = form?.Item5F?.Q5F2F || 0;

  // Brochure analysis
  const brochures = f.Brochures || [];
  const brochureNames = brochures.map(b => b.name || b.BrchrNm || "");
  const altBrochures = brochureNames.filter(n => {
    const low = n.toLowerCase();
    return ["alternative", "1031", "dst", "real estate", "private", "reit", "exchange"].some(k => low.includes(k));
  });

  // Schedule D: private funds
  const privateFunds = f.FormInfo?.SchD?.PrivateFunds || [];
  const altFunds = privateFunds.filter(fund => {
    const name = (fund.Name || fund.FundNm || "").toLowerCase();
    return ["real estate", "property", "credit", "equity", "alternative", "opportunity"].some(k => name.includes(k));
  });

  // Compensation — Item 5E
  const comp = form?.Item5E || {};
  const hasCommission = comp?.Cmsn || comp?.PrfrmncFees || false;
  const hasFeeOnly = comp?.HrlyFees || comp?.FxdFees || comp?.PerctAUM || false;

  return {
    firmName: info.BusNm || info.LglNm || "Unknown",
    firmCRD: info.FirmCrdNb?.toString() || "",
    state: addr.Stcd || "",
    city: addr.City || "",
    repsAtFirm: form?.Item5A?.TtlEmp || 1,
    aum: Math.round(aum / 1e6),
    totalAccounts: accounts,
    avgClientSize: accounts > 0 ? Math.round(aum / accounts) : 0,
    website: info.WebAddr || null,
    secNumber: info.SECNb || "",
    brochureNames,
    altBrochures,
    hasAltBrochures: altBrochures.length > 0,
    privateFunds: altFunds.map(f => ({ name: f.Name || f.FundNm, grossAssets: f.GrossAssetVal })),
    hasPrivateFunds: altFunds.length > 0,
    compensation: hasCommission && hasFeeOnly ? "Hybrid" : hasCommission ? "Commission" : "Fee-only",
    rawFiling: f,
  };
}

// ═══════════════════════════════════════════════════
// 2. FORM D — Sales compensation proof
//    PRIORITY: HIGH — confirmed alt sellers
//    Credits: use ~30-40 of 100
// ═══════════════════════════════════════════════════

const ALT_SPONSORS = [
  "Inland Private Capital", "ExchangeRight", "Passco Companies",
  "Carter Validus", "Cantor Fitzgerald", "KBS Real Estate",
  "American Realty Capital", "Griffin-American", "NexPoint",
  "Blackstone Real Estate Income", "Starwood Real Estate Income",
  "Hines Real Estate", "Blue Owl", "Ares Real Estate",
  "Cliffwater", "Apollo", "Brookfield", "Oaktree",
];

// Search all DST/TIC/alt offerings for sales comp recipients
export async function searchAltFormD(size: number = 50): Promise<any[]> {
  const data = await secPost("/form-d", {
    query: 'offeringData.typesOfSecuritiesOffered.isTenantInCommonType:true OR primaryIssuer.entityName:("DST" OR "Delaware Statutory Trust" OR "1031" OR "Exchange" OR "NNN" OR "Net Lease")',
    from: 0, size,
    sort: [{ filedAt: { order: "desc" } }],
  });
  return data?.offerings || [];
}

// Search by specific sponsor
export async function searchFormDByIssuer(name: string, size: number = 20): Promise<any[]> {
  const data = await secPost("/form-d", {
    query: `primaryIssuer.entityName:"${name}"`,
    from: 0, size,
    sort: [{ filedAt: { order: "desc" } }],
  });
  return data?.offerings || [];
}

// Search by BD CRD in sales comp
export async function searchFormDByCRD(crd: string, size: number = 20): Promise<any[]> {
  const data = await secPost("/form-d", {
    query: `offeringData.salesCompensationList.recipient.recipientCRDNumber:"${crd}" OR offeringData.salesCompensationList.recipient.associatedBDCRDNumber:"${crd}"`,
    from: 0, size,
    sort: [{ filedAt: { order: "desc" } }],
  });
  return data?.offerings || [];
}

// Build the master sales comp lookup map
export async function buildSalesCompMap(): Promise<Map<string, SalesCompEntry>> {
  const map: Map<string, any> = new Map(); // CRD → { name, bd, offerings[] }

  // 1. Get all DST/TIC offerings
  const dstOfferings = await searchAltFormD(50);
  if (dstOfferings) extractComp(dstOfferings, map);

  // 2. Search top sponsors (use ~15 credits)
  for (const sponsor of ALT_SPONSORS.slice(0, 15)) {
    try {
      const offerings = await searchFormDByIssuer(sponsor, 10);
      if (offerings) extractComp(offerings, map, sponsor);
      await pause(200);
    } catch (err) { console.error("Silent error:", err); }
  }

  console.log(`Sales comp map: ${map.size} unique CRDs across alt offerings`);
  return map;
}

function extractComp(offerings: any[], map: Map<string, SalesCompEntry>, sponsorLabel?: string): void {
  for (const o of offerings) {
    const issuer = o.primaryIssuer?.entityName || sponsorLabel || "Unknown";
    const filed = (o.filedAt || "").split("T")[0];
    const amount = o.offeringData?.offeringSalesAmounts?.totalOfferingAmount || 0;
    const recipients = o.offeringData?.salesCompensationList?.recipient || [];

    for (const r of recipients) {
      const crds = [r.recipientCRDNumber, r.associatedBDCRDNumber].filter(Boolean);
      for (const crd of crds) {
        const entry: any = map.get(crd) || {
          recipientName: r.recipientName || "",
          bdName: r.associatedBDName || "",
          bdCRD: r.associatedBDCRDNumber || "",
          individualCRD: r.recipientCRDNumber || "",
          states: new Set(),
          offerings: [],
          totalComp: 0,
        };
        entry.offerings.push({ issuer, filed, amount, type: o.offeringData?.typesOfSecuritiesOffered?.isTenantInCommonType ? "DST/TIC" : "Other Alt" });
        for (const s of (r.statesOfSolicitationList || [])) {
          if (s.value) entry.states instanceof Set && entry.states.add(s.value);
        }
        map.set(crd, entry);
      }
    }
  }
}

// Lookup function for scoring
export function checkSalesComp(map: Map<string, SalesCompEntry>, individualCRD: string, firmCRD: string): SalesCompResult | null {
  const byIndiv = map.get(individualCRD);
  const byFirm = map.get(firmCRD);
  if (!byIndiv && !byFirm) return null;
  const entry = byIndiv || byFirm;
  const sponsors = [...new Set(entry.offerings.map(o => o.issuer))];
  return {
    confirmed: true,
    matchType: byIndiv ? "individual" : "firm",
    recipientName: entry.recipientName,
    bdName: entry.bdName,
    offeringCount: entry.offerings.length,
    sponsors: sponsors.slice(0, 5),
    states: [...entry.states],
    recentOfferings: entry.offerings.slice(0, 5),
    summary: `CONFIRMED: Sales comp in ${entry.offerings.length} offering${entry.offerings.length > 1 ? "s" : ""} from ${sponsors.slice(0, 3).join(", ")}${sponsors.length > 3 ? ` +${sponsors.length - 3} more` : ""}`,
  };
}

// ═══════════════════════════════════════════════════
// 3. FULL-TEXT SEARCH — Catch everything else
//    PRIORITY: MEDIUM — finds mentions in any filing
//    Credits: use ~10-15 of 100
// ═══════════════════════════════════════════════════

export async function fullTextSearch(query: string, forms: string = "ADV", from: number = 0, size: number = 20): Promise<any[]> {
  const data = await secPost("/search-index", {
    query,
    forms,
    dateRange: { startdt: "2022-01-01", enddt: new Date().toISOString().split("T")[0] },
    from, size,
  });
  return data?.filings || data?.hits || [];
}

// Search for a specific advisor/firm name in alt-related filings
export async function searchAdvisorInFilings(name: string, firmName: string): Promise<any[]> {
  const query = `"${name}" AND ("alternative investment" OR "1031" OR "DST" OR "private placement")`;
  return fullTextSearch(query, "", 0, 10);
}

// ═══════════════════════════════════════════════════
// 4. ENFORCEMENT — Risk/compliance flags
//    PRIORITY: LOW — but important for due diligence
//    Credits: use ~5 of 100
// ═══════════════════════════════════════════════════

export async function checkEnforcement(name: string): Promise<any[]> {
  try {
    const data = await secPost("/enforcement-actions", {
      query: `"${name}"`,
      from: 0, size: 5,
    });
    return data?.actions || data?.enforcementActions || [];
  } catch { return []; }
}

// ═══════════════════════════════════════════════════
// 5. EDGAR ENTITIES — Resolve CIK/entity lookups
//    PRIORITY: LOW — utility for cross-referencing
//    Credits: use ~5 of 100
// ═══════════════════════════════════════════════════

export async function lookupEntity(name: string): Promise<any[]> {
  try {
    const data = await secPost("/edgar-entities", {
      query: `name:"${name}"`,
      from: 0, size: 5,
    });
    return data?.entities || [];
  } catch { return []; }
}

// Check if an RIA has filed their OWN Form D (they run a private fund)
export async function checkRIAAsIssuer(firmName: string, firmCIK?: string): Promise<RIAIssuerData | null> {
  const query = firmCIK
    ? `primaryIssuer.cik:"${firmCIK}"`
    : `primaryIssuer.entityName:"${firmName}"`;

  const data = await secPost("/form-d", {
    query,
    from: 0, size: 10,
    sort: [{ filedAt: { order: "desc" } }],
  });

  if (!data?.offerings?.length) return null;
  return {
    isIssuer: true,
    offeringCount: data.offerings.length,
    offerings: data.offerings.slice(0, 5).map(o => ({
      name: o.primaryIssuer?.entityName,
      amount: o.offeringData?.offeringSalesAmounts?.totalOfferingAmount,
      filed: (o.filedAt || "").split("T")[0],
      type: o.offeringData?.typesOfSecuritiesOffered,
      investors: o.offeringData?.investors?.totalNumberAlreadyInvested,
    })),
    summary: `RIA has filed ${data.offerings.length} Form D offering${data.offerings.length > 1 ? "s" : ""} as issuer — they RUN alt funds`,
  };
}

// ═══════════════════════════════════════════════════
// 6. FILING DOWNLOAD — Get actual brochure PDFs
//    for Gemini to analyze full content
//    Credits: use ~5-10 of 100
// ═══════════════════════════════════════════════════

export async function downloadFiling(filingUrl: string): Promise<string | null> {
  try {
    const res = await fetch(`${BASE}/filing-reader?url=${encodeURIComponent(filingUrl)}`, {
      headers: { Accept: "application/json", Authorization: getKey() },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch { return null; }
}

// ═══════════════════════════════════════════════════
// MASTER SEARCH — Orchestrates everything
// Budget: ~70 of 100 credits per full search
// ═══════════════════════════════════════════════════

export async function masterSearch({ states, city }: { states: string[]; city?: string }): Promise<MasterSearchResult> {
  const results = {
    firms: [],
    salesCompMap: new Map(),
    riaIssuers: [],
    enforcement: [], individuals: [] as any[],
    creditsEstimate: 0,
  };

  // Step 1: Form ADV search (1 credit)
  console.log("Step 1: Searching Form ADV for alt-focused firms...");
  results.firms = await searchAltAdvisors({ states, city, size: 50 });
  results.creditsEstimate += 1;
  console.log(`  Found ${results.firms.length} firms`);

  // Step 2: Build sales comp map from Form D (1 + ~15 credits)
  console.log("Step 2: Building Form D sales comp map...");
  results.salesCompMap = await buildSalesCompMap();
  results.creditsEstimate += 16;
  console.log(`  Found ${results.salesCompMap.size} unique CRDs with confirmed alt sales`);

  // Step 3: Check if any firms are Form D issuers (they run funds)
  console.log("Step 3: Checking for RIA-as-issuer Form D filings...");
  for (const firm of results.firms.slice(0, 10)) {
    try {
      const issuerData = await checkRIAAsIssuer(firm.firmName);
      if (issuerData) {
        results.riaIssuers.push({ firmCRD: firm.firmCRD, ...issuerData });
        firm.isFormDIssuer = true;
        firm.formDIssuerData = issuerData;
      }
      await pause(200);
      results.creditsEstimate += 1;
    } catch (err) { console.error("Silent error:", err); }
  }
  console.log(`  Found ${results.riaIssuers.length} RIA issuers`);

  // Step 4: Get individual reps for top firms (costs 1 credit per firm)
  console.log("Step 4: Getting individual reps for top firms...");
  const individuals = [];
  for (const firm of results.firms.slice(0, 20)) {
    if (!firm.firmCRD) continue;
    try {
      const reps = await getADVIndividuals(firm.firmCRD, 30);
      for (const rep of reps) {
        individuals.push({ ...rep, firmData: firm });
      }
      await pause(200);
      results.creditsEstimate += 1;
    } catch (err) { console.error("Silent error:", err); }
  }
  results.individuals = individuals;
  console.log(`  Found ${individuals.length} individual reps`);

  console.log(`Total estimated credits used: ~${results.creditsEstimate}`);
  return results;
}

function pause(ms: number): Promise<void> { return new Promise(r => setTimeout(r, ms)); }

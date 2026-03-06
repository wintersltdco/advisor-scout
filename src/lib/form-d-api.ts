import type { Signal, Advisor, ADVFirm, ADVIndividual, SalesCompEntry, SalesCompResult, BrokerCheckIndividual, BrokerCheckFirm, InvestmentAllocations, AllocationAnalysis, DisclosureAnalysis, FundAnalysis, ADVCompositeScore, SonnetScoreResult, WebIntelResult, FormDOffering, RIAIssuerData, GeminiBrochureResult, MasterSearchResult, FundProspectType } from "./types";
// ═══════════════════════════════════════════════════
// SEC Form D API — Sales Compensation Data
// This is the PROOF layer: identifies BDs and reps
// who received sales comp for specific alt offerings
// ═══════════════════════════════════════════════════

const FORM_D_ENDPOINT = "https://api.sec-api.io/form-d";

// Major DST / Alt sponsors to search for
// Their Form D filings list every BD that sold their products
export const ALT_SPONSORS = [
  // DST Sponsors
  "Inland Private Capital",
  "ExchangeRight",
  "Passco Companies",
  "Carter Validus",
  "Black Creek Group",
  "Steadfast Apartment REIT",
  "Cantor Fitzgerald",
  "KBS Real Estate Investment Trust",
  "Cole Credit Property Trust",
  "American Realty Capital",
  "Griffin-American Healthcare",
  "NexPoint",
  // Non-Traded REIT Sponsors
  "Blackstone Real Estate Income Trust",
  "Starwood Real Estate Income Trust",
  "Ares Real Estate Group",
  "Hines Real Estate Investment Trust",
  "Nuveen Churchill",
  "Blue Owl Capital",
  // Interval Fund / Private Credit
  "Cliffwater",
  "Owl Rock",
  "Apollo Senior Floating Rate",
  "Ares Management",
  // PE Real Estate
  "Blackstone",
  "Brookfield Asset Management",
  "Carlyle Real Estate",
  "Oaktree Capital",
  // Oil & Gas
  "EV Energy Partners",
  "Ridgewood Energy",
];

// Search Form D filings for a specific sponsor's offerings
export async function searchFormDByIssuer(issuerName: string, size: number = 50): Promise<any[] | null> {
  const apiKey = process.env.SEC_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(FORM_D_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": apiKey },
      body: JSON.stringify({
        query: `primaryIssuer.entityName:"${issuerName}"`,
        from: 0,
        size,
        sort: [{ filedAt: { order: "desc" } }],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return data.offerings || [];
  } catch (err) {
    console.error(`Form D search error for ${issuerName}:`, err);
    return null;
  }
}

// Search Form D for DST/TIC-type offerings specifically
export async function searchDSTOfferings(size: number = 50): Promise<any[] | null> {
  const apiKey = process.env.SEC_API_KEY;
  if (!apiKey) return null;

  try {
    // TIC (Tenant in Common) and DST offerings are often filed as
    // isTenantInCommonType:true or have "DST" / "1031" in entity name
    const res = await fetch(FORM_D_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": apiKey },
      body: JSON.stringify({
        query:
          'offeringData.typesOfSecuritiesOffered.isTenantInCommonType:true OR primaryIssuer.entityName:("DST" OR "1031" OR "Delaware Statutory Trust" OR "Exchange" OR "NNN")',
        from: 0,
        size,
        sort: [{ filedAt: { order: "desc" } }],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return data.offerings || [];
  } catch (err) {
    console.error("DST offering search error:", err);
    return null;
  }
}

// Search for all offerings where a specific BD received sales comp
export async function searchFormDByBD(bdName: string, size: number = 50): Promise<any[] | null> {
  const apiKey = process.env.SEC_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(FORM_D_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": apiKey },
      body: JSON.stringify({
        query: `offeringData.salesCompensationList.recipient.associatedBDName:"${bdName}"`,
        from: 0,
        size,
        sort: [{ filedAt: { order: "desc" } }],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return data.offerings || [];
  } catch (err) {
    console.error(`Form D BD search error for ${bdName}:`, err);
    return null;
  }
}

// Search by CRD number in sales compensation
export async function searchFormDByCRD(crdNumber: string, size: number = 50): Promise<any[] | null> {
  const apiKey = process.env.SEC_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(FORM_D_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": apiKey },
      body: JSON.stringify({
        query: `offeringData.salesCompensationList.recipient.recipientCRDNumber:"${crdNumber}" OR offeringData.salesCompensationList.recipient.associatedBDCRDNumber:"${crdNumber}"`,
        from: 0,
        size,
        sort: [{ filedAt: { order: "desc" } }],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return data.offerings || [];
  } catch (err) {
    console.error(`Form D CRD search error for ${crdNumber}:`, err);
    return null;
  }
}

// ═══════════════════════════════════════════════════
// MASTER FUNCTION: Extract all sales comp recipients
// from alt-related Form D filings
// Returns a map of CRD → confirmed alt activity
// ═══════════════════════════════════════════════════
export async function buildAltSalesCompMap(sponsorNames: string[] | null = null): Promise<Map<string, any>> {
  const apiKey = process.env.SEC_API_KEY;
  if (!apiKey) return new Map();

  const sponsors = sponsorNames || ALT_SPONSORS;
  const compMap = new Map(); // CRD → { name, bdName, bdCRD, offerings: [...] }

  // Search DST/TIC offerings directly
  const dstOfferings = await searchDSTOfferings(50);
  if (dstOfferings) {
    extractCompRecipients(dstOfferings, compMap);
  }

  // Search each major sponsor
  for (const sponsor of sponsors.slice(0, 15)) {
    // Limit to avoid rate limits on free tier
    try {
      const offerings = await searchFormDByIssuer(sponsor, 20);
      if (offerings) {
        extractCompRecipients(offerings, compMap, sponsor);
      }
      await pause(300); // Rate limit
    } catch (err) { console.error("Silent error:", err); }
  }

  console.log(
    `Form D sales comp map: ${compMap.size} unique BDs/reps found across alt offerings`
  );
  return compMap;
}

function extractCompRecipients(offerings: any[], map: Map<string, any>, sponsorName: string | null = null): void {
  for (const offering of offerings) {
    const issuer = offering.primaryIssuer?.entityName || sponsorName || "Unknown";
    const filedAt = offering.filedAt || "";
    const totalAmount = offering.offeringData?.offeringSalesAmounts?.totalOfferingAmount || 0;
    const recipients =
      offering.offeringData?.salesCompensationList?.recipient || [];

    for (const r of recipients) {
      const crd = r.recipientCRDNumber || r.associatedBDCRDNumber;
      if (!crd) continue;

      const existing = map.get(crd) || {
        recipientName: r.recipientName || "",
        bdName: r.associatedBDName || "",
        bdCRD: r.associatedBDCRDNumber || "",
        recipientCRD: r.recipientCRDNumber || "",
        states: new Set(),
        offerings: [],
      };

      // Add this offering
      existing.offerings.push({
        issuer,
        filedAt: filedAt.split("T")[0],
        totalAmount,
        type: offering.offeringData?.typesOfSecuritiesOffered?.isTenantInCommonType
          ? "TIC/DST"
          : offering.offeringData?.typesOfSecuritiesOffered?.isPooledInvestmentFundType
          ? "Pooled Fund"
          : "Other",
      });

      // Add solicitation states
      const solStates = r.statesOfSolicitationList || [];
      for (const s of solStates) {
        if (s.value) existing.states.add(s.value);
        if (s.state) existing.states.add(s.state);
      }

      map.set(crd, existing);
    }
  }
}

// Convert the map to a lookup-friendly format
export function getConfirmedAltActivity(salesCompMap: Map<string, any>, crd: string, firmCRD: string): SalesCompResult | null {
  // Check by individual CRD first, then by firm CRD
  const byIndividual = salesCompMap.get(crd);
  const byFirm = salesCompMap.get(firmCRD);

  if (!byIndividual && !byFirm) return null;

  const entry = byIndividual || byFirm;
  return {
    confirmed: true,
    matchType: (byIndividual ? "individual" : "firm") as "individual" | "firm",
    recipientName: entry.recipientName,
    bdName: entry.bdName,
    offeringCount: entry.offerings.length,
    sponsors: [...new Set(entry.offerings.map((o: any) => o.issuer))].slice(0, 5) as string[],
    recentOfferings: entry.offerings.slice(0, 10),
    states: [...(entry.states || [])],
    summary: `Confirmed sales comp in ${entry.offerings.length} alt offering${entry.offerings.length > 1 ? "s" : ""} — ${[...new Set(entry.offerings.map((o: any) => o.issuer))].slice(0, 3).join(", ")}`,
  };
}

function pause(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

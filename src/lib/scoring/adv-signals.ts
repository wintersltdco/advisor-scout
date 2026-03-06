import type { Signal, Advisor, ADVFirm, ADVIndividual, SalesCompEntry, SalesCompResult, BrokerCheckIndividual, BrokerCheckFirm, InvestmentAllocations, AllocationAnalysis, DisclosureAnalysis, FundAnalysis, ADVCompositeScore, SonnetScoreResult, WebIntelResult, FormDOffering, RIAIssuerData, GeminiBrochureResult, MasterSearchResult, FundProspectType } from "../types";
// ═══════════════════════════════════════════════════
// ADV Deep Analysis — Investment allocations, disclosures, fund analysis
// Extracts the quantitative alt signals from Form ADV
// ═══════════════════════════════════════════════════

// ═══════════════════════════════════════════════════
// 1. ITEM 5D(2) — Investment Allocation Breakdown
//    The ADV reports % of client assets by investment type
//    "Other pooled (non-registered)" and "Other" with alts = goldmine
// ═══════════════════════════════════════════════════

export function parseInvestmentAllocations(advFiling: Record<string, any>): AllocationAnalysis {
  const form = advFiling?.FormInfo?.Part1A || {};
  const item5D = form?.Item5D2 || form?.Item5D || {};

  // ADV Item 5D(2) categories — approximate % of client assets
  const allocations = {
    exchangeListedEquity: parsePercent(item5D?.Q5D2a1 || item5D?.ExchLstdEqty),
    nonExchangeEquity: parsePercent(item5D?.Q5D2a2 || item5D?.NonExchEqty),
    govSecurities: parsePercent(item5D?.Q5D2b || item5D?.USGovSec),
    corpBonds: parsePercent(item5D?.Q5D2c || item5D?.CorpDbt),
    cdsMuniBonds: parsePercent(item5D?.Q5D2d || item5D?.CDs),
    municipalBonds: parsePercent(item5D?.Q5D2e || item5D?.MuniSec),
    // THE ALT SIGNALS:
    registeredInvestmentCo: parsePercent(item5D?.Q5D2f || item5D?.RgstrdInvCo), // mutual funds, ETFs — traditional
    pooledInvestmentsRegistered: parsePercent(item5D?.Q5D2g || item5D?.PoolInvRgstrd), // registered pooled — somewhat alt
    pooledInvestmentsNonRegistered: parsePercent(item5D?.Q5D2h || item5D?.PoolInvNonRgstrd), // NON-REGISTERED POOLED — STRONG ALT SIGNAL
    optionsFutures: parsePercent(item5D?.Q5D2i || item5D?.OptFut),
    realEstate: parsePercent(item5D?.Q5D2j || item5D?.RealEst), // DIRECT REAL ESTATE — ALT SIGNAL
    insurance: parsePercent(item5D?.Q5D2k || item5D?.InsurProd),
    cashAndEquivalents: parsePercent(item5D?.Q5D2m || item5D?.CshEqv || item5D?.Cash), // CASH — CAPACITY SIGNAL
    other: parsePercent(item5D?.Q5D2l || item5D?.Othr), // "OTHER" — CHECK DESCRIPTION
    otherDescription: item5D?.Q5D2lDesc || item5D?.OthrDesc || "",
  };

  // Calculate alt allocation percentage
  const altAllocation =
    (allocations.pooledInvestmentsNonRegistered || 0) +
    (allocations.realEstate || 0);

  // Check "Other" description for alt keywords
  const otherDesc = (allocations.otherDescription || "").toLowerCase();
  const otherIsAlt = [
    "1031", "dst", "delaware statutory", "private placement", "non-traded",
    "reit", "syndication", "opportunity zone", "private equity", "private credit",
    "alternative", "real estate", "oil", "gas", "mineral", "direct participation",
    "interval fund", "bdc", "business development company", "tenant in common",
  ].some(kw => otherDesc.includes(kw));

  const totalAltPercent = altAllocation + (otherIsAlt ? (allocations.other || 0) : 0);

  return {
    allocations,
    altAllocation: totalAltPercent,
    hasNonRegisteredPooled: (allocations.pooledInvestmentsNonRegistered || 0) > 0,
    hasRealEstate: (allocations.realEstate || 0) > 0,
    hasAltOther: otherIsAlt,
    otherDescription: allocations.otherDescription,
    signals: buildAllocationSignals(allocations, otherIsAlt, totalAltPercent),
  };
}

function buildAllocationSignals(alloc: InvestmentAllocations, otherIsAlt: boolean, totalAltPct: number): Signal[] {
  const signals = [];

  // ANY non-zero alt allocation is meaningful — most traditional firms show 0%
  // Having even 3% means they've cleared compliance, have selling agreements, and actively allocate
  if (totalAltPct >= 25) {
    signals.push({ label: `${totalAltPct}% client assets in alts — heavy alt shop`, strength: "strong" });
  } else if (totalAltPct >= 10) {
    signals.push({ label: `${totalAltPct}% client assets in alts — meaningful allocation`, strength: "strong" });
  } else if (totalAltPct >= 3) {
    signals.push({ label: `${totalAltPct}% in alts — active allocator`, strength: "moderate" });
  } else if (totalAltPct > 0) {
    signals.push({ label: `${totalAltPct}% in alts — has allocation capability`, strength: "moderate" });
  }

  // Non-registered pooled is the strongest single ADV signal
  if ((alloc.pooledInvestmentsNonRegistered || 0) > 0) {
    const pct = alloc.pooledInvestmentsNonRegistered;
    const strength = pct >= 10 ? "strong" : "moderate";
    signals.push({ label: `${pct}% in non-registered pooled (DSTs, private funds, etc.)`, strength });
  }

  // Direct real estate at any level is meaningful
  if ((alloc.realEstate || 0) > 0) {
    const pct = alloc.realEstate;
    const strength = pct >= 5 ? "strong" : "moderate";
    signals.push({ label: `${pct}% in direct real estate`, strength });
  }

  // "Other" with alt description
  if (otherIsAlt && (alloc.other || 0) > 0) {
    signals.push({ label: `"Other" (${alloc.other}%): ${alloc.otherDescription.slice(0, 80)}`, strength: "strong" });
  }

  // ═══════════════════════════════════════
  // CASH CAPACITY SIGNAL
  // High cash + any alt allocation = clients have dry powder to deploy NOW
  // Cash alone isn't useful. Cash + alts = immediate opportunity.
  // ═══════════════════════════════════════
  const cashPct = alloc.cashAndEquivalents || 0;
  if (cashPct >= 10 && totalAltPct > 0) {
    signals.push({
      label: `${cashPct}% in cash + ${totalAltPct}% in alts = deployment capacity`,
      strength: "strong",
    });
  } else if (cashPct >= 20 && totalAltPct === 0) {
    // Lots of cash but no alts — maybe they're looking for yield
    signals.push({
      label: `${cashPct}% in cash (seeking yield?) — no current alt allocation`,
      strength: "weak",
    });
  }

  return signals;
}

function parsePercent(val: any): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === "number") return val;
  const n = parseFloat(val);
  return isNaN(n) ? 0 : n;
}

// ═══════════════════════════════════════════════════
// 2. DISCLOSURE MINING — Complaints about alts = proof they sell alts
//    "Unsuitable alternative investment" complaint means they DO alts
//    Only flag if they're NOT barred
// ═══════════════════════════════════════════════════

const ALT_DISCLOSURE_KEYWORDS = [
  "alternative investment", "1031", "dst", "delaware statutory trust",
  "non-traded reit", "private placement", "reit", "real estate investment trust",
  "private equity", "real estate fund", "oil and gas", "oil & gas",
  "direct participation", "dpp", "syndication", "tenancy in common", "tic",
  "interval fund", "reg d", "regulation d", "opportunity zone",
  "illiquid", "non-traded", "non-listed", "private offering",
  "private real estate", "limited partnership",
];

const BARRED_KEYWORDS = [
  "barred", "revoked", "expelled", "permanent bar", "industry bar",
  "statutory disqualification",
];

export function analyzeDisclosures(disclosures: any[]): DisclosureAnalysis {
  if (!disclosures || !Array.isArray(disclosures) || disclosures.length === 0) {
    return { hasAltDisclosures: false, altDisclosures: [], isBarred: false, barDetails: null, signals: [], totalDisclosures: 0 };
  }

  const result = {
    hasAltDisclosures: false,
    altDisclosures: [],
    isBarred: false,
    barDetails: null,
    signals: [],
    totalDisclosures: disclosures.length,
  };

  for (const disc of disclosures) {
    const text = `${disc.description || ""} ${disc.summary || ""} ${disc.allegations || ""} ${disc.details || ""} ${disc.type || ""}`.toLowerCase();

    // Check if barred
    if (BARRED_KEYWORDS.some(kw => text.includes(kw))) {
      result.isBarred = true;
      result.barDetails = disc.description || disc.summary || "Industry bar found";
    }

    // Check for alt-related disclosure content
    const altMatches = ALT_DISCLOSURE_KEYWORDS.filter(kw => text.includes(kw));
    if (altMatches.length > 0) {
      result.hasAltDisclosures = true;
      result.altDisclosures.push({
        type: disc.type || disc.disclosureType || "Unknown",
        date: disc.date || disc.disclosureDate || "",
        altKeywords: altMatches,
        summary: (disc.description || disc.summary || "").slice(0, 200),
      });
    }
  }

  // Build signals
  if (result.isBarred) {
    result.signals.push({
      label: "⛔ BARRED from industry — DO NOT PROSPECT",
      strength: "negative",
    });
  } else if (result.hasAltDisclosures) {
    // Not barred + alt disclosure = they sell alts (just had a complaint)
    const count = result.altDisclosures.length;
    const products = [...new Set(result.altDisclosures.flatMap(d => d.altKeywords))].slice(0, 3);
    result.signals.push({
      label: `${count} alt-related disclosure${count > 1 ? "s" : ""} (${products.join(", ")}) — confirms alt activity`,
      strength: "moderate",
    });
  }

  return result;
}

// ═══════════════════════════════════════════════════
// 3. RIA PRIVATE FUND ANALYSIS
//    Distinguish: runs own funds (potential competitor)
//    vs. allocates to third-party alts (prime prospect)
// ═══════════════════════════════════════════════════

export function analyzePrivateFunds(advFiling: Record<string, any>): FundAnalysis {
  const schedD = advFiling?.FormInfo?.SchD || {};
  const funds = schedD?.PrivateFunds || schedD?.Section7B || [];

  if (!funds.length) {
    return { hasFunds: false, fundCount: 0, funds: [], totalGrossAssets: 0, signals: [], prospectType: null };
  }

  const result = {
    hasFunds: true,
    fundCount: funds.length,
    funds: [],
    totalGrossAssets: 0,
    prospectType: null, // "competitor" | "allocator" | "both"
    signals: [],
  };

  for (const fund of funds) {
    const name = fund.Name || fund.FundNm || fund.PrivateFundName || "";
    const grossAssets = fund.GrossAssetVal || fund.GrossAssets || 0;
    const isAdviserManaging = fund.RltnshpAdvisr === "Y" || fund.AdvsrManages === true;
    const fundType = fund.FundType || "";

    result.funds.push({
      name,
      grossAssets,
      isManaged: isAdviserManaging,
      type: fundType,
    });
    result.totalGrossAssets += (typeof grossAssets === "number" ? grossAssets : 0);
  }

  // Analyze fund names for categorization
  const fundNames = result.funds.map(f => f.name.toLowerCase()).join(" ");
  const isRealEstateFund = ["real estate", "property", "realty", "reit", "apartment", "multifamily", "industrial", "office", "retail", "hotel", "self-storage"].some(kw => fundNames.includes(kw));
  const isCreditFund = ["credit", "lending", "loan", "debt", "income", "yield"].some(kw => fundNames.includes(kw));
  const isEquityFund = ["equity", "growth", "venture", "buyout"].some(kw => fundNames.includes(kw));

  // Determine if this RIA is a competitor or prospect
  const allManaged = result.funds.every(f => f.isManaged);
  const someManaged = result.funds.some(f => f.isManaged);

  if (allManaged && result.fundCount >= 3) {
    // They manage many funds — likely a fund manager, not an allocator
    result.prospectType = "competitor";
    result.signals.push({
      label: `Manages ${result.fundCount} private funds — likely fund sponsor, not allocator`,
      strength: "weak",
    });
  } else if (allManaged && result.fundCount <= 2) {
    // Small number of own funds — could be both manager and allocator
    result.prospectType = "both";
    result.signals.push({
      label: `Manages ${result.fundCount} private fund${result.fundCount > 1 ? "s" : ""} — may also allocate to third-party alts`,
      strength: "moderate",
    });
  } else {
    // Mix of managed and non-managed — they advise on others' funds too
    result.prospectType = "allocator";
    result.signals.push({
      label: `Advises on ${result.fundCount} private funds — active alt allocator`,
      strength: "strong",
    });
  }

  if (isRealEstateFund) {
    result.signals.push({ label: "Private fund focus: Real Estate", strength: "strong" });
  }
  if (isCreditFund) {
    result.signals.push({ label: "Private fund focus: Credit/Lending", strength: "moderate" });
  }

  return result;
}

// ═══════════════════════════════════════════════════
// 4. COMPOSITE SCORING — Combine all ADV signals
// ═══════════════════════════════════════════════════

export function scoreADVSignals(advFiling: Record<string, any>, disclosures: any[]): ADVCompositeScore {
  const allocationData = parseInvestmentAllocations(advFiling);
  const disclosureData = analyzeDisclosures(disclosures);
  const fundData = analyzePrivateFunds(advFiling);

  // If barred, immediately exclude
  if (disclosureData.isBarred) {
    return {
      score: 0,
      exclude: true,
      reason: "Barred from industry", summary: "BARRED — excluded",
      signals: disclosureData.signals,
      allocations: allocationData,
      disclosures: disclosureData,
      funds: fundData,
    };
  }

  let score = 0;
  const allSignals = [];

  // Allocation scoring (max 25pts)
  // ANY non-zero alt allocation is meaningful — they've cleared compliance
  if (allocationData.altAllocation >= 25) score += 25;
  else if (allocationData.altAllocation >= 10) score += 22;
  else if (allocationData.altAllocation >= 3) score += 18;
  else if (allocationData.altAllocation > 0) score += 12;
  allSignals.push(...allocationData.signals);

  // Cash + alts capacity bonus (max 8pts)
  const cashPct = allocationData.allocations.cashAndEquivalents || 0;
  if (cashPct >= 10 && allocationData.altAllocation > 0) {
    score += 8; // High cash + alt allocation = immediate deployment capacity
  } else if (cashPct >= 20 && allocationData.altAllocation === 0) {
    score += 2; // Lots of cash, no alts yet — potential but unproven
  }

  // Disclosure scoring (max 10pts)
  if (disclosureData.hasAltDisclosures) {
    score += 10; // They got complaints about alts — they definitely sell alts
    allSignals.push(...disclosureData.signals);
  }

  // Fund scoring (max 15pts)
  if (fundData.hasFunds) {
    if (fundData.prospectType === "allocator") score += 15;
    else if (fundData.prospectType === "both") score += 10;
    else if (fundData.prospectType === "competitor") score += 3; // Still in the space
    allSignals.push(...fundData.signals);
  }

  return {
    score: Math.min(score, 50), // Max 50pts from ADV signals alone
    exclude: false,
    signals: allSignals,
    allocations: allocationData,
    disclosures: disclosureData,
    funds: fundData,
    summary: buildSummary(allocationData, disclosureData, fundData),
  };
}

function buildSummary(alloc: AllocationAnalysis, disc: DisclosureAnalysis, funds: FundAnalysis): string {
  const parts = [];
  if (alloc.altAllocation > 0) parts.push(`${alloc.altAllocation}% in alts`);
  if (disc.hasAltDisclosures) parts.push(`${disc.altDisclosures.length} alt disclosure(s)`);
  if (funds.hasFunds) parts.push(`${funds.fundCount} private fund(s) [${funds.prospectType}]`);
  return parts.join(" · ") || "No ADV alt signals";
}

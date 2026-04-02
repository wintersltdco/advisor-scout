import type { AdvisorLead, DSTConfidence, FormDOffering, LeadType } from "./types";
import { DST_KEYWORDS, inferFirmType } from "./constants";

// ── Lead classification: individual person vs firm/entity ──

const CORP_SUFFIXES =
  /\b(LLC|LP|LLP|Inc\.?|Incorporated|Corp\.?|Corporation|Co\.?|Company|Ltd\.?|Limited|PLC|NA|N\.A\.|S\.?A\.?P\.?I\.?|S\.A\.|S\.?L\.?|GmbH|AG|B\.?V\.?|NV|Pty|SARL|SAS|KG|AB|Oy|A\.?S\.?|de C\.?V\.?)\b/i;

const FIRM_WORDS =
  /\b(Securities|Capital|Partners|Group|Holdings|Management|Advisors|Advisory|Financial|Investments|Wealth|Asset|Fund|Trust|Bank|Insurance|Brokerage|Services|Associates|International|Global|National|Ventures|Consulting|Solutions|Resources|Strategies|Network|Equity|Credit|Properties|Realty|Real Estate)\b/i;

// Garbage / non-name values that should never be treated as an individual
const GARBAGE_NAMES = /^(none|n\/a|n\.a\.?|na|unknown|tbd|tba|see\s+|various|multiple|undisclosed|not\s+provided|not\s+disclosed|pending|0|-+|\.+|\?+|x+)$/i;
// Descriptions/sentences masquerading as recipient names
const GARBAGE_LONG = /^(none\.?\s|no\s|all\s|see\s|there\s|not\s|refer\s)/i;

// Well-known wirehouses and large BDs that appear in sales-comp as recipients
const KNOWN_FIRMS =
  /\b(Morgan Stanley|Merrill Lynch|Goldman Sachs|UBS|Raymond James|Wells Fargo|Edward Jones|Charles Schwab|Fidelity|Stifel|Oppenheimer|Baird|Piper Sandler|Jefferies|LPL Financial|Ameriprise|Northwestern Mutual|Cetera|Kestra|Cambridge|Concord|Pershing|RBC|TD Ameritrade|Vanguard|BlackRock|JPMorgan|Citigroup|TIAA|Janney Montgomery|D\.A\. Davidson|Hilltop|B\. Riley|Ladenburg Thalmann|National Securities|Kovack|Brookstone|Centaurus|Prospera|Arkadios|Concorde|Geneos|Crown Capital|Spire|Triad|Newbridge|Harbour|Independent Financial|Kingswood|Osaic|Avantax)\b/i;

// Person name pattern — matches "First Last", "First M. Last", "Jean-Pierre O'Brien Jr."
// Requires lowercase after initial cap (firms like "GVC Capital" fail this check).
const PERSON_PATTERN =
  /^[A-Z][a-z'-]{1,15}(\s+[A-Z]\.?)?\s+[A-Z][a-z'-]{1,25}(\s+(Jr\.?|Sr\.?|II|III|IV|[A-Z][a-z'-]{1,20}))?$/;

/**
 * Classify whether a recipientName is an individual person or a firm.
 * Firms get filtered out by default — the user wants individual reps to prospect.
 *
 * Strategy: firm signals are checked first and are aggressive — it's better
 * to accidentally hide a real person (they can toggle the filter) than to
 * show 50 firms that clutter the prospecting list.
 */
function classifyLeadType(name: string, crd: string, firmName: string): LeadType {
  const trimmed = name.trim();
  if (!trimmed) return "firm";

  // ── Garbage values ──
  if (GARBAGE_NAMES.test(trimmed) || GARBAGE_LONG.test(trimmed)) return "firm";
  if (trimmed.length > 60) return "firm"; // descriptions, not names

  // ── Strong firm signals ──

  // Corporate suffixes: LLC, Inc, Corp, Incorporated, etc.
  if (CORP_SUFFIXES.test(trimmed)) return "firm";

  // Known large wirehouses and BDs
  if (KNOWN_FIRMS.test(trimmed)) return "firm";

  // Contains "&" anywhere (e.g. "&Partners", "Smith & Associates")
  if (/&/.test(trimmed)) return "firm";

  // If the name matches the fund/issuer name, it's the sponsor not a rep
  if (firmName && trimmed.toLowerCase() === firmName.toLowerCase()) return "firm";

  // ALL CAPS name longer than 5 chars — only flag as firm if it also has a firm word,
  // because many SEC filings list real people's names in all caps too.
  // (Firm words in all-caps are caught by the hasFirmWord check below anyway.)

  // ── Firm word analysis ──
  const hasFirmWord = FIRM_WORDS.test(trimmed);

  // ANY firm word → firm, no exceptions. Broker-dealers have CRDs too
  // (e.g., "Commonwealth Financial Network" CRD 8032), so CRD doesn't
  // override. Real people's last names are never "Capital" or "Financial".
  if (hasFirmWord) return "firm";

  // ── Individual signals ──

  // Has a CRD number + no firm words → individual
  if (crd && crd.trim()) return "individual";

  // Looks like a person name with no firm words: "First Last" or "First M. Last"
  if (PERSON_PATTERN.test(trimmed)) return "individual";

  // Short names (2-4 words) with no firm words and not all-caps are likely people
  const words = trimmed.split(/\s+/);
  if (words.length >= 2 && words.length <= 4) return "individual";

  // Default: if no strong signal, treat as firm (safer — hides noise)
  return "firm";
}

/**
 * Extract advisor leads from Form D offerings.
 * Primary focus: sales compensation recipients (the reps who sold the offering).
 * Secondary: related persons (executives, directors, promoters).
 *
 * Ported from cos-pipeline sec-search.js lines 667-762, with fixes:
 * - relatedPersonName is {firstName, middleName, lastName} object, not string
 * - Adds firmType inference (BD vs RIA)
 * - Tracks matched strategies for fan-out ranking
 */
export function extractAdvisors(
  offerings: FormDOffering[],
  strategyLabel?: string,
  options?: { repsFocus?: boolean }
): AdvisorLead[] {
  const byPerson = new Map<string, AdvisorLead>();
  // Track address frequency per lead key — Form D addresses often reflect
  // the offering's business address, not where the person actually works.
  // After all upserts, we resolve to the most-frequent (state, city) pair.
  const addressFreq = new Map<string, Map<string, { state: string; city: string; count: number }>>();

  for (const filing of offerings) {
    const issuer = filing.primaryIssuer ?? {};
    const addr = issuer.issuerAddress ?? {};
    const offering = filing.offeringData ?? {};
    const amounts = offering.offeringSalesAmounts ?? {};
    const salesCompList = offering.salesCompensationList?.recipient ?? [];
    const relatedPeople = filing.relatedPersonsList?.relatedPersonInfo ?? [];
    const exemptionsRaw = offering.federalExemptionsExclusions;
    const exemptions = Array.isArray(exemptionsRaw)
      ? (exemptionsRaw as string[])
      : exemptionsRaw?.item ?? [];
    const industryGroup = offering.industryGroup?.industryGroupType ?? "";

    // DST confidence scoring
    const nameAndDesc = (issuer.entityName ?? "").toLowerCase();
    const matchedKeywords = DST_KEYWORDS.filter((kw) =>
      nameAndDesc.includes(kw.toLowerCase())
    );
    let dstConfidence: DSTConfidence = "low";
    if (
      matchedKeywords.length >= 3 ||
      nameAndDesc.includes("dst") ||
      nameAndDesc.includes("1031")
    ) {
      dstConfidence = "high";
    } else if (matchedKeywords.length >= 1) {
      dstConfidence = "medium";
    }

    const baseFilingData = {
      fundName: issuer.entityName ?? "",
      offeringAmount: amounts.totalOfferingAmount ?? 0,
      filingUrl:
        filing.accessionNo
          ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&accession=${filing.accessionNo}`
          : "",
      filedAt: filing.filedAt ?? "",
      formType: "D",
      dstConfidence,
      matchedKeywords,
      fundState: addr.stateOrCountry ?? "",
      fundCity: addr.city ?? "",
      fundAccessionNo: filing.accessionNo ?? "",
      industryGroup,
      exemptions,
    };

    // ── Sales Compensation Recipients (primary) ──
    for (const r of salesCompList) {
      const leadName = (r.recipientName ?? "").trim();
      if (!leadName || GARBAGE_NAMES.test(leadName) || GARBAGE_LONG.test(leadName)) continue;
      // Skip entries longer than 60 chars — they're descriptions, not names
      if (leadName.length > 60) continue;

      const firmName = r.associatedBDName ?? "";
      const leadCRD = r.recipientCRDNumber ?? "";
      upsertLead(byPerson, addressFreq, {
        ...baseFilingData,
        leadName,
        leadCRD,
        firmName,
        firmCRD: r.associatedBDCRDNumber ?? "",
        firmType: firmName ? inferFirmType(firmName) : "unknown",
        statesOfSolicitation: (r.statesOfSolicitationList ?? [])
          .map((s) => s.state || s.value || "")
          .filter(Boolean),
        sourceRole: "sales-comp",
        leadType: classifyLeadType(leadName, leadCRD, issuer.entityName ?? ""),
        personState:
          r.recipientAddress?.stateOrCountry ?? "",
        personCity:
          r.recipientAddress?.city ?? "",
        personZip:
          r.recipientAddress?.zipCode ?? "",
        matchedStrategies: 1,
      });
    }

    // ── Related Persons (secondary — skip when repsFocus is true) ──
    if (!options?.repsFocus) for (const p of relatedPeople) {
      // relatedPersonName is an object {firstName, middleName, lastName}
      const rn = p.relatedPersonName;
      let name = "";
      if (typeof rn === "string") {
        name = rn.trim();
      } else if (rn && typeof rn === "object") {
        // Skip entities filed as related persons (firstName is "N/A" or empty)
        const fn = rn.firstName?.trim();
        if (!fn || /^(n\/?a|none)$/i.test(fn)) continue;
        name = [fn, rn.middleName, rn.lastName]
          .filter(Boolean)
          .join(" ")
          .trim();
      }
      if (!name) continue;

      const pAddr = p.relatedPersonAddress ?? {};
      upsertLead(byPerson, addressFreq, {
        ...baseFilingData,
        leadName: name,
        leadCRD: "",
        firmName: issuer.entityName ?? "",
        firmCRD: "",
        firmType: "unknown",
        statesOfSolicitation: [],
        sourceRole: "related-person",
        leadType: classifyLeadType(name, "", issuer.entityName ?? ""),
        personState: pAddr.stateOrCountry ?? "",
        personCity: pAddr.city ?? "",
        personZip: pAddr.zipCode ?? "",
        matchedStrategies: 1,
      });
    }
  }

  // Resolve personState/personCity to the most-frequent address across filings.
  // Form D addresses often reflect the offering's business address, not the
  // rep's actual office. The most common address is the best heuristic.
  for (const [key, lead] of byPerson) {
    const freqs = addressFreq.get(key);
    if (!freqs || freqs.size <= 1) continue; // single address — nothing to resolve
    let best = { state: lead.personState, city: lead.personCity, count: 0 };
    for (const entry of freqs.values()) {
      if (entry.count > best.count) best = entry;
    }
    lead.personState = best.state;
    lead.personCity = best.city;
  }

  return [...byPerson.values()].sort(
    (a, b) =>
      // Sales-comp individuals first, then related persons, then firms
      (a.sourceRole === "sales-comp" ? 0 : 1) - (b.sourceRole === "sales-comp" ? 0 : 1) ||
      (a.leadType === "individual" ? 0 : 1) - (b.leadType === "individual" ? 0 : 1) ||
      b.filingCount - a.filingCount ||
      b.totalOfferingAmount - a.totalOfferingAmount
  );
}

/** Upsert a lead into the dedup map, keyed by CRD or name+firm composite */
function upsertLead(
  map: Map<string, AdvisorLead>,
  addrFreq: Map<string, Map<string, { state: string; city: string; count: number }>>,
  lead: Omit<AdvisorLead, "id" | "filingCount" | "totalOfferingAmount">
) {
  const key =
    lead.leadCRD && lead.leadCRD.trim()
      ? `crd:${lead.leadCRD.trim()}`
      : `name:${lead.leadName.toLowerCase()}|firm:${lead.firmName.toLowerCase()}|role:${lead.sourceRole}`;

  // Track address frequency for this lead
  if (lead.personState) {
    if (!addrFreq.has(key)) addrFreq.set(key, new Map());
    const freqs = addrFreq.get(key)!;
    const addrKey = `${lead.personState.toUpperCase()}|${lead.personCity.toUpperCase()}`;
    const existing = freqs.get(addrKey);
    if (existing) {
      existing.count++;
    } else {
      freqs.set(addrKey, { state: lead.personState, city: lead.personCity, count: 1 });
    }
  }

  const existing = map.get(key);
  if (!existing) {
    map.set(key, {
      ...lead,
      id: key.replace(/[^a-zA-Z0-9:_|-]/g, ""),
      filingCount: 1,
      totalOfferingAmount: Number(lead.offeringAmount) || 0,
    });
    return;
  }

  existing.filingCount += 1;
  existing.totalOfferingAmount += Number(lead.offeringAmount) || 0;
  existing.statesOfSolicitation = [
    ...new Set([
      ...existing.statesOfSolicitation,
      ...lead.statesOfSolicitation,
    ]),
  ];
  existing.matchedStrategies = Math.max(
    existing.matchedStrategies,
    lead.matchedStrategies
  );

  // Accumulate keywords and exemptions across filings
  existing.matchedKeywords = [
    ...new Set([...existing.matchedKeywords, ...lead.matchedKeywords]),
  ];
  existing.exemptions = [
    ...new Set([...existing.exemptions, ...lead.exemptions]),
  ];

  // Upgrade DST confidence (high > medium > low)
  const confRank = { high: 3, medium: 2, low: 1 };
  if (confRank[lead.dstConfidence] > confRank[existing.dstConfidence]) {
    existing.dstConfidence = lead.dstConfidence;
  }

  // Keep most recent filing info
  if ((lead.filedAt ?? "") > (existing.filedAt ?? "")) {
    existing.filedAt = lead.filedAt;
    existing.filingUrl = lead.filingUrl;
    existing.fundName = lead.fundName;
    existing.fundState = lead.fundState;
    existing.fundCity = lead.fundCity;
    existing.fundAccessionNo = lead.fundAccessionNo;
  }

  // Fill in missing fields
  if (!existing.firmName && lead.firmName) existing.firmName = lead.firmName;
  if (!existing.firmCRD && lead.firmCRD) existing.firmCRD = lead.firmCRD;
  if (existing.firmType === "unknown" && lead.firmType !== "unknown") {
    existing.firmType = lead.firmType;
  }
  if (!existing.industryGroup && lead.industryGroup) {
    existing.industryGroup = lead.industryGroup;
  }
}

/**
 * Merge results from multiple fan-out strategy runs.
 * Deduplicates and increments matchedStrategies for leads found by multiple strategies.
 */
export function mergeStrategyResults(
  results: AdvisorLead[][]
): AdvisorLead[] {
  const merged = new Map<string, AdvisorLead>();

  for (const [strategyIdx, advisors] of results.entries()) {
    for (const lead of advisors) {
      const existing = merged.get(lead.id);
      if (!existing) {
        merged.set(lead.id, { ...lead, matchedStrategies: 1 });
      } else {
        // Increment — each strategy run that finds this lead counts
        existing.matchedStrategies += 1;
        // Accumulate filing stats across strategies
        existing.filingCount += lead.filingCount;
        existing.totalOfferingAmount += lead.totalOfferingAmount;
        existing.statesOfSolicitation = [
          ...new Set([
            ...existing.statesOfSolicitation,
            ...lead.statesOfSolicitation,
          ]),
        ];
        existing.matchedKeywords = [
          ...new Set([...existing.matchedKeywords, ...lead.matchedKeywords]),
        ];
        existing.exemptions = [
          ...new Set([...existing.exemptions, ...lead.exemptions]),
        ];
        // Upgrade DST confidence
        const confRank: Record<string, number> = { high: 3, medium: 2, low: 1 };
        if ((confRank[lead.dstConfidence] ?? 0) > (confRank[existing.dstConfidence] ?? 0)) {
          existing.dstConfidence = lead.dstConfidence;
        }
        if (!existing.industryGroup && lead.industryGroup) {
          existing.industryGroup = lead.industryGroup;
        }
      }
    }
  }

  return [...merged.values()].sort(
    (a, b) =>
      b.matchedStrategies - a.matchedStrategies ||
      b.filingCount - a.filingCount ||
      b.totalOfferingAmount - a.totalOfferingAmount
  );
}

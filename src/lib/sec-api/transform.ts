import type { AdvisorLead, DSTConfidence, FormDOffering } from "./types";
import { DST_KEYWORDS, inferFirmType } from "./constants";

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
  strategyLabel?: string
): AdvisorLead[] {
  const byPerson = new Map<string, AdvisorLead>();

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
      if (!leadName) continue;

      const firmName = r.associatedBDName ?? "";
      upsertLead(byPerson, {
        ...baseFilingData,
        leadName,
        leadCRD: r.recipientCRDNumber ?? "",
        firmName,
        firmCRD: r.associatedBDCRDNumber ?? "",
        firmType: firmName ? inferFirmType(firmName) : "unknown",
        statesOfSolicitation: (r.statesOfSolicitationList ?? [])
          .map((s) => s.value || s.state || "")
          .filter(Boolean),
        sourceRole: "sales-comp",
        personState:
          r.recipientAddress?.stateOrCountry ?? "",
        matchedStrategies: 1,
      });
    }

    // ── Related Persons (secondary) ──
    for (const p of relatedPeople) {
      // Fix: relatedPersonName is an object {firstName, middleName, lastName}
      const rn = p.relatedPersonName;
      let name = "";
      if (typeof rn === "string") {
        name = rn.trim();
      } else if (rn && typeof rn === "object") {
        name = [rn.firstName, rn.middleName, rn.lastName]
          .filter(Boolean)
          .join(" ")
          .trim();
      }
      if (!name) continue;

      const pAddr = p.relatedPersonAddress ?? {};
      upsertLead(byPerson, {
        ...baseFilingData,
        leadName: name,
        leadCRD: "",
        firmName: issuer.entityName ?? "",
        firmCRD: "",
        firmType: "unknown",
        statesOfSolicitation: [],
        sourceRole: "related-person",
        personState: pAddr.stateOrCountry ?? "",
        matchedStrategies: 1,
      });
    }
  }

  return [...byPerson.values()].sort(
    (a, b) =>
      b.filingCount - a.filingCount ||
      b.totalOfferingAmount - a.totalOfferingAmount
  );
}

/** Upsert a lead into the dedup map, keyed by CRD or name+firm composite */
function upsertLead(
  map: Map<string, AdvisorLead>,
  lead: Omit<AdvisorLead, "id" | "filingCount" | "totalOfferingAmount">
) {
  const key =
    lead.leadCRD && lead.leadCRD.trim()
      ? `crd:${lead.leadCRD.trim()}`
      : `name:${lead.leadName.toLowerCase()}|firm:${lead.firmName.toLowerCase()}|role:${lead.sourceRole}`;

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

  // Keep most recent filing info
  if ((lead.filedAt ?? "") > (existing.filedAt ?? "")) {
    existing.filedAt = lead.filedAt;
    existing.filingUrl = lead.filingUrl;
    existing.fundName = lead.fundName;
    existing.fundState = lead.fundState;
    existing.fundCity = lead.fundCity;
    existing.fundAccessionNo = lead.fundAccessionNo;
  }

  if (!existing.firmName && lead.firmName) existing.firmName = lead.firmName;
  if (!existing.firmCRD && lead.firmCRD) existing.firmCRD = lead.firmCRD;
  if (existing.firmType === "unknown" && lead.firmType !== "unknown") {
    existing.firmType = lead.firmType;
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
        existing.matchedStrategies += 1;
        existing.filingCount = Math.max(
          existing.filingCount,
          lead.filingCount
        );
        existing.totalOfferingAmount = Math.max(
          existing.totalOfferingAmount,
          lead.totalOfferingAmount
        );
        existing.statesOfSolicitation = [
          ...new Set([
            ...existing.statesOfSolicitation,
            ...lead.statesOfSolicitation,
          ]),
        ];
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

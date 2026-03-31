import type { AdvisorLead } from "../sec-api/types";
import type { SavedLead } from "../leads/storage";
import type { SavedLeadRow, NewSavedLead } from "./schema";

/** Convert an AdvisorLead to a Drizzle insert row */
export function advisorToRow(advisor: AdvisorLead): NewSavedLead {
  return {
    leadId: advisor.id,
    leadName: advisor.leadName,
    leadCRD: advisor.leadCRD,
    firmName: advisor.firmName,
    firmCRD: advisor.firmCRD,
    firmType: advisor.firmType,
    fundName: advisor.fundName,
    fundState: advisor.fundState,
    fundCity: advisor.fundCity,
    fundAccessionNo: advisor.fundAccessionNo,
    filingCount: advisor.filingCount,
    totalOfferingAmount: advisor.totalOfferingAmount,
    offeringAmount: advisor.offeringAmount,
    dstConfidence: advisor.dstConfidence,
    matchedKeywords: advisor.matchedKeywords,
    statesOfSolicitation: advisor.statesOfSolicitation,
    exemptions: advisor.exemptions,
    industryGroup: advisor.industryGroup,
    sourceRole: advisor.sourceRole,
    leadType: advisor.leadType,
    personState: advisor.personState,
    personCity: advisor.personCity,
    personZip: advisor.personZip,
    matchedStrategies: advisor.matchedStrategies,
    filingUrl: advisor.filingUrl,
    filedAt: advisor.filedAt,
    formType: advisor.formType,
    status: "new",
    notes: "",
  };
}

/** Convert a Drizzle row to the client-side SavedLead shape */
export function rowToSavedLead(row: SavedLeadRow): SavedLead {
  return {
    id: row.leadId,
    leadName: row.leadName,
    leadCRD: row.leadCRD,
    firmName: row.firmName,
    firmCRD: row.firmCRD,
    firmType: row.firmType as "BD" | "RIA" | "unknown",
    fundName: row.fundName,
    fundState: row.fundState,
    fundCity: row.fundCity,
    fundAccessionNo: row.fundAccessionNo,
    filingCount: row.filingCount,
    totalOfferingAmount: row.totalOfferingAmount,
    offeringAmount: row.offeringAmount,
    dstConfidence: row.dstConfidence as "high" | "medium" | "low",
    matchedKeywords: row.matchedKeywords,
    statesOfSolicitation: row.statesOfSolicitation,
    exemptions: row.exemptions,
    industryGroup: row.industryGroup,
    sourceRole: row.sourceRole as "sales-comp" | "related-person",
    leadType: row.leadType as "individual" | "firm",
    personState: row.personState,
    personCity: row.personCity,
    personZip: row.personZip,
    matchedStrategies: row.matchedStrategies,
    filingUrl: row.filingUrl,
    filedAt: row.filedAt,
    formType: row.formType,
    status: row.status as "new" | "saved" | "contacted" | "archived",
    notes: row.notes,
    savedAt: row.savedAt?.toISOString() ?? new Date().toISOString(),
    updatedAt: row.updatedAt?.toISOString() ?? new Date().toISOString(),
  };
}
